// Arena Process Sweeper (adapted from Entomatical's `src/arena.ts`):
// Finds and cleans up leftover agent processes tied to `.battleroyale/` or `.entomatical/` worktrees
// while shielding the VS Code extension host, its parent tree, and system PIDs.
import { execFile } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { programPath } from "./program";

export interface Proc {
  pid: number;
  ppid: number;
  name: string;
  command: string;
  started?: number;
}

const PATH_START = /[\s"'=,;:(/]/;

/**
 * Pure process-tree selector: matches processes whose command line contains `<root>/.battleroyale/`
 * (or optional `<root>/.entomatical/wt/` / `tmp/`), plus their descendant trees, excluding protected PIDs and ancestors.
 */
export function leftovers(
  procs: readonly Proc[],
  roots: readonly string[],
  protect: readonly number[],
  platform: NodeJS.Platform = process.platform,
): number[] {
  const win = platform === "win32";
  const norm = (s: string) => (win ? s.replace(/\\/g, "/").toLowerCase() : s);
  const dirs = roots.flatMap((r) => {
    const base = norm(r).replace(/\/+$/, "");
    return [`${base}/.battleroyale/matches/`, `${base}/.entomatical/wt/`, `${base}/.entomatical/tmp/`];
  });

  const matchesDir = (command: string) => {
    const line = norm(command ?? "");
    return dirs.some((d) => {
      for (let i = line.indexOf(d); i >= 0; i = line.indexOf(d, i + 1)) {
        if (i === 0 || PATH_START.test(line[i - 1])) return true;
      }
      return false;
    });
  };

  const byPid = new Map(procs.map((p) => [p.pid, p]));
  const parentOf = (p: Proc) => {
    const up = byPid.get(p.ppid);
    return up && up.pid !== p.pid && !(up.started !== undefined && p.started !== undefined && up.started > p.started)
      ? up
      : undefined;
  };

  const shield = new Set<number>();
  for (const pid of protect) {
    shield.add(pid);
    for (let p = byPid.get(pid), n = 0; p && n < 256; n++) {
      p = parentOf(p);
      if (p) shield.add(p.pid);
    }
  }

  const children = new Map<number, Proc[]>();
  for (const p of procs) {
    const up = parentOf(p);
    if (up) {
      const list = children.get(up.pid);
      if (list) list.push(p);
      else children.set(up.pid, [p]);
    }
  }

  const out = new Set<number>();
  const visit = procs.filter((p) => matchesDir(p.command));
  while (visit.length) {
    const p = visit.pop()!;
    if (out.has(p.pid) || shield.has(p.pid) || p.pid <= 4) continue;
    out.add(p.pid);
    visit.push(...(children.get(p.pid) ?? []));
  }
  return [...out].sort((a, b) => a - b);
}

export async function listProcesses(): Promise<Proc[]> {
  if (process.platform === "win32") {
    const ps =
      "$ErrorActionPreference = 'SilentlyContinue'; @(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,CommandLine,CreationDate | ForEach-Object { [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; name = [string]$_.Name; command = [string]$_.CommandLine; started = $(if ($_.CreationDate) { [int64]($_.CreationDate.ToFileTimeUtc() / 10000) } else { $null }) } }) | ConvertTo-Json -Compress -Depth 2";
    const out = await new Promise<string>((resolve, reject) =>
      execFile(
        programPath("powershell.exe"),
        ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")],
        { encoding: "utf8", maxBuffer: 1 << 26, timeout: 60_000, windowsHide: true },
        (err, stdout) => (err ? reject(err) : resolve(stdout)),
      ),
    );
    const list = JSON.parse(out);
    if (!Array.isArray(list)) return [];
    return list.map((p: Record<string, unknown>) => ({
      pid: Number(p.pid),
      ppid: Number(p.ppid),
      name: String(p.name ?? ""),
      command: String(p.command ?? ""),
      ...(typeof p.started === "number" ? { started: p.started } : {}),
    }));
  }

  if (process.platform === "darwin" || !fs.existsSync("/proc")) {
    const out = await new Promise<string>((resolve, reject) =>
      execFile("ps", ["-axo", "pid=,ppid=,args="], { encoding: "utf8", maxBuffer: 1 << 26, timeout: 60_000 }, (err, stdout) =>
        err ? reject(err) : resolve(stdout),
      ),
    );
    const procs: Proc[] = [];
    for (const line of out.split(/\r?\n/)) {
      const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
      if (!m) continue;
      const command = m[3].trim();
      const first = command.split(/\s+/)[0] ?? "";
      procs.push({ pid: Number(m[1]), ppid: Number(m[2]), name: path.basename(first), command });
    }
    return procs;
  }

  const out: Proc[] = [];
  const entries = (await fs.promises.readdir("/proc")).filter((n) => /^\d+$/.test(n));
  for (let i = 0; i < entries.length; i += 64) {
    const chunk = await Promise.all(
      entries.slice(i, i + 64).map(async (entry): Promise<Proc | undefined> => {
        try {
          const [stat, cmdline] = await Promise.all([
            fs.promises.readFile(`/proc/${entry}/stat`, "utf8"),
            fs.promises.readFile(`/proc/${entry}/cmdline`, "utf8"),
          ]);
          const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
          return {
            pid: Number(entry),
            ppid: Number(fields[1]) || 0,
            name: stat.slice(stat.indexOf("(") + 1, stat.lastIndexOf(")")),
            command: cmdline.split("\0").filter(Boolean).join(" "),
            started: Number(fields[19]) || 0,
          };
        } catch {
          return undefined;
        }
      }),
    );
    for (const p of chunk) if (p) out.push(p);
  }
  return out;
}

export async function endProcesses(pids: readonly number[]): Promise<{ ended: number; failures: string[] }> {
  const res = { ended: 0, failures: [] as string[] };
  if (!pids.length) return res;

  if (process.platform !== "win32") {
    for (const pid of pids) {
      try {
        process.kill(pid, "SIGTERM");
        res.ended++;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ESRCH") {
          res.failures.push(`process ${pid}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
    return res;
  }

  const one = (pid: number) =>
    new Promise<void>((resolve) =>
      execFile(programPath("taskkill"), ["/PID", String(pid), "/F"], { windowsHide: true, timeout: 15_000 }, (err) => {
        if (!err) res.ended++;
        else if ((err as { code?: unknown }).code !== 128) {
          res.failures.push(`process ${pid}: ${err.message}`);
        }
        resolve();
      }),
    );
  for (let i = 0; i < pids.length; i += 8) {
    await Promise.all(pids.slice(i, i + 8).map(one));
  }
  return res;
}

export async function sweepLeftovers(
  roots: readonly string[],
  protect: readonly number[] = [process.pid],
): Promise<{ ended: number; failures: string[] }> {
  try {
    const procs = await listProcesses();
    const pids = leftovers(procs, roots, protect);
    return await endProcesses(pids);
  } catch (err) {
    return { ended: 0, failures: [err instanceof Error ? err.message : String(err)] };
  }
}
