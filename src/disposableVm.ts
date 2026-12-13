import { execFile, spawn } from "node:child_process";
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

export interface WarmStandbyHandle {
  /** Claims a pre-sealed standby VM (or awaits one currently warming). Returns undefined if unavailable. */
  claim: (signal?: AbortSignal) => Promise<string | undefined>;
}

interface VmOptions {
  assets: string;
  workspace: string;
  fighters: number;
  minutes: number;
  commit?: string;
  signal?: AbortSignal;
  standby?: WarmStandbyHandle;
  lease: (name: string | undefined) => PromiseLike<void>;
  status: (message: string) => void;
}

/**
 * Provisions and seals a fresh, zero-mount Ubuntu 24.04 VM with fighter accounts
 * and guest scripts installed. Used both for direct cold launches and for the standby warm pool.
 */
export async function provisionSealedVm(opts: {
  assets: string;
  fighters: number;
  memory: "1G" | "2G";
  expiryMinutes: number;
  stageGuestScripts: boolean;
  signal?: AbortSignal;
  onReserved?: (name: string) => PromiseLike<void>;
  status?: (message: string) => void;
}): Promise<string> {
  const { assets, fighters, memory, expiryMinutes, stageGuestScripts, signal, onReserved, status } = opts;
  const name = "br-" + randomUUID();
  const [existing, primary] = await Promise.all([instances(), run("get", "client.primary-name")]);
  if (existing.some(vm => vm.name === name) || primary === name) {
    throw new Error("Cannot reserve a private instance name.");
  }

  signal?.throwIfAborted();
  await onReserved?.(name);
  try {
    status?.(`Creating disposable Ubuntu VM ${name}.`);
    await run("launch", "24.04", "--name", name, "--cpus", "2", "--memory", memory, "--disk", "8G", "--timeout", "300");
    signal?.throwIfAborted();
    status?.("Checking mounts and isolating the arena network…");
    await verifyIsolatedVm(name);
    // Register connection tracking before opening the SSH session that installs
    // the deny rules. Otherwise its existing connection can lose its reply.
    await Promise.all([
      run("exec", "--no-map-working-directory", name, "--", "sudo", "/bin/sh", "-ec",
        "iptables -w -A OUTPUT -m conntrack --ctstate ESTABLISHED --ctdir REPLY -j ACCEPT && "
        + "ip6tables -w -A OUTPUT -m conntrack --ctstate ESTABLISHED --ctdir REPLY -j ACCEPT"),
      run("transfer", join(assets, "seal.sh"), name + ":seal.sh"),
      ...(stageGuestScripts ? ["bout.py", "live.py", "seat.sh"].map(file =>
        run("transfer", join(assets, file), name + ":" + file)) : []),
    ]);
    await run("exec", "--no-map-working-directory", name, "--", "sudo", "/bin/bash", "/home/ubuntu/seal.sh", String(fighters));
    signal?.throwIfAborted();
    if (stageGuestScripts) {
      status?.("Seating the fighters…");
      await run("exec", "-n", name, "--", "sudo", "/bin/sh", "-ec",
        `systemd-run --unit=arena-expiry --on-active=${expiryMinutes}min /usr/bin/systemctl poweroff && `
        + "install -m 0555 /home/ubuntu/bout.py /home/ubuntu/live.py /home/ubuntu/seat.sh /usr/local/lib/");
    } else {
      await run("exec", "-n", name, "--", "sudo", "systemd-run", "--unit=arena-expiry",
        "--on-active=" + expiryMinutes + "min", "/usr/bin/systemctl", "poweroff");
    }
    return name;
  } catch (err) {
    await removeArenaVm(name).catch(() => {});
    throw err;
  }
}

async function verifyIsolatedVm(name: string): Promise<void> {
  const info = JSON.parse(await run("info", name, "--format", "json")).info?.[name];
  if (info?.state !== "Running" || !info.mounts || typeof info.mounts !== "object" || Object.keys(info.mounts).length) {
    throw new Error("Could not confirm a running VM with zero host mounts.");
  }
}

