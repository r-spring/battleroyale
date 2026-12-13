// Git worktree, exclude, status, diff-stat, autosave, and winner-merge operations.
// Pure Node + child_process (no VS Code imports) using PATH-safe `programPath("git")`.
import { execFile, type ChildProcess } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { programPath } from "./program";
import type { DiffStat } from "./types";

export interface GitOptions {
  preserveWhitespace?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  env?: NodeJS.ProcessEnv;
}

const DEFAULT_TIMEOUT_MS = 60_000;

function killGitChild(child: ChildProcess): void {
  const pid = child.pid;
  if (!pid) return;
  if (process.platform === "win32") {
    execFile(programPath("taskkill"), ["/PID", String(pid), "/T", "/F"], { windowsHide: true }, () => {});
    return;
  }
  try {
    child.kill("SIGTERM");
  } catch {
    /* already gone */
  }
}

export function git(cwd: string, args: string[], options?: GitOptions): Promise<string> {
  const signal = options?.signal;
  if (signal?.aborted) return Promise.reject(new Error("git command aborted"));
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ...options?.env,
    GIT_OPTIONAL_LOCKS: "0",
    GIT_TERMINAL_PROMPT: "0",
  };

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const settle = (err?: Error, out?: string) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (err) reject(err);
      else resolve(options?.preserveWhitespace ? out ?? "" : (out ?? "").trim());
    };

    const child = execFile(
      programPath("git", childEnv),
      args,
      { cwd, env: childEnv, windowsHide: true, maxBuffer: 1 << 26 },
      (err, stdout, stderr) => {
        if (settled) return;
        if (err) {
          const msg = `${stdout ?? ""}\n${stderr ?? ""}`.trim();
          settle(new Error(msg || err.message));
        } else {
          settle(undefined, stdout);
        }
      },
    );

    const onAbort = () => {
      killGitChild(child);
      settle(new Error("git command aborted"));
    };

    if (signal) signal.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => {
      killGitChild(child);
      settle(new Error(`git ${args[0] ?? ""} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    timer.unref?.();
  });
}

export async function isGitRepo(dir: string): Promise<boolean> {
  try {
    const out = await git(dir, ["rev-parse", "--is-inside-work-tree"]);
    return out === "true";
  } catch {
    return false;
  }
}

export async function repoTopLevel(dir: string): Promise<string> {
  return git(dir, ["rev-parse", "--show-toplevel"]);
}

export async function currentHead(repoRoot: string): Promise<{ branch: string; commit: string }> {
  const out = await git(repoRoot, ["rev-parse", "HEAD", "--abbrev-ref", "HEAD"]);
  const [commit, branch] = out.split(/\r?\n/);
  return { branch: branch || "HEAD", commit };
}

/**
 * Ensures `.battleroyale/` is listed in the repository's local `.git/info/exclude` (works for normal repos and worktrees).
 */
export async function ensureGitExclude(repoRoot: string, pattern = ".battleroyale/"): Promise<void> {
  const gitDirRaw = await git(repoRoot, ["rev-parse", "--git-common-dir"]);
  const gitCommonDir = path.isAbsolute(gitDirRaw) ? gitDirRaw : path.resolve(repoRoot, gitDirRaw);
  const infoDir = path.join(gitCommonDir, "info");
  const excludeFile = path.join(infoDir, "exclude");
  await fs.promises.mkdir(infoDir, { recursive: true });
  let existing = "";
  try {
    existing = await fs.promises.readFile(excludeFile, "utf8");
  } catch {
    /* file does not exist yet */
  }
  const lines = existing.split(/\r?\n/).map((l) => l.trim());
  if (!lines.includes(pattern)) {
    const sep = existing.length > 0 && !existing.endsWith("\n") ? "\n" : "";
    await fs.promises.appendFile(excludeFile, `${sep}${pattern}\n`, "utf8");
  }
}

export async function branchExists(repoRoot: string, branch: string): Promise<boolean> {
  try {
    await git(repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]);
    return true;
  } catch {
    return false;
  }
}

export async function createWorktree(
  repoRoot: string,
  worktreePath: string,
  branch: string,
  startPoint: string,
): Promise<void> {
  await fs.promises.mkdir(path.dirname(worktreePath), { recursive: true });
  const exists = await branchExists(repoRoot, branch);
  if (exists) {
    await git(repoRoot, ["worktree", "add", "--force", worktreePath, branch]);
  } else {
    await git(repoRoot, ["worktree", "add", "--force", "-b", branch, worktreePath, startPoint]);
  }
}

export async function removeWorktree(repoRoot: string, worktreePath: string): Promise<void> {
  try {
    await git(repoRoot, ["worktree", "remove", "--force", worktreePath]);
  } catch {
    await git(repoRoot, ["worktree", "prune"]).catch(() => {});
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await fs.promises.rm(worktreePath, { recursive: true, force: true });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
    await git(repoRoot, ["worktree", "prune"]).catch(() => {});
  }
}

export async function worktreeDiffStat(worktreePath: string, baseCommit: string): Promise<DiffStat> {
  try {
    // Compare working tree + index + committed changes since baseCommit.
    // Using diff --shortstat against baseCommit covers both committed and staged/unstaged tracked changes.
    const [tracked, untrackedRaw] = await Promise.all([
      git(worktreePath, ["diff", "--shortstat", baseCommit]).catch(() => ""),
      git(worktreePath, ["ls-files", "--others", "--exclude-standard"]).catch(() => ""),
    ]);
    const untrackedFiles = untrackedRaw ? untrackedRaw.split(/\r?\n/).filter(Boolean).length : 0;

    let files = 0;
    let added = 0;
    let removed = 0;
    const fMatch = /(\d+)\s+files?\s+changed/i.exec(tracked);
    const aMatch = /(\d+)\s+insertions?\(\+\)/i.exec(tracked);
    const rMatch = /(\d+)\s+deletions?\(-\)/i.exec(tracked);
    if (fMatch) files = Number(fMatch[1]);
    if (aMatch) added = Number(aMatch[1]);
    if (rMatch) removed = Number(rMatch[1]);
    return { added, removed, files: files + untrackedFiles };
  } catch {
    return { added: 0, removed: 0, files: 0 };
  }
}

export async function worktreeStatus(worktreePath: string): Promise<string[]> {
  try {
    const out = await git(worktreePath, ["status", "--porcelain"]);
    return out ? out.split(/\r?\n/).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export async function autoCommitSnapshot(worktreePath: string, message: string): Promise<boolean> {
  try {
    const status = await worktreeStatus(worktreePath);
    if (!status.length) return false;
    await git(worktreePath, ["add", "-A"]);
    await git(worktreePath, [
      "-c",
      "user.name=Battle Royale Referee",
      "-c",
      "user.email=referee@battleroyale.local",
      "commit",
      "--no-verify",
      "-m",
      message,
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function diffSummary(worktreePath: string, baseCommit: string, maxChars = 6000): Promise<string> {
  try {
    const [stat, log, status] = await Promise.all([
      git(worktreePath, ["diff", "--stat", baseCommit]).catch(() => ""),
      git(worktreePath, ["log", "--oneline", `${baseCommit}..HEAD`]).catch(() => ""),
      git(worktreePath, ["status", "--short"]).catch(() => ""),
    ]);
    const parts = [
      log ? `Commits since base:\n${log}` : "Commits since base: (none)",
      stat ? `Diff stat vs base:\n${stat}` : "Diff stat vs base: (no tracked diff)",
      status ? `Uncommitted files:\n${status}` : "",
    ].filter(Boolean);
    return parts.join("\n\n").slice(0, maxChars);
  } catch {
    return "(diff summary unavailable)";
  }
}

export async function mergeBranch(repoRoot: string, branch: string): Promise<{ ok: boolean; output: string }> {
  try {
    const out = await git(repoRoot, ["merge", "--no-ff", branch, "-m", `Battle Royale: merge winner branch ${branch}`]);
    return { ok: true, output: out || `Merged ${branch}` };
  } catch (err) {
    return { ok: false, output: err instanceof Error ? err.message : String(err) };
  }
}
