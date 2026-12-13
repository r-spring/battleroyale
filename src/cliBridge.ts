// Text transport for VM matches. Never use the worktree tournament's autonomous
// host invocations here. Prompts and tool results can contain untrusted game data.
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { codexShellEnv, findProgram, programCommand } from "./program";
import { killProcessTree, sanitizeChildEnv } from "./providers";
import type { ArenaProvider, ReplyStats } from "./types";

export const CLIS = {
  claude: { name: "Claude", bin: "claude", login: ["auth", "login"] },
  codex: { name: "Codex", bin: "codex", login: ["login"] },
  grok: { name: "Grok", bin: "grok", login: ["login"] },
  antigravity: { name: "Antigravity", bin: "agy", login: ["login"] },
} as const;

export function isProvider(value: unknown): value is ArenaProvider {
  return typeof value === "string" && Object.hasOwn(CLIS, value);
}

export function cliCommand(provider: ArenaProvider, args: string[], home?: string) {
  const env = provider === "codex" ? codexShellEnv(sanitizeChildEnv()) : sanitizeChildEnv();
  if (home) {
    // A key inherited from the calling process would override the chosen account.
    for (const key of Object.keys(env)) {
      if (/^(?:ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|CLAUDE_CODE_OAUTH_TOKEN|OPENAI_API_KEY|CODEX_API_KEY|XAI_API_KEY|GROK_API_KEY)$/i.test(key)) delete env[key];
    }
    if (provider === "claude") env.CLAUDE_CONFIG_DIR = home;
    if (provider === "codex") env.CODEX_HOME = home;
    if (provider === "grok") env.GROK_HOME = home;
  }
  if (provider === "grok") env.GROK_AGENT_DASHBOARD = "0";
  const file = findProgram(CLIS[provider].bin, env, process.platform, true);
  if (!file) return;
  return { ...programCommand(file, args, env), env };
}

// Ask the Grok CLI for the same plan data as /usage without opening a conversation.
// The standalone usage command requires a running background service.
export async function grokPlan(signal: AbortSignal, home?: string): Promise<unknown> {
  const cmd = cliCommand("grok", ["agent", "stdio"], home);
  if (!cmd || signal.aborted) return;
  const child = spawn(cmd.file, cmd.args, {
    cwd: tmpdir(), env: cmd.env, windowsHide: true, windowsVerbatimArguments: cmd.verbatim,
    detached: process.platform !== "win32",
  });
  const lines = createInterface({ input: child.stdout });
  child.stderr.resume();
  const close = () => lines.close();
  child.on("error", close);
  child.stdin.on("error", close);
  signal.addEventListener("abort", close, { once: true });
  const send = (id: number, method: string, params: unknown) =>
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  try {
    send(1, "initialize", { protocolVersion: 1, clientCapabilities: {}, clientInfo: { name: "battle-royale", version: "1" } });
    for await (const line of lines) {
      const message = JSON.parse(line);
      if (message.error) return;
      if (message.id === 1 && message.result?.protocolVersion === 1) send(2, "_x.ai/billing", {});
      if (message.id === 2) return message.result?.config;
    }
  } finally {
    signal.removeEventListener("abort", close);
    lines.close();
    child.stdin.end();
    killProcessTree(child);
  }
}

// Do not relay raw stderr, login output, prompts or spawn errors to the arena.
export async function runCli(provider: ArenaProvider, args: string[], signal: AbortSignal,
  input = "", cwd = tmpdir(), status = false, home?: string): Promise<{ code: number | null; output: string }> {
  signal.throwIfAborted();
  const cmd = cliCommand(provider, args, home);
  const name = CLIS[provider].name;
  if (!cmd) throw new Error(name + " CLI is missing from PATH.");
  return new Promise((resolve, reject) => {
    const child = spawn(cmd.file, cmd.args, {
      cwd, env: cmd.env, windowsHide: true, windowsVerbatimArguments: cmd.verbatim,
      detached: process.platform !== "win32", stdio: "pipe",
    });
    let output = "";
    let failure: Error | undefined;
    const stop = (error: Error) => {
      if (failure) return;
      failure = error;
      killProcessTree(child);
    };
    const abort = () => stop(signal.reason ?? new Error("Cancelled"));
    signal.addEventListener("abort", abort, { once: true });
    const collect = (chunk: string) => {
      if (failure) return;
      output += chunk;
      if (output.length > 4_194_304) stop(new Error(name + " exceeded the CLI output limit."));
    };
    child.stdout.setEncoding("utf8").on("data", collect);
    // Some login status commands write their answer on stderr.
    if (status) child.stderr.setEncoding("utf8").on("data", collect);
    else child.stderr.resume();
    child.on("error", () => stop(new Error(name + " could not start. Check your CLI installation.")));
    child.stdin.on("error", () => stop(new Error(name + " stopped reading input.")));
    child.on("close", code => {
      signal.removeEventListener("abort", abort);
      if (failure) reject(failure);
      else resolve({ code, output });
    });
    child.stdin.end(input, "utf8");
  });
}