async function resetExpiryTimer(name: string, minutes: number): Promise<void> {
  await run("exec", "-n", name, "--", "sudo", "/bin/sh", "-ec",
    "(systemctl stop arena-expiry.timer arena-expiry.service 2>/dev/null || true) && "
    + "(systemctl reset-failed arena-expiry.timer arena-expiry.service 2>/dev/null || true) && "
    + `systemd-run --unit=arena-expiry --on-active=${minutes}min /usr/bin/systemctl poweroff`);
}

export async function withDisposableVm(
  { assets, workspace, fighters, minutes, commit, lease, status, signal, standby }: VmOptions,
  ready: (instance: string) => Promise<void>,
): Promise<void> {
  if (!Number.isInteger(fighters) || fighters < 2 || fighters > 12) throw new Error("Select 2 to 12 fighters.");
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) throw new Error("Select a 1 to 240 minute timeout.");
  if (commit !== undefined && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error("Invalid challenge commit.");

  signal?.throwIfAborted();
  let name: string | undefined;
  let claimed = false;

  if (standby) {
    status("Claiming pre-warmed disposable VM…");
    const warmName = await standby.claim(signal).catch(() => undefined);
    if (warmName) {
      name = warmName;
      claimed = true;
    }
  }

  let leased = false;
  try {
    if (claimed && name) {
      await lease(name);
      leased = true;
      signal?.throwIfAborted();
      status(`Verifying pre-warmed VM ${name}…`);
      await Promise.all([
        verifyIsolatedVm(name),
        resetExpiryTimer(name, minutes),
      ]);
      if (commit) {
        status("Copying the committed challenge…");
        await stageRepository(workspace, commit, name);
      }
    } else {
      const memory = fighters > 4 ? "2G" : "1G";
      name = await provisionSealedVm({
        assets, fighters, memory, expiryMinutes: minutes, stageGuestScripts: !commit, signal,
        onReserved: async reserved => { await lease(reserved); leased = true; },
        status,
      });
      if (commit) {
        status("Copying the committed challenge…");
        await stageRepository(workspace, commit, name);
      }
    }
    signal?.throwIfAborted();
    await ready(name);
  } finally {
    if (name && leased) {
      status(`Removing disposable VM ${name}.`);
      try {
        await removeArenaVm(name);
        await lease(undefined);
      } catch (error) {
        throw new Error(`VM cleanup needs attention for ${name}: ${String(error)}`);
      }
    } else if (leased) {
      await lease(undefined);
    }
  }
}

async function stageRepository(workspace: string, commit: string, name: string): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "br-source-"));
  const archive = join(dir, "challenge.tar");
  try {
    await git(workspace, ["archive", "--format=tar", "--output", archive, commit]);
    await run("transfer", archive, name + ":challenge.tar");
    await run("exec", "-n", name, "--", "sudo", "/bin/sh", "-ec",
      "install -o fighter1 -m 0400 /home/ubuntu/challenge.tar /tmp/challenge.tar && "
      + "sudo -u fighter1 tar --no-same-owner --no-same-permissions -xf /tmp/challenge.tar -C /srv/arena && "
      + "chmod -R g+rwX /srv/arena");
  } finally {
    await rm(archive, { force: true });
    await rmdir(dir);
  }
}

export interface LiveSeat {
  ready: Promise<void>;
  act: (packet: unknown) => Promise<unknown>;
  close: () => Promise<void>;
}

