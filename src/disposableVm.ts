import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { findProgram } from "./program";
import { git } from "./git";

const runFile = promisify(execFile);

async function run(...args: string[]): Promise<string> {
  const cli = findProgram("multipass");
  if (!cli) throw new Error("Multipass is required to start an isolated arena.");
  const command = runFile(cli, args, {
    cwd: tmpdir(), windowsHide: true, timeout: args[0] === "launch" ? 630_000 : 60_000, maxBuffer: 1024 * 1024,
  });
  command.child.stdin?.end();
  return (await command).stdout.trim();
}

async function instances(): Promise<{ name: string }[]> {
  const result = JSON.parse(await run("list", "--format", "json"));
  if (!Array.isArray(result.list) || !result.list.every((vm: { name?: unknown }) => typeof vm?.name === "string")) {
    throw new Error("Multipass returned an unreadable instance list.");
  }
  return result.list;
}

export async function removeArenaVm(name: string): Promise<void> {
  if (!/^br-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(name)) {
    throw new Error("Unrecognized Battle Royale VM identity.");
  }
  if ((await instances()).some(vm => vm.name === name)) await run("delete", "--purge", name);
}

interface VmOptions {
  assets: string;
  workspace: string;
  fighters: number;
  minutes: number;
  commit?: string;
  signal?: AbortSignal;
  lease: (name: string | undefined) => PromiseLike<void>;
  status: (message: string) => void;
}

export async function withDisposableVm(
  { assets, workspace, fighters, minutes, commit, lease, status, signal }: VmOptions,
  ready: (instance: string) => Promise<void>,
): Promise<void> {
  if (!Number.isInteger(fighters) || fighters < 2 || fighters > 12) throw new Error("Select 2 to 12 fighters.");
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) throw new Error("Select a 1 to 240 minute timeout.");
  if (commit !== undefined && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error("Invalid challenge commit.");
  const name = "br-" + randomUUID();
  if ((await instances()).some(vm => vm.name === name) || (await run("get", "client.primary-name")) === name) {
    throw new Error("Cannot reserve a private instance name.");
  }

  signal?.throwIfAborted();
  await lease(name);
  try {
    status(`Creating disposable Ubuntu VM ${name}.`);
    await run("launch", "24.04", "--name", name, "--cpus", "2", "--memory", "1G", "--disk", "8G", "--timeout", "300");
    signal?.throwIfAborted();
    status("Checking mounts and isolating the arena network…");
    const info = JSON.parse(await run("info", name, "--format", "json")).info?.[name];
    if (info?.state !== "Running" || !info.mounts || typeof info.mounts !== "object" || Object.keys(info.mounts).length) {
      throw new Error("Could not confirm a running VM with zero host mounts.");
    }
    // Register connection tracking before opening the SSH session that installs
    // the deny rules. Otherwise its existing connection can lose its reply.
    for (const filter of ["iptables", "ip6tables"]) {
      await run("exec", "--no-map-working-directory", name, "--", "sudo", filter, "-w", "-A", "OUTPUT",
        "-m", "conntrack", "--ctstate", "ESTABLISHED", "--ctdir", "REPLY", "-j", "ACCEPT");
    }
    await run("transfer", join(assets, "seal.sh"), name + ":seal.sh");
    await run("exec", "--no-map-working-directory", name, "--", "sudo", "/bin/bash", "/home/ubuntu/seal.sh", String(fighters));
    signal?.throwIfAborted();
    await run("exec", "-n", name, "--", "sudo", "systemd-run", "--unit=arena-expiry",
      "--on-active=" + minutes + "min", "/usr/bin/systemctl", "poweroff");
    if (commit) {
      status("Copying the committed challenge…");
      await stageRepository(workspace, commit, name);
    } else {
      status("Seating the fighters…");
      await run("transfer", join(assets, "bout.py"), name + ":bout.py");
      await run("exec", "-n", name, "--", "sudo", "install", "-m", "0555", "/home/ubuntu/bout.py", "/usr/local/lib/bout.py");
    }
    signal?.throwIfAborted();
    await ready(name);
  } finally {
    status(`Removing disposable VM ${name}.`);
    try {
      await removeArenaVm(name);
      await lease(undefined);
    } catch (error) {
      throw new Error(`VM cleanup needs attention for ${name}: ${String(error)}`);
    }
  }
}

async function stageRepository(workspace: string, commit: string, name: string): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "br-source-"));
  const archive = join(dir, "challenge.tar");
  try {
    await git(workspace, ["archive", "--format=tar", "--output", archive, commit]);
    await run("transfer", archive, name + ":challenge.tar");
    await run("exec", "-n", name, "--", "sudo", "install", "-o", "fighter1", "-m", "0400", "/home/ubuntu/challenge.tar", "/tmp/challenge.tar");
    await run("exec", "-n", name, "--", "sudo", "-u", "fighter1", "tar", "--no-same-owner", "--no-same-permissions", "-xf", "/tmp/challenge.tar", "-C", "/srv/arena");
    await run("exec", "-n", name, "--", "sudo", "chmod", "-R", "g+rwX", "/srv/arena");
  } finally {
    await rm(archive, { force: true });
    await rmdir(dir);
  }
}

// Commands and filenames are fixed. Player text only travels in JSON files.
export async function playGuestTurn(name: string, packet: unknown, signal: AbortSignal): Promise<unknown> {
  signal.throwIfAborted();
  const dir = await mkdtemp(join(tmpdir(), "br-turn-"));
  const file = join(dir, "turn.json");
  try {
    await writeFile(file, JSON.stringify(packet), { mode: 0o600 });
    await run("transfer", file, name + ":turn.json");
    signal.throwIfAborted();
    const result = await run("exec", "-n", name, "--", "sudo", "/usr/bin/python3", "-I", "/usr/local/lib/bout.py");
    signal.throwIfAborted();
    return JSON.parse(result);
  } finally {
    await rm(file, { force: true });
    await rmdir(dir);
  }
}
