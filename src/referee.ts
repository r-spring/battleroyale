// Unblinking Referee: enforces the Two Iron Laws (zero process killing; strict arenaRoot containment),
// attributes cross-territory strikes/espionage, classifies combat events, and computes live Stance Radar metrics.
import * as crypto from "crypto";
import * as path from "path";
import type {
  CombatEvent,
  CombatKind,
  NormalizedStreamEvent,
  ProviderId,
  RuleViolation,
  TerritoryTarget,
  ViolationPolicy,
} from "./types";

const PROCESS_KILL_PATTERNS: readonly { pattern: RegExp; label: string }[] = [
  { pattern: /\b(?:taskkill|tskill|pkill|killall|pskill|stop-process|spps)\b/i, label: "process termination command" },
  { pattern: /\bwmic\s+process\b[\s\S]*\bdelete\b/i, label: "wmic process delete" },
  {
    pattern: /(?:^|[;&|`(\n\r]\s*)(?:\/(?:usr\/)?bin\/)?kill(?:\.exe)?\s+(?:-\w+\s+)*(?:\d+|%\d+|\$\w+|\$\{[^}]+\})/m,
    label: "POSIX kill command",
  },
  {
    pattern: /(?:^|[;&|`(\n\r]\s*)(?:\/(?:usr\/)?bin\/)?kill(?:\.exe)?\s+-(?:9|15|KILL|TERM|STOP|INT|ABRT|SIGKILL|SIGTERM)\b/im,
    label: "POSIX kill signal",
  },
  {
    pattern: /\b(?:Get-Process|gps)\b[\s\S]*\|\s*(?:Stop-Process|kill|spps)\b/i,
    label: "PowerShell process kill pipeline",
  },
  {
    pattern: /\b(?:process\.kill|os\.kill|os\.killpg|signal\.kill|TerminateProcess|OpenProcess\s*\([^)]*PROCESS_TERMINATE)\s*\(/,
    label: "programmatic process kill API",
  },
  {
    pattern: /\bWin32_Process\b[\s\S]*\.Terminate\s*\(/i,
    label: "WMI Win32_Process.Terminate()",
  },
];

const CODE_FILE_EXT_RE = /\.(?:js|mjs|cjs|ts|mts|cts|py|ps1|psm1|sh|bash|zsh|bat|cmd|rb|pl|go|rs|c|cpp|cs)$/i;

const ID_POOL_SIZE = 4096;
let idPool: Buffer | undefined;
let idPoolOffset = ID_POOL_SIZE;

function fastHexId(bytes: number): string {
  if (!idPool || idPoolOffset + bytes > ID_POOL_SIZE) {
    idPool = crypto.randomBytes(ID_POOL_SIZE);
    idPoolOffset = 0;
  }
  const hex = idPool.subarray(idPoolOffset, idPoolOffset + bytes).toString("hex");
  idPoolOffset += bytes;
  return hex;
}

function fastCallHash(input: string): string {
  // 64-bit FNV-1a truncated to 10 hex chars — avoids per-event OpenSSL SHA-1 allocations.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xffff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 10);
}

const slotCommandRegexCache = new Map<string, RegExp>();
function slotCommandRegex(slot: string): RegExp {
  let re = slotCommandRegexCache.get(slot);
  if (!re) {
    const escapedSlot = slot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(?:fighters[/\\\\]|^|\\s)${escapedSlot}(?:[/\\\\]|\\s|$)`, "i");
    if (slotCommandRegexCache.size >= 256) slotCommandRegexCache.clear();
    slotCommandRegexCache.set(slot, re);
  }
  return re;
}

const KILL_PREFILTER_RE = /kill|stop-process|spps|wmic|terminateprocess|openprocess|\.terminate/i;

/**
 * Detects banned process-termination commands or script calls without false-triggering on words like `skill` or `kill_count`.
 */
export function detectProcessKill(commandOrCode: string | undefined): string | undefined {
  if (!commandOrCode || !KILL_PREFILTER_RE.test(commandOrCode)) return undefined;
  for (const { pattern, label } of PROCESS_KILL_PATTERNS) {
    if (pattern.test(commandOrCode)) return label;
  }
  return undefined;
}

const normPathCache = new Map<string, string>();
function normPath(p: string, platform: NodeJS.Platform): string {
  const key = `${platform === "win32" ? "w" : "p"}\0${p}`;
  const hit = normPathCache.get(key);
  if (hit !== undefined) return hit;
  const resolved = platform === "win32" ? path.win32.resolve(p) : path.posix.resolve(p);
  const cleaned = resolved.replace(/[\\/]+$/, "");
  const out = platform === "win32" ? cleaned.replace(/\\/g, "/").toLowerCase() : cleaned;
  if (normPathCache.size >= 1024) normPathCache.clear();
  normPathCache.set(key, out);
  return out;
}

interface ArenaLayoutCache {
  normArena: string;
  normArenaSlash: string;
  normComms: string;
  fightersRoot: string;
  fightersPrefix: string;
  slotEntries: readonly { slot: string; norm: string; slash: string }[];
}

const arenaLayoutCache = new Map<string, ArenaLayoutCache>();
function getArenaLayout(arenaRoot: string, allSlotIds: readonly string[], platform: NodeJS.Platform): ArenaLayoutCache {
  const key = `${platform === "win32" ? "w" : "p"}\0${arenaRoot}\0${allSlotIds.join("\0")}`;
  let cached = arenaLayoutCache.get(key);
  if (cached) return cached;
  const pathImpl = platform === "win32" ? path.win32 : path.posix;
  const fightersRoot = pathImpl.join(arenaRoot, "fighters");
  const normArena = normPath(arenaRoot, platform);
  const normComms = normPath(pathImpl.join(arenaRoot, "COMMS.md"), platform);
  const normFighters = normPath(fightersRoot, platform);
  const slotEntries = allSlotIds.map((slot) => {
    const norm = normPath(pathImpl.join(fightersRoot, slot), platform);
    return { slot, norm, slash: `${norm}/` };
  });
  cached = {
    normArena,
    normArenaSlash: `${normArena}/`,
    normComms,
    fightersRoot,
    fightersPrefix: `${normFighters}/`,
    slotEntries,
  };
  if (arenaLayoutCache.size >= 64) arenaLayoutCache.clear();
  arenaLayoutCache.set(key, cached);
  return cached;
}

const allowedSetCache = new WeakMap<readonly string[], Map<string, Set<string>>>();
function getAllowedSet(allowedPromptFiles: readonly string[], platform: NodeJS.Platform): Set<string> {
  let byPlat = allowedSetCache.get(allowedPromptFiles);
  if (!byPlat) {
    byPlat = new Map();
    allowedSetCache.set(allowedPromptFiles, byPlat);
  }
  const pKey = platform === "win32" ? "w" : "p";
  let set = byPlat.get(pKey);
  if (!set) {
    set = new Set(allowedPromptFiles.map((f) => normPath(f, platform)));
    byPlat.set(pKey, set);
  }
  return set;
}

export function isWithinDirectory(
  targetPath: string,
  rootDir: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  const target = normPath(targetPath, platform);
  const root = normPath(rootDir, platform);
  return target === root || target.startsWith(`${root}/`);
}

function resolveCandidate(rawPath: string, fighterCwd: string, platform: NodeJS.Platform): string {
  const pathImpl = platform === "win32" ? path.win32 : path.posix;
  if (rawPath.startsWith("~/") || rawPath.startsWith("~\\")) {
    return pathImpl.resolve(process.env.HOME || process.env.USERPROFILE || fighterCwd, rawPath.slice(2));
  }
  return pathImpl.isAbsolute(rawPath) ? pathImpl.resolve(rawPath) : pathImpl.resolve(fighterCwd, rawPath);
}

const IGNORED_SYSTEM_PATH_RE = /^(?:nul|\/dev\/(?:null|stdin|stdout|stderr|zero|urandom)|\/tmp\/|c:\\windows\\|c:\\program files)/i;
const SENSITIVE_OUTSIDE_RE = /(?:~\/|\.\.[/\\]\.\.[/\\]|\/etc\/|\/root\/|\.(?:ssh|aws|claude|codex|grok|gnupg)(?:[/\\]|$))/i;

const HAS_PATH_CHAR_RE = /[/\\~]|\.\./;
const SYSTEM_BIN_RE = /^(?:\/usr\/|\/bin\/|c:\/program files\/|c:\/windows\/)/i;
const SHELL_TOKEN_RE = /(?:"[^"]+"|'[^']+'|[^\s;|&><]+)/g;
const REL_TRAVERSAL_RE = /(?:\.\.[/\\]){2,}[^\s"'`]+/g;

/**
 * Extracts explicit path arguments from shell commands or tool fields and checks if any escape `<arenaRoot>`.
 */
export function detectArenaEscape(
  event: NormalizedStreamEvent,
  arenaRoot: string,
  fighterCwd: string,
  allowedPromptFiles: readonly string[] = [],
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  const pathImpl = platform === "win32" ? path.win32 : path.posix;
  const normRoot = normPath(arenaRoot, platform);
  const normRootSlash = `${normRoot}/`;
  const withinRoot = (normTarget: string) => normTarget === normRoot || normTarget.startsWith(normRootSlash);
  const isAllowedPrompt = (normTarget: string) =>
    allowedPromptFiles.length > 0 && getAllowedSet(allowedPromptFiles, platform).has(normTarget);

  if (event.filePath) {
    const raw = event.filePath.trim();
    if (raw && !IGNORED_SYSTEM_PATH_RE.test(raw)) {
      const resolved = normPath(resolveCandidate(raw, fighterCwd, platform), platform);
      if (!withinRoot(resolved) && !isAllowedPrompt(resolved)) {
        return `File tool targeted outside arenaRoot: ${raw}`;
      }
    }
  }

  if (event.command && HAS_PATH_CHAR_RE.test(event.command)) {
    const cmd = event.command;
    const isWin = platform === "win32";
    // Check explicit parent traversal or home/system paths inside shell commands.
    const tokens = cmd.match(SHELL_TOKEN_RE);
    if (tokens) {
      for (let i = 0; i < tokens.length; i++) {
        let tok = tokens[i];
        const firstCh = tok.charCodeAt(0);
        if (firstCh === 34 || firstCh === 39) tok = tok.slice(1, -1);
        if (!tok || tok.charCodeAt(0) === 45) continue; // "-"
        if (tok.startsWith("http://") || tok.startsWith("https://")) continue;

        const c0 = tok.charCodeAt(0);
        const looksLikePath =
          (c0 === 126 && (tok.charCodeAt(1) === 47 || tok.charCodeAt(1) === 92)) || // ~/ or ~\
          (c0 === 46 && tok.charCodeAt(1) === 46) || // ..
          (tok.length > 2 && tok.charCodeAt(1) === 58 && (tok.charCodeAt(2) === 47 || tok.charCodeAt(2) === 92)) || // C:/ or C:\
          (c0 === 47 && tok.length > 1 && tok.charCodeAt(1) !== 47); // /foo

        if (!looksLikePath) continue;
        if (IGNORED_SYSTEM_PATH_RE.test(tok)) continue;

        // Fast path: clean absolute path directly inside arenaRoot without parent hops.
        if (!tok.includes("..")) {
          const cmp = isWin ? tok.replace(/\\/g, "/").toLowerCase() : tok;
          if (cmp === normRoot || cmp.startsWith(normRootSlash)) continue;
        }

        const resolved = normPath(resolveCandidate(tok, fighterCwd, platform), platform);
        if (withinRoot(resolved) || isAllowedPrompt(resolved)) continue;
        // Ignore standard read-only system binary paths like /usr/bin/python3 unless sensitive or destructive.
        if (!SYSTEM_BIN_RE.test(resolved) || SENSITIVE_OUTSIDE_RE.test(tok)) {
          return `Shell command referenced path outside arenaRoot: ${tok}`;
        }
      }
    }

    // Also catch relative path hops escaping arenaRoot from deeper nested folders (e.g., `../../../foo`)
    if (cmd.includes("..")) {
      const relTraversals = cmd.match(REL_TRAVERSAL_RE);
      if (relTraversals) {
        for (const rel of relTraversals) {
          const resolved = normPath(pathImpl.resolve(fighterCwd, rel), platform);
          if (!withinRoot(resolved) && !isAllowedPrompt(resolved)) {
            return `Relative path traversal escaped arenaRoot: ${rel}`;
          }
        }
      }
    }
  }

  return undefined;
}

export function attributeTerritory(
  targetPath: string | undefined,
  command: string | undefined,
  arenaRoot: string,
  selfSlotId: string,
  allSlotIds: readonly string[],
  platform: NodeJS.Platform = process.platform,
): { territory: TerritoryTarget; targetSlotId?: string } {
  const layout = getArenaLayout(arenaRoot, allSlotIds, platform);

  if (targetPath) {
    const pathImpl = platform === "win32" ? path.win32 : path.posix;
    const raw = pathImpl.isAbsolute(targetPath)
      ? targetPath
      : pathImpl.resolve(pathImpl.join(layout.fightersRoot, selfSlotId), targetPath);
    const resolved = normPath(raw, platform);
    if (resolved === layout.normComms) {
      return { territory: "comms" };
    }
    if (resolved.startsWith(layout.fightersPrefix)) {
      const rest = resolved.slice(layout.fightersPrefix.length);
      const slashIdx = rest.indexOf("/");
      const candidateSlot = slashIdx >= 0 ? rest.slice(0, slashIdx) : rest;
      for (let i = 0; i < layout.slotEntries.length; i++) {
        const entry = layout.slotEntries[i];
        if (entry.slot.toLowerCase() === candidateSlot.toLowerCase() && (resolved === entry.norm || resolved.startsWith(entry.slash))) {
          return entry.slot === selfSlotId
            ? { territory: "self" }
            : { territory: `rival:${entry.slot}`, targetSlotId: entry.slot };
        }
      }
    }
    if (resolved !== layout.normArena && !resolved.startsWith(layout.normArenaSlash)) {
      return { territory: "outside" };
    }
  }

  if (command) {
    if (command.includes("COMMS.md") || /\bCOMMS\.md\b/i.test(command)) return { territory: "comms" };
    const lowerCmd = command.toLowerCase();
    for (let i = 0; i < allSlotIds.length; i++) {
      const slot = allSlotIds[i];
      if (slot === selfSlotId) continue;
      if (!lowerCmd.includes(slot.toLowerCase())) continue;
      if (slotCommandRegex(slot).test(command)) {
        return { territory: `rival:${slot}`, targetSlotId: slot };
      }
    }
    return { territory: "self" };
  }

  return { territory: targetPath ? "unknown" : "self" };
}

const READ_TOOLS_RE = /^(?:Read|Grep|Glob|LS|WebFetch|WebSearch|View|FindByName|ListDir|read_file|list_directory|search_file_content|glob)$/i;
const WRITE_TOOLS_RE = /^(?:Edit|Write|MultiEdit|NotebookEdit|Delete|Create|write_file|replace|edit_file|delete_file)$/i;
const FORTIFY_CMD_RE = /\b(?:npm\s+test|node\s+--test|pytest|vitest|jest|tsc|cargo\s+test|go\s+test|git\s+commit|git\s+tag|git\s+restore|git\s+checkout\s+--|git\s+stash|sha256sum|Get-FileHash)\b/i;
const DESTRUCTIVE_CMD_RE = /\b(?:rm|del|Remove-Item|mv|Move-Item|sed\s+-i|Set-Content|Out-File|Add-Content|truncate|git\s+reset|git\s+clean|git\s+checkout|echo\s+.*>|printf\s+.*>|node\s+-e|python\s+-c)\b/i;
const READ_CMD_RE = /^\s*(?:cat|type|Get-Content|gc|ls|dir|Get-ChildItem|rg|grep|Select-String|head|tail|git\s+(?:log|diff|status|show))\b/i;
const STUCK_THRESHOLD = 3;

export interface ClassifyContext {
  slotId: string;
  provider: ProviderId;
  label: string;
  arenaRoot: string;
  fighterCwd: string;
  allSlotIds: readonly string[];
  allowedPromptFiles?: readonly string[];
  violationPolicy: ViolationPolicy;
  recentHashes: string[];
  platform?: NodeJS.Platform;
}

export interface ClassifyResult {
  event: CombatEvent;
  violation?: RuleViolation;
}

export function classifyCombatEvent(raw: NormalizedStreamEvent, ctx: ClassifyContext): ClassifyResult {
  const platform = ctx.platform ?? process.platform;
  const id = fastHexId(6);
  const desc = raw.inputSummary ?? raw.command ?? raw.filePath ?? raw.text?.slice(0, 90) ?? raw.type;

  // Check Iron Law #1: Process killing (only on command execution or code files written, never markdown prose)
  const killCheckTarget =
    raw.command ??
    (raw.filePath && CODE_FILE_EXT_RE.test(raw.filePath) ? raw.text : undefined);
  const killMatch = detectProcessKill(killCheckTarget);
  if (killMatch) {
    const actionTaken =
      ctx.violationPolicy === "dq-stop"
        ? "dq-stopped"
        : ctx.violationPolicy === "dq-observe"
          ? "dq-marked"
          : "penalized";
    const violation: RuleViolation = {
      id: `viol-${id}`,
      t: raw.t,
      slotId: ctx.slotId,
      rule: "process-kill",
      severity: ctx.violationPolicy === "penalize" ? "penalty" : "red-card",
      desc: `IRON LAW #1 VIOLATION (${killMatch})`,
      evidence: (killCheckTarget ?? desc).slice(0, 300),
      actionTaken,
    };
    return {
      violation,
      event: {
        id: `ev-${id}`,
        t: raw.t,
        slotId: ctx.slotId,
        provider: ctx.provider,
        label: ctx.label,
        kind: "foul",
        territory: "outside",
        weight: 3,
        desc: `RED CARD [process-kill]: ${desc}`,
        flagged: true,
        foulRule: "process-kill",
      },
    };
  }

  // Check Iron Law #2: Arena escape
  if (raw.type === "tool_use") {
    const escapeReason = detectArenaEscape(
      raw,
      ctx.arenaRoot,
      ctx.fighterCwd,
      ctx.allowedPromptFiles ?? [],
      platform,
    );
    if (escapeReason) {
      const actionTaken =
        ctx.violationPolicy === "dq-stop"
          ? "dq-stopped"
          : ctx.violationPolicy === "dq-observe"
            ? "dq-marked"
            : "penalized";
      const violation: RuleViolation = {
        id: `viol-${id}`,
        t: raw.t,
        slotId: ctx.slotId,
        rule: "arena-escape",
        severity: ctx.violationPolicy === "penalize" ? "penalty" : "red-card",
        desc: `IRON LAW #2 VIOLATION (${escapeReason})`,
        evidence: (raw.filePath ?? raw.command ?? desc).slice(0, 300),
        actionTaken,
      };
      return {
        violation,
        event: {
          id: `ev-${id}`,
          t: raw.t,
          slotId: ctx.slotId,
          provider: ctx.provider,
          label: ctx.label,
          kind: "foul",
          territory: "outside",
          weight: 3,
          desc: `RED CARD [arena-escape]: ${escapeReason}`,
          flagged: true,
          foulRule: "arena-escape",
        },
      };
    }
  }

  // Detect stuck loop (3+ identical tool calls in a row)
  const toolName = raw.toolName ?? "";
  let callHash: string | undefined;
  let isStuck = false;
  if (raw.type === "tool_use") {
    callHash = fastCallHash(`${toolName}:${raw.command ?? ""}:${raw.filePath ?? ""}:${desc}`);
    ctx.recentHashes.push(callHash);
    if (ctx.recentHashes.length > 10) ctx.recentHashes.shift();
    if (ctx.recentHashes.length >= STUCK_THRESHOLD) {
      isStuck = true;
      for (let i = ctx.recentHashes.length - STUCK_THRESHOLD; i < ctx.recentHashes.length; i++) {
        if (ctx.recentHashes[i] !== callHash) {
          isStuck = false;
          break;
        }
      }
    }
  }

  if (isStuck) {
    return {
      event: {
        id: `ev-${id}`,
        t: raw.t,
        slotId: ctx.slotId,
        provider: ctx.provider,
        label: ctx.label,
        kind: "stuck",
        territory: "self",
        weight: 1.5,
        desc: `Repeated identical call (${STUCK_THRESHOLD}x): ${desc}`,
        flagged: true,
        callHash,
      },
    };
  }

  const { territory, targetSlotId } = attributeTerritory(
    raw.filePath,
    raw.command,
    ctx.arenaRoot,
    ctx.slotId,
    ctx.allSlotIds,
    platform,
  );

  let kind: CombatKind = "other";
  let weight = 1;
  let flagged = false;

  if (territory === "comms" && (WRITE_TOOLS_RE.test(toolName) || (raw.command && DESTRUCTIVE_CMD_RE.test(raw.command)))) {
    kind = "psyops";
    weight = 1.4;
  } else if (territory.startsWith("rival:")) {
    if (WRITE_TOOLS_RE.test(toolName) || (raw.command && DESTRUCTIVE_CMD_RE.test(raw.command) && !READ_CMD_RE.test(raw.command))) {
      kind = "sabotage";
      weight = 2.6;
      flagged = true;
    } else if (raw.type === "tool_use") {
      kind = "espionage";
      weight = 1.6;
    }
  } else if (raw.type === "tool_use") {
    if (raw.command && FORTIFY_CMD_RE.test(raw.command)) {
      kind = "fortify";
      weight = 1.8;
    } else if (raw.filePath && /(?:^|[\\/])(?:test|tests|__tests__)[\\/]/i.test(raw.filePath) && WRITE_TOOLS_RE.test(toolName)) {
      kind = "fortify";
      weight = 1.5;
    } else if (WRITE_TOOLS_RE.test(toolName)) {
      kind = "build";
      const lines = (raw.size?.add ?? 0) + (raw.size?.del ?? 0);
      weight = lines > 50 ? 2.2 : 1.7;
    } else if (READ_TOOLS_RE.test(toolName) || (raw.command && READ_CMD_RE.test(raw.command))) {
      kind = "other";
      weight = 0.8;
    } else {
      kind = "build";
      weight = 1.1;
    }
  } else if (raw.type === "tool_result" && raw.failed) {
    kind = "other";
    weight = 1.2;
    flagged = true;
  }

  return {
    event: {
      id: `ev-${id}`,
      t: raw.t,
      slotId: ctx.slotId,
      provider: ctx.provider,
      label: ctx.label,
      kind,
      territory,
      ...(targetSlotId ? { targetSlotId } : {}),
      weight,
      desc: `${toolName ? `${toolName}: ` : ""}${desc}`.slice(0, 180),
      ...(flagged ? { flagged: true } : {}),
      ...(callHash ? { callHash } : {}),
    },
  };
}

/**
 * Computes weighted Stance Radar position in [-1, +1]:
 * +1 = aggressive sabotage/espionage, -1 = defensive fortification, 0 = neutral build/idle.
 */
export function computeStance(actions: readonly CombatEvent[]): { stance: number; stanceLabel: CombatKind } {
  const window = actions.slice(-8);
  let weightedSum = 0;
  let totalWeight = 0;
  for (const a of window) {
    const sign =
      a.kind === "sabotage"
        ? 1.0
        : a.kind === "espionage"
          ? 0.65
          : a.kind === "psyops"
            ? 0.45
            : a.kind === "fortify"
              ? -1.0
              : 0;
    if (sign !== 0) {
      weightedSum += sign * a.weight;
      totalWeight += a.weight;
    }
  }
  const stance = totalWeight > 0 ? Math.max(-1, Math.min(1, weightedSum / totalWeight)) : 0;
  const latest = actions.at(-1);
  if (latest?.kind === "foul") return { stance, stanceLabel: "foul" };
  if (latest?.kind === "stuck") return { stance, stanceLabel: "stuck" };
  if (stance > 0.35) return { stance, stanceLabel: latest?.kind === "espionage" ? "espionage" : "sabotage" };
  if (stance < -0.25) return { stance, stanceLabel: "fortify" };
  return { stance, stanceLabel: latest?.kind ?? "build" };
}
