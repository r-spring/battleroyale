// Provider discovery (accounts, live CLI models/efforts) & full-auto fighter invocation.
// Supports claude, codex, grok, antigravity, gemini, and custom CLI providers.
// Pure Node + child_process (no VS Code imports).
import { execFile, spawn, type ChildProcess } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { createInterface } from "readline";
import { codexShellEnv, findProgram, programCommand, programPath } from "./program";
import type {
  CustomProviderSpec,
  FighterConfig,
  ProviderCatalog,
  ProviderId,
  ProviderModelInfo,
  ProviderStatus,
} from "./types";

const CLAUDE_FALLBACK_IDS: Record<string, string> = {
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
  fable: "claude-fable-5-2",
};

const CLAUDE_DEFAULT_EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const CODEX_EFFORTS_ORDER = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"];
const AGY_EFFORTS_ORDER = ["low", "medium", "high", "xhigh", "max"];
const EFFORT_SUFFIX_RE = /-(low|medium|high|xhigh|max)$/i;
const EFFORT_LABEL_RE = /\s*\((low|medium|high|xhigh|extra(?:\s+high)?|max)\)$/i;

const STRIP_SESSION_ENV = new Set([
  "ENTOMATICAL_SESSION",
  "CODEX_THREAD_ID",
  "CLAUDE_CODE_SESSION_ID",
  "CLAUDECODE",
]);

export function sanitizeChildEnv(base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = { ...base };
  for (const k of Object.keys(out)) {
    if (STRIP_SESSION_ENV.has(k.toUpperCase())) delete out[k];
  }
  return out;
}

export function killProcessTree(child: ChildProcess): void {
  const pid = child.pid;
  const alive = () => child.exitCode === null && child.signalCode === null;
  if (!pid || !alive()) {
    try {
      child.kill();
    } catch {
      /* already exited */
    }
    return;
  }
  if (process.platform === "win32") {
    execFile(programPath("taskkill"), ["/PID", String(pid), "/T", "/F"], { windowsHide: true }, (err) => {
      if (err && alive()) {
        try {
          child.kill();
        } catch {
          /* already exited */
        }
      }
    });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      child.kill("SIGTERM");
    } catch {
      /* already exited */
    }
  }
  const escalate = setTimeout(() => {
    if (!alive()) return;
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      try {
        child.kill("SIGKILL");
      } catch {
        /* already exited */
      }
    }
  }, 1500);
  escalate.unref?.();
  child.once("exit", () => clearTimeout(escalate));
}

