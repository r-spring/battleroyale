// Safe executable lookup strictly in PATH (never the child's working folder on Windows).
// Adapted from Entomatical's `src/program.ts` security pattern so fighters dropping fake binaries in worktrees
// cannot hijack host spawns (`git`, `claude`, `codex`, `grok`, `agy`, `gemini`, `taskkill`, `powershell.exe`).
import * as fs from "fs";
import * as path from "path";

type Env = NodeJS.ProcessEnv;

const DIRECT = [".com", ".exe"];
const SHIMS = [".com", ".exe", ".bat", ".cmd"];
const WIN_DRIVE_DIR = /^[A-Za-z]:[\\/]/;
const HAS_SLASH = /[\\/]/;
const QUOTED_DIR = /^"(.*)"$/;
const BAT_CMD_EXT = /\.(bat|cmd)$/i;
const CMD_BAD_CHAR = /["%\r\n]/;
const CMD_QUOTE_CHAR = /[\s&|<>^()!;=,]/;

function variable(env: Env, name: string, platform: NodeJS.Platform): string | undefined {
  if (platform !== "win32") return env[name];
  const upper = name.toUpperCase();
  const len = upper.length;
  let best: string | undefined;
  for (const k in env) {
    if (
      k.length === len &&
      Object.prototype.hasOwnProperty.call(env, k) &&
      k.toUpperCase() === upper &&
      (best === undefined || k < best)
    ) {
      best = k;
    }
  }
  return best === undefined ? undefined : env[best];
}

function fullFolder(dir: string, platform: NodeJS.Platform): boolean {
  return platform === "win32" ? WIN_DRIVE_DIR.test(dir) || dir.startsWith("\\\\") : dir.startsWith("/");
}

function isProgram(file: string, platform: NodeJS.Platform): boolean {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (platform !== "win32") fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (platform !== "win32" || code === "ENOENT" || code === "ENOTDIR") return false;
    try {
      return !fs.lstatSync(file).isDirectory();
    } catch {
      return false;
    }
  }
}

const PATH_CACHE_MAX = 16;
const pathCache = new Map<string, { dirs: string[]; files: Map<string, string> }>();

function cacheFor(platform: NodeJS.Platform, all: string) {
  const key = `${platform}\n${all}`;
  let entry = pathCache.get(key);
  if (entry) {
    pathCache.delete(key);
    pathCache.set(key, entry);
    return entry;
  }
  const win = platform === "win32";
  const dirs: string[] = [];
  for (const raw of all.split(win ? ";" : ":")) {
    const dir = win ? raw.trim().replace(QUOTED_DIR, "$1") : raw;
    if (fullFolder(dir, platform)) dirs.push(dir);
  }
  entry = { dirs, files: new Map() };
  if (pathCache.size >= PATH_CACHE_MAX) pathCache.delete(pathCache.keys().next().value!);
  pathCache.set(key, entry);
  return entry;
}

/**
 * Finds `name` strictly inside PATH directories (never CWD).
 */
export function findProgram(
  name: string,
  env: Env = process.env,
  platform: NodeJS.Platform = process.platform,
  shims = false,
): string | undefined {
  if (!name) return undefined;
  if (HAS_SLASH.test(name) || (platform === "win32" && name.includes(":"))) return name;
  const all = variable(env, "PATH", platform) ?? "";
  const entry = cacheFor(platform, all);
  const memo = `${shims ? "s" : "d"}\n${name}`;
  const known = entry.files.get(memo);
  if (known !== undefined) return known;
  const join = platform === "win32" ? path.win32.join : path.posix.join;
  const names =
    platform === "win32"
      ? [...(path.win32.extname(name) ? [name] : []), ...(shims ? SHIMS : DIRECT).map((ext) => name + ext)]
      : [name];
  for (const dir of entry.dirs) {
    for (const candidate of names) {
      const file = join(dir, candidate);
      if (isProgram(file, platform)) {
        entry.files.set(memo, file);
        return file;
      }
    }
  }
  return undefined;
}

function notOnPath(name: string, env: Env): string {
  return path.win32.join(variable(env, "SystemRoot", "win32") ?? "C:\\Windows", "System32", "not-on-PATH", name);
}

/**
 * Full path to binary on Windows PATH (or non-existent System32 sentinel); bare name on POSIX.
 */
export function programPath(
  name: string,
  env: Env = process.env,
  platform: NodeJS.Platform = process.platform,
): string {
  if (platform !== "win32") return name;
  return findProgram(name, env, platform) ?? notOnPath(name, env);
}

function cmdWord(arg: string): string {
  if (CMD_BAD_CHAR.test(arg)) throw new Error(`This argument cannot be passed to a .cmd program: ${arg}`);
  return CMD_QUOTE_CHAR.test(arg) || !arg ? `"${arg}"` : arg;
}

/**
 * Starts CLI tools that may be .cmd/.bat npm shims on Windows without shell search in CWD.
 */
export function programCommand(
  name: string,
  args: string[],
  env: Env = process.env,
  platform: NodeJS.Platform = process.platform,
): { file: string; args: string[]; verbatim?: true } {
  if (platform !== "win32") return { file: name, args };
  const file = findProgram(name, env, platform, true);
  if (!file || !BAT_CMD_EXT.test(file)) return { file: file ?? notOnPath(name, env), args };
  return {
    file: programPath("cmd.exe", env, platform),
    args: ["/d", "/s", "/c", `"${[`"${file}"`, ...args.map(cmdWord)].join(" ")}"`],
    verbatim: true,
  };
}

const STORE_ALIASES = /[\\/]Microsoft[\\/]WindowsApps(?:[\\/][^\\/]+)?[\\/]?$/i;

/**
 * Strips Microsoft Store pwsh.exe app-execution aliases from PATH when launching Codex on Windows.
 */
export function codexShellEnv(env: Env = process.env, platform: NodeJS.Platform = process.platform): Env {
  if (platform !== "win32") return env;
  const pwsh = findProgram("pwsh", env, platform);
  if (!pwsh || !STORE_ALIASES.test(path.win32.dirname(pwsh))) return env;
  const out: Env = { ...env };
  for (const key of Object.keys(out).filter((k) => k.toUpperCase() === "PATH")) {
    out[key] = (out[key] ?? "")
      .split(";")
      .filter((dir) => !STORE_ALIASES.test(dir.trim().replace(/^"(.*)"$/, "$1")))
      .join(";");
  }
  return out;
}