// One persistent transport per seat. Process arguments are entirely trusted.
// Input is a per-seat read-only mailbox. Guest results stream back over stdout.
export function openLiveSeat(name: string, seat: number, signal: AbortSignal): LiveSeat {
  signal.throwIfAborted();
  const cli = findProgram("multipass");
  if (!cli || !Number.isInteger(seat) || seat < 1 || seat > 12) throw new Error("Invalid seat or missing Multipass.");
  const channel = randomUUID();
  const proc = spawn(cli, [
    "exec", "-n", name, "--", "sudo", "systemd-run", "--pipe", "--quiet", "--wait", "--collect",
    "-p", "MemoryMax=112M", "-p", "TasksMax=24", "-p", "CPUQuota=75%", "-p", "RuntimeMaxSec=720",
    "/usr/bin/unshare", "--mount", "--propagation", "private", "--pid", "--fork", "--kill-child",
    "--net", "--ipc", "--uts", "/bin/bash", "/usr/local/lib/seat.sh", String(seat), channel,
  ], { cwd: tmpdir(), windowsHide: true, stdio: "pipe" });
  proc.stdin.end();
  let serial = 0;
  let started = false;
  let delivery: Promise<void> = Promise.resolve();
  let closing: Promise<void> | undefined;
  let seatTempDir: Promise<string> | undefined;
  async function send(packet?: unknown) {
    if (!seatTempDir) seatTempDir = mkdtemp(join(tmpdir(), "br-seat-"));
    const dir = await seatTempDir;
    const file = join(dir, "request.json");
    await writeFile(file, JSON.stringify({ serial: ++serial, close: packet === undefined, packet }) + "\n", { mode: 0o600 });
    await run("transfer", file, name + ":seat-" + channel + "/request.json");
  }
  let pending: { resolve: (value: unknown) => void; reject: (error: unknown) => void } | undefined;
  let timer: NodeJS.Timeout | undefined;
  let ended = false;
  let buffer = "";
  let diagnostic = "";
  function shutdown(cause: unknown) {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    pending?.reject(cause);
    pending = undefined;
  }
  const abort = () => shutdown(signal.reason);
  function close() {
    shutdown(signal.reason || new Error("Seat closed."));
    if (!closing) {
      closing = delivery.catch(() => {}).then(async () => {
        if (started && proc.exitCode === null) await send().catch(() => {});
        if (seatTempDir) {
          const dir = await seatTempDir.catch(() => undefined);
          if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
        }
        // Only our local CLI transport is reaped here. The guest seat exits on
        // the close packet or at service expiry. Never signal another seat.
        if (proc.exitCode === null) setTimeout(() => {
          if (proc.exitCode === null) proc.kill();
        }, 1500).unref();
      });
    }
    return closing;
  }
  function receive(): Promise<unknown> {
    return new Promise((resolve, reject) => {
      pending = { resolve, reject };
      timer = setTimeout(() => shutdown(new Error(`Seat ${seat} stopped responding.`)), 30_000);
    });
  }
  const ready = receive().then(value => {
    const row = value as { ready: number; uid: number; pid: number };
    if (row?.ready !== seat || !Number.isInteger(row.uid) || row.uid < 1 || row.pid !== 1) {
      void close();
      throw new Error(`Seat ${seat} did not start in an isolated process namespace.`);
    }
    started = true;
  });
  signal.addEventListener("abort", abort, { once: true });
  proc.on("error", shutdown);
  proc.stdin.on("error", shutdown);
  proc.stderr.setEncoding("utf8").on("data", chunk => { diagnostic = (diagnostic + chunk).slice(-500); });
  proc.on("close", () => shutdown(new Error(`Seat ${seat} closed. ${diagnostic.trim()}`)));
  proc.stdout.setEncoding("utf8").on("data", chunk => {
    if (ended) return;
    buffer += chunk;
    if (buffer.length > 2_000_000) return shutdown(new Error("Seat exceeded the response limit."));
    if (!buffer.includes("\n")) return;
    try {
      const value: unknown = JSON.parse(buffer);
      buffer = "";
      clearTimeout(timer);
      pending?.resolve(value);
      pending = undefined;
    } catch { shutdown(new Error("Invalid response from arena seat.")); }
  });
  return {
    ready, close,
    act(packet) {
      if (ended || pending) throw new Error(`Seat ${seat} is unavailable.`);
      const result = receive();
      delivery = delivery.then(() => send(packet));
      void delivery.catch(shutdown);
      return result;
    },
  };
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