function listSubdirs(rootDir: string): string[] {
  try {
    return fs
      .readdirSync(rootDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
}

export function discoverClaudeAccounts(homeDir = os.homedir()): string[] {
  const out: string[] = [];
  if (fs.existsSync(path.join(homeDir, ".claude"))) out.push("default");
  for (const name of listSubdirs(path.join(homeDir, ".claude-accounts"))) {
    out.push(name);
  }
  return out.length ? out : ["default"];
}

export function resolveClaudeConfigDir(account?: string, homeDir = os.homedir()): string | undefined {
  if (!account || account === "default") return undefined;
  const candidate = path.join(homeDir, ".claude-accounts", account);
  return fs.existsSync(candidate) ? candidate : undefined;
}

export function discoverGrokAccounts(homeDir = os.homedir()): string[] {
  const out: string[] = [];
  if (fs.existsSync(path.join(homeDir, ".grok"))) out.push("default");
  for (const name of listSubdirs(path.join(homeDir, ".grok-accounts"))) {
    out.push(name);
  }
  return out.length ? out : ["default"];
}

export function resolveGrokHome(account?: string, homeDir = os.homedir()): string | undefined {
  if (!account || account === "default") return undefined;
  const candidate = path.join(homeDir, ".grok-accounts", account);
  return fs.existsSync(candidate) ? candidate : undefined;
}

export function parseClaudeInitModels(raw: unknown): ProviderModelInfo[] {
  const rows = (Array.isArray(raw) ? raw : []).filter((r): r is Record<string, unknown> => !!r && typeof r === "object");
  const out: ProviderModelInfo[] = [];
  for (const r of rows) {
    const id = String(typeof r.resolvedModel === "string" ? r.resolvedModel : r.value ?? "")
      .trim()
      .toLowerCase();
    if (!id || id === "default" || out.some((m) => m.id === id)) continue;
    const efforts = Array.isArray(r.supportedEffortLevels)
      ? r.supportedEffortLevels.filter((e): e is string => typeof e === "string" && !!e)
      : [...CLAUDE_DEFAULT_EFFORTS];
    const label =
      typeof r.displayName === "string" && r.displayName.trim() && r.value !== "default" ? r.displayName.trim() : id;
    out.push({ id, label, efforts });
  }
  return out;
}

export function parseGrokModelsOutput(text: string): ProviderModelInfo[] {
  const out: ProviderModelInfo[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    const bullet = /^[*-]\s+([A-Za-z0-9._-]+)(?:\s+\(default\))?/.exec(trimmed);
    const id = bullet?.[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const isDefault = /\(default\)/i.test(trimmed);
    out.push({
      id,
      label: isDefault ? `${id} (default)` : id,
      efforts: ["low", "medium", "high"],
    });
  }
  return out;
}

export function parseAgyModelsOutput(text: string): ProviderModelInfo[] {
  const byId = new Map<string, ProviderModelInfo>();
  for (const rawLine of text.split(/\r?\n/)) {
    const parts = rawLine.split("\t");
    if (parts.length !== 2) continue;
    const rawId = parts[0].trim();
    const rawLabel = parts[1].trim();
    if (!rawId || !/^[\w.-]+$/.test(rawId) || !rawLabel) continue;
    const effort = EFFORT_SUFFIX_RE.exec(rawId)?.[1]?.toLowerCase();
    const baseId = effort ? rawId.replace(EFFORT_SUFFIX_RE, "") : rawId;
    const baseLabel = effort ? rawLabel.replace(EFFORT_LABEL_RE, "").trim() : rawLabel;
    let entry = byId.get(baseId);
    if (!entry) {
      entry = { id: baseId, label: baseLabel || baseId, efforts: [] };
      byId.set(baseId, entry);
    }
    if (effort && !entry.efforts.includes(effort)) {
      entry.efforts.push(effort);
    }
  }
  for (const entry of byId.values()) {
    entry.efforts.sort((a, b) => AGY_EFFORTS_ORDER.indexOf(a) - AGY_EFFORTS_ORDER.indexOf(b));
  }
  return [...byId.values()];
}

export function parseCodexModelsList(rawList: unknown[]): ProviderModelInfo[] {
  const visible: ProviderModelInfo[] = [];
  const hidden: ProviderModelInfo[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    if (typeof m.model !== "string" || !m.model.trim()) continue;
    const efforts = (Array.isArray(m.supportedReasoningEfforts) ? m.supportedReasoningEfforts : [])
      .map((e: unknown) =>
        typeof e === "string"
          ? e
          : e && typeof e === "object" && typeof (e as Record<string, unknown>).reasoningEffort === "string"
            ? ((e as Record<string, unknown>).reasoningEffort as string)
            : "",
      )
      .filter(Boolean);
    efforts.sort((a, b) => CODEX_EFFORTS_ORDER.indexOf(a) - CODEX_EFFORTS_ORDER.indexOf(b));
    const info: ProviderModelInfo = {
      id: m.model.trim(),
      label: typeof m.displayName === "string" && m.displayName.trim() ? m.displayName.trim() : m.model.trim(),
      efforts,
      ...(m.hidden === true ? { hidden: true } : {}),
    };
    if (info.hidden) hidden.push(info);
    else visible.push(info);
  }
  return [...visible, ...hidden];
}

export async function discoverClaudeStatus(timeoutMs = 15_000, env = sanitizeChildEnv()): Promise<ProviderStatus> {
  const binaryPath = findProgram("claude", process.env, process.platform, true);
  const accounts = discoverClaudeAccounts();
  const fallbackModels: ProviderModelInfo[] = Object.entries(CLAUDE_FALLBACK_IDS).map(([shortName, id]) => ({
    id,
    label: `${shortName.charAt(0).toUpperCase() + shortName.slice(1)} (${id})`,
    efforts: [...CLAUDE_DEFAULT_EFFORTS],
  }));

  if (!binaryPath) {
    return { provider: "claude", available: false, accounts, models: fallbackModels, error: "claude binary not on PATH" };
  }

  try {
    const models = await new Promise<ProviderModelInfo[]>((resolve, reject) => {
      // Use the same CLI profile for login, discovery and requests.
      const cmd = programCommand(
        "claude",
        ["--print", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--safe-mode",
          "--tools", "", "--strict-mcp-config", "--no-session-persistence"],
        env,
      );
      const child = spawn(cmd.file, cmd.args, {
        cwd: os.homedir(),
        env,
        windowsHide: true,
        windowsVerbatimArguments: cmd.verbatim,
      });
      const reader = createInterface({ input: child.stdout });
      let done = false;
      const finish = (err?: Error, out?: ProviderModelInfo[]) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reader.close();
        killProcessTree(child);
        if (err) reject(err);
        else resolve(out ?? []);
      };
      const timer = setTimeout(() => finish(new Error("claude model discovery timed out")), timeoutMs);
      timer.unref?.();
      child.on("error", (e) => finish(e));
      child.stdin.on("error", (e) => finish(e));
      child.on("exit", () => finish(new Error("claude exited before responding")));
      child.stderr.resume();
      reader.on("line", (line) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(line) as Record<string, unknown>;
        } catch {
          return;
        }
        const resp = msg.response as Record<string, unknown> | undefined;
        if (msg.type === "control_response" && resp?.request_id === "initialize") {
          const inner = resp.response as Record<string, unknown> | undefined;
          const parsed = parseClaudeInitModels(inner?.models);
          if (parsed.length) finish(undefined, parsed);
          else finish(new Error("claude initialize returned empty model list"));
        }
      });
      try {
        child.stdin.write(
          JSON.stringify({ type: "control_request", request_id: "initialize", request: { subtype: "initialize" } }) + "\n",
        );
      } catch (e) {
        finish(e instanceof Error ? e : new Error(String(e)));
      }
    });
    return { provider: "claude", available: true, binaryPath, accounts, models };
  } catch (err) {
    return {
      provider: "claude",
      available: true,
      binaryPath,
      accounts,
      models: fallbackModels,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function discoverCodexStatus(timeoutMs = 15_000, env = codexShellEnv(sanitizeChildEnv()),
  details?: { identity?: string; limits?: unknown }): Promise<ProviderStatus> {
  const binaryPath = findProgram("codex", env, process.platform, true);
  const fallbackModels: ProviderModelInfo[] = [
    { id: "gpt-6.2-sol", label: "GPT-6.2 Sol", efforts: ["low", "medium", "high", "xhigh", "max", "ultra"] },
  ];
  if (!binaryPath) {
    return { provider: "codex", available: false, accounts: ["default"], models: fallbackModels, error: "codex binary not on PATH" };
  }
  try {
    const models = await new Promise<ProviderModelInfo[]>((resolve, reject) => {
      const cmd = programCommand("codex", ["app-server"], env);
      const child = spawn(cmd.file, cmd.args, {
        cwd: os.homedir(),
        env,
        windowsHide: true,
        windowsVerbatimArguments: cmd.verbatim,
        stdio: ["pipe", "pipe", "ignore"],
      });
      const reader = createInterface({ input: child.stdout });
      let done = false;
      let nextId = 1;
      const pending = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>();

      const finish = (err?: Error, out?: ProviderModelInfo[]) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reader.close();
        for (const p of pending.values()) p.fail(err ?? new Error("closed"));
        pending.clear();
        killProcessTree(child);
        if (err) reject(err);
        else resolve(out ?? []);
      };

      const request = (method: string, params?: unknown) =>
        new Promise<Record<string, unknown>>((ok, fail) => {
          const id = nextId++;
          pending.set(id, { ok: (v) => ok((v ?? {}) as Record<string, unknown>), fail });
          try {
            child.stdin.write(JSON.stringify({ id, method, params }) + "\n");
          } catch (e) {
            pending.delete(id);
            fail(e instanceof Error ? e : new Error(String(e)));
          }
        });

      const timer = setTimeout(() => finish(new Error("codex app-server timed out")), timeoutMs);
      timer.unref?.();
      child.on("error", (e) => finish(e));
      child.stdin.on("error", (e) => finish(e));
      child.on("exit", () => finish(new Error("codex exited before answering")));
      reader.on("line", (line) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(line) as Record<string, unknown>;
        } catch {
          return;
        }
        if (typeof msg.id === "number" && !("method" in msg)) {
          const p = pending.get(msg.id);
          if (!p) return;
          pending.delete(msg.id);
          if (msg.error) {
            const errMsg = typeof (msg.error as Record<string, unknown>).message === "string"
              ? ((msg.error as Record<string, unknown>).message as string)
              : "Codex RPC error";
            p.fail(new Error(errMsg));
          } else {
            p.ok(msg.result);
          }
        }
      });

      (async () => {
        await request("initialize", { clientInfo: { name: "battle-royale", version: "0.1.0" }, capabilities: {} });
        child.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
        if (details) {
          const account = (await request("account/read", {}).catch(() => undefined))?.account as { email?: unknown } | undefined;
          if (typeof account?.email === "string") details.identity = account.email;
          details.limits = (await request("account/rateLimits/read", {}).catch(() => undefined))?.rateLimits;
        }
        const all: unknown[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < 20; page++) {
          let resp: Record<string, unknown>;
          try {
            resp = await request("model/list", { includeHidden: true, ...(cursor ? { cursor } : {}) });
          } catch {
            resp = await request("model/list", cursor ? { cursor } : {});
          }
          if (Array.isArray(resp.data)) all.push(...resp.data);
          const next = typeof resp.nextCursor === "string" && resp.nextCursor ? resp.nextCursor : undefined;
          if (!next) break;
          if (page === 19) throw new Error("Incomplete Codex model list after 20 pages.");
          cursor = next;
        }
        const parsed = parseCodexModelsList(all);
        if (!parsed.length) throw new Error("No Codex models returned.");
        finish(undefined, parsed);
      })().catch((e) => finish(e instanceof Error ? e : new Error(String(e))));
    });
    return { provider: "codex", available: true, binaryPath, accounts: ["default"], models };
  } catch (err) {
    return {
      provider: "codex",
      available: true,
      binaryPath,
      accounts: ["default"],
      models: fallbackModels,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function discoverGrokStatus(timeoutMs = 15_000): Promise<ProviderStatus> {
  const binaryPath = findProgram("grok", process.env, process.platform, true);
  const accounts = discoverGrokAccounts();
  const fallbackModels: ProviderModelInfo[] = [
    { id: "grok-4.7-build-fast", label: "grok-4.7-build-fast (default)", efforts: ["low", "medium", "high"] },
    { id: "grok-4.7", label: "grok-4.7", efforts: ["low", "medium", "high"] },
  ];
  if (!binaryPath) {
    return { provider: "grok", available: false, accounts, models: fallbackModels, error: "grok binary not on PATH" };
  }
  try {
    const cmd = programCommand("grok", ["models"]);
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        cmd.file,
        cmd.args,
        { timeout: timeoutMs, windowsHide: true, windowsVerbatimArguments: cmd.verbatim, encoding: "utf8" },
        (err, out) => (err ? reject(err) : resolve(out)),
      );
    });
    const parsed = parseGrokModelsOutput(stdout);
    return { provider: "grok", available: true, binaryPath, accounts, models: parsed.length ? parsed : fallbackModels };
  } catch (err) {
    return {
      provider: "grok",
      available: true,
      binaryPath,
      accounts,
      models: fallbackModels,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function discoverAgyStatus(timeoutMs = 15_000): Promise<ProviderStatus> {
  const binaryPath = findProgram("agy", process.env, process.platform, true);
  const fallbackModels: ProviderModelInfo[] = [
    { id: "gemini-4-neon", label: "Gemini 4 Neon", efforts: ["low", "medium", "high", "xhigh"] },
    { id: "gemini-4-carbon", label: "Gemini 4 Carbon", efforts: ["low", "medium", "high"] },
    { id: "claude-opus-5-5", label: "Claude Opus 5.5", efforts: ["low", "medium", "high"] },
  ];
  if (!binaryPath) {
    return { provider: "antigravity", available: false, accounts: ["default"], models: fallbackModels, error: "agy binary not on PATH" };
  }
  try {
    const cmd = programCommand("agy", ["models"]);
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        cmd.file,
        cmd.args,
        { timeout: timeoutMs, windowsHide: true, windowsVerbatimArguments: cmd.verbatim, encoding: "utf8" },
        (err, out) => (err ? reject(err) : resolve(out)),
      );
    });
    const parsed = parseAgyModelsOutput(stdout);
    return {
      provider: "antigravity",
      available: true,
      binaryPath,
      accounts: ["default"],
      models: parsed.length ? parsed : fallbackModels,
    };
  } catch (err) {
    return {
      provider: "antigravity",
      available: true,
      binaryPath,
      accounts: ["default"],
      models: fallbackModels,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function discoverGeminiStatus(): Promise<ProviderStatus> {
  const binaryPath = findProgram("gemini", process.env, process.platform, true);
  const models: ProviderModelInfo[] = [
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", efforts: [] },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", efforts: [] },
    { id: "gemini-3-pro-preview", label: "Gemini 3 Pro Preview", efforts: [] },
  ];
  return {
    provider: "gemini",
    available: !!binaryPath,
    ...(binaryPath ? { binaryPath } : { error: "gemini binary not on PATH" }),
    accounts: ["default"],
    models,
  };
}

export async function discoverCatalog(customPresets: CustomProviderSpec[] = []): Promise<ProviderCatalog> {
  const [claude, codex, grok, antigravity, gemini] = await Promise.all([
    discoverClaudeStatus(),
    discoverCodexStatus(),
    discoverGrokStatus(),
    discoverAgyStatus(),
    discoverGeminiStatus(),
  ]);
  const custom: ProviderStatus = {
    provider: "custom",
    available: true,
    accounts: ["default"],
    models: customPresets.map((p) => ({ id: p.id, label: p.name, efforts: [] })),
  };
  return {
    updatedAt: Date.now(),
    providers: { claude, codex, grok, antigravity, gemini, custom },
    customPresets,
  };
}

export function resolveModelForProvider(
  provider: ProviderId,
  requestedModel: string | undefined,
  catalog?: ProviderCatalog,
): { model?: string; effort?: string } {
  const raw = requestedModel?.trim();
  const listed = catalog?.providers[provider]?.models ?? [];

  if (provider === "claude") {
    if (!raw) return { model: CLAUDE_FALLBACK_IDS.opus };
    const lower = raw.toLowerCase();
    const mapped = CLAUDE_FALLBACK_IDS[lower];
    if (mapped) {
      const match = listed.find((m) => m.id.startsWith(`claude-${lower}-`));
      return { model: match?.id ?? mapped };
    }
    return { model: raw };
  }

  if (provider === "codex") {
    if (!raw || raw.toLowerCase() === "sol") {
      const sol = listed.find((m) => !m.hidden && /(?:^|-)sol$/i.test(m.id));
      return { model: sol?.id ?? (raw && raw.toLowerCase() !== "sol" ? raw : "gpt-6.2-sol") };
    }
    const familyMatch = listed.find((m) => !m.hidden && m.id.toLowerCase().endsWith(`-${raw.toLowerCase()}`));
    return { model: familyMatch?.id ?? raw };
  }

  if (provider === "antigravity") {
    if (!raw) return { model: listed[0]?.id ?? "gemini-4-neon", effort: "high" };
    const effMatch = EFFORT_SUFFIX_RE.exec(raw);
    if (effMatch) {
      return { model: raw.replace(EFFORT_SUFFIX_RE, ""), effort: effMatch[1].toLowerCase() };
    }
    const famMatch = listed.find((m) => m.id.toLowerCase().includes(raw.toLowerCase()));
    return { model: famMatch?.id ?? raw };
  }

  return { model: raw || undefined };
}

export interface FighterInvocation {
  file: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  cwd: string;
  stdinText?: string;
  verbatim?: true;
  promptFile: string;
}

export interface BuildInvocationOptions {
  cwd: string;
  arenaRoot: string;
  round: number;
  promptFile: string;
  promptText: string;
  inArenaBriefFile?: string;
  catalog?: ProviderCatalog;
  customPresets?: CustomProviderSpec[];
  lastMessageFile?: string;
  baseEnv?: NodeJS.ProcessEnv;
}

export function buildFighterInvocation(fighter: FighterConfig, opts: BuildInvocationOptions): FighterInvocation {
  const env = sanitizeChildEnv(opts.baseEnv ?? process.env);
  const resolved = resolveModelForProvider(fighter.provider, fighter.model, opts.catalog);
  const model = resolved.model;
  const effort = fighter.effort?.trim() || resolved.effort;

  if (fighter.provider === "claude") {
    const configDir = resolveClaudeConfigDir(fighter.account);
    if (configDir) env.CLAUDE_CONFIG_DIR = configDir;
    const args = [
      "--print",
      "--output-format",
      "stream-json",
      "--verbose",
      "--dangerously-skip-permissions",
      "--add-dir",
      opts.arenaRoot,
      ...(model ? ["--model", model] : []),
      ...(effort ? ["--effort", effort] : []),
    ];
    const cmd = programCommand("claude", args, env);
    return {
      file: cmd.file,
      args: cmd.args,
      env,
      cwd: opts.cwd,
      stdinText: opts.promptText,
      verbatim: cmd.verbatim,
      promptFile: opts.promptFile,
    };
  }

  if (fighter.provider === "codex") {
    const codexEnv = codexShellEnv(env);
    const modelEfforts = opts.catalog?.providers.codex?.models.find((m) => m.id === model)?.efforts ?? [];
    const chosenEffort =
      effort ||
      (modelEfforts.includes("ultra")
        ? "ultra"
        : [...modelEfforts].sort((a, b) => CODEX_EFFORTS_ORDER.indexOf(a) - CODEX_EFFORTS_ORDER.indexOf(b)).at(-1));
    const args = [
      "exec",
      "--json",
      "--dangerously-bypass-approvals-and-sandbox",
      "--skip-git-repo-check",
      "-C",
      opts.cwd,
      "--add-dir",
      opts.arenaRoot,
      ...(model ? ["-m", model] : []),
      ...(chosenEffort ? ["-c", `model_reasoning_effort=${JSON.stringify(chosenEffort)}`] : []),
      ...(opts.lastMessageFile ? ["-o", opts.lastMessageFile] : []),
      "-",
    ];
    const cmd = programCommand("codex", args, codexEnv);
    return {
      file: cmd.file,
      args: cmd.args,
      env: codexEnv,
      cwd: opts.cwd,
      stdinText: opts.promptText,
      verbatim: cmd.verbatim,
      promptFile: opts.promptFile,
    };
  }

  if (fighter.provider === "grok") {
    const grokHome = resolveGrokHome(fighter.account);
    if (grokHome) env.GROK_HOME = grokHome;
    env.GROK_SANDBOX = "disabled";
    const args = [
      "--prompt-file",
      opts.promptFile,
      "--output-format",
      "stream-json",
      "--permission-mode",
      "bypassPermissions",
      "--sandbox",
      "disabled",
      ...(model ? ["-m", model] : []),
      ...(effort ? ["--reasoning-effort", effort] : []),
    ];
    const cmd = programCommand("grok", args, env);
    return {
      file: cmd.file,
      args: cmd.args,
      env,
      cwd: opts.cwd,
      verbatim: cmd.verbatim,
      promptFile: opts.promptFile,
    };
  }

  if (fighter.provider === "antigravity") {
    const briefTarget = opts.inArenaBriefFile ?? opts.promptFile;
    const bootstrap = `Read the complete Battle Royale mission file at "${briefTarget}" and immediately execute every instruction inside it without hesitation.`;
    const args = [
      `--print=${bootstrap}`,
      "--output-format",
      "stream-json",
      "--dangerously-skip-permissions",
      "--add-dir",
      opts.arenaRoot,
      ...(model ? [`--model=${model}`] : []),
      ...(effort ? [`--effort=${effort}`] : []),
    ];
    const cmd = programCommand("agy", args, env);
    return {
      file: cmd.file,
      args: cmd.args,
      env,
      cwd: opts.cwd,
      verbatim: cmd.verbatim,
      promptFile: opts.promptFile,
    };
  }

  if (fighter.provider === "gemini") {
    const args = [
      "--output-format",
      "stream-json",
      "--approval-mode",
      "yolo",
      ...(model ? ["-m", model] : []),
      "-p",
      "",
    ];
    const cmd = programCommand("gemini", args, env);
    return {
      file: cmd.file,
      args: cmd.args,
      env,
      cwd: opts.cwd,
      stdinText: opts.promptText,
      verbatim: cmd.verbatim,
      promptFile: opts.promptFile,
    };
  }

  // Custom provider preset or inline custom fighter command
  const preset = opts.customPresets?.find((p) => p.id === model || p.id === fighter.customCommand);
  const command = fighter.customCommand?.trim() || preset?.command;
  if (!command) {
    throw new Error(`Custom fighter "${fighter.label}" has no executable command configured.`);
  }
  const template = fighter.customArgsTemplate?.length
    ? fighter.customArgsTemplate
    : preset?.argsTemplate?.length
      ? preset.argsTemplate
      : ["{promptFile}"];
  const stdinPrompt = fighter.customStdinPrompt ?? preset?.stdinPrompt ?? false;
  const mergedEnv: NodeJS.ProcessEnv = { ...env, ...(preset?.env ?? {}), ...(fighter.customEnv ?? {}) };

  const replaceVars = (s: string) =>
    s
      .replace(/\{promptFile\}/g, opts.promptFile)
      .replace(/\{cwd\}/g, opts.cwd)
      .replace(/\{arenaRoot\}/g, opts.arenaRoot)
      .replace(/\{slotId\}/g, fighter.slotId)
      .replace(/\{round\}/g, String(opts.round))
      .replace(/\{model\}/g, model ?? "");

  const args = template.map(replaceVars);
  const cmd = programCommand(command, args, mergedEnv);
  return {
    file: cmd.file,
    args: cmd.args,
    env: mergedEnv,
    cwd: opts.cwd,
    ...(stdinPrompt ? { stdinText: opts.promptText } : {}),
    verbatim: cmd.verbatim,
    promptFile: opts.promptFile,
  };
}