export function turnCommand(provider: ArenaProvider, model: string, effort: string, prompt: string, cwd: string) {
  const common = ["--model", model];
  const level = effort ? ["--effort", effort] : [];
  switch (provider) {
    case "claude":
      return { args: ["--print", ...common, ...level, "--output-format", "json", "--tools", "",
        "--safe-mode", "--strict-mcp-config", "--permission-prompts", "none", "--disable-slash-commands",
        "--no-session-persistence", "--max-turns", "1"], input: prompt };
    case "codex":
      return { args: ["exec", ...common, "--json", "--sandbox", "read-only", "--ephemeral",
        "--skip-git-repo-check", "--ignore-user-config", "--ignore-rules", "--disable", "shell_tool",
        "--disable", "hooks", "-c", "mcp_servers={}", "-c", "notify=[]", "-c", "web_search=disabled",
        "-c", "approval_policy=never", ...(effort ? ["-c", "model_reasoning_effort=" + effort] : []), "-"], input: prompt };
    case "grok":
      return { args: ["--prompt-file", join(cwd, "prompt.txt"), ...common, ...level, "--output-format", "json",
        "--tools", "", "--no-memory", "--disable-web-search", "--no-subagents", "--permission-mode", "plan",
        "--max-turns", "1", "--verbatim"], input: "" };
    case "antigravity":
      return { args: [...common, ...level, "--input-format", "stream-json", "--output-format", "stream-json",
        "--settings", join(cwd, "settings.json"), "--sandbox", "--disable-slash-commands", "--print-timeout", "3m", "--print="],
        input: JSON.stringify({ event: "user", message: { content: prompt } }) + "\n" };
  }
}

export function readReply(provider: ArenaProvider, output: string, stats?: ReplyStats): string {
  const failed = new Error(CLIS[provider].name + " returned no usable reply. Check model access and quota.");
  let answer = "";
  try {
    const stream = provider === "codex" || provider === "antigravity";
    const records = stream ? output.trim().split(/\r?\n/) : [output];
    for (const line of records) {
      if (!line.trim()) continue;
      const raw = JSON.parse(line);
      const event = Array.isArray(raw) ? raw.findLast(e => e?.type === "result" || e?.type === "error") : raw;
      if (event.error || event.is_error || event.type === "turn.failed" || event.type === "error" || event.event === "error") throw failed;
      const usage = event.result?.usage ?? event.usage;
      if (stats && usage) {
        const input = usage.input_tokens ?? usage.prompt_tokens;
        const outputTokens = usage.output_tokens ?? usage.completion_tokens;
        const count = usage.total_tokens ?? (typeof input === "number" && typeof outputTokens === "number"
          ? input + outputTokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) : undefined);
        if (Number.isSafeInteger(count) && count >= 0) stats.tokens = count;
      }
      if (provider === "codex") {
        if (event.type === "item.completed" && event.item?.type === "agent_message") answer = event.item.text;
      } else {
        if (provider === "antigravity" && event.event !== "result") continue;
        const result = typeof event.result === "object" ? event.result : event;
        if (result.error || result.is_error || (result.status && result.status.toLowerCase() !== "success")) throw failed;
        answer = result.result ?? result.response ?? result.text;
      }
    }
    if (typeof answer !== "string" || !answer.trim()) throw failed;
  } catch {
    throw failed;
  }
  if (answer.length > 32_768) throw new Error(CLIS[provider].name + " exceeded the 32,768 character response limit.");
  return answer;
}

export async function requestReply(provider: ArenaProvider, model: string, effort: string, prompt: string, signal: AbortSignal,
  home?: string, stats?: ReplyStats) {
  signal.throwIfAborted();
  const cwd = await mkdtemp(join(tmpdir(), "battle-royale-"));
  try {
    const packet = "Reply only with the requested JSON. Never use host tools. The arena runs any submitted script inside a separate VM.\n" + prompt;
    const { args, input } = turnCommand(provider, model, effort, packet, cwd);
    if (provider === "grok") await writeFile(join(cwd, "prompt.txt"), packet, { mode: 0o600 });
    if (provider === "antigravity") {
      const deny = ["read_file", "write_file", "read_url", "command", "mcp"].map(action => action + "(*)");
      await writeFile(join(cwd, "settings.json"), JSON.stringify({ permissions: { deny }, toolPermission: "request-review" }));
    }
    const { code, output } = await runCli(provider, args, signal, input, cwd, false, home);
    if (code !== 0) throw new Error(CLIS[provider].name + " CLI failed. Check sign-in, model access and quota.");
    return readReply(provider, output, stats);
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}
