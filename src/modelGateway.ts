import { CLIS, cliCommand, requestReply, runCli } from "./cliBridge";
import { discoverClaudeStatus, discoverCodexStatus, parseAgyModelsOutput, parseGrokModelsOutput } from "./providers";
import type { ArenaAccount, ArenaModel, ArenaProvider, ProviderModelInfo } from "./types";

interface Discovery {
  billing: string;
  models: ProviderModelInfo[];
}

const statusArgs = {
  claude: ["auth", "status", "--json"],
  codex: ["login", "status"],
  grok: ["models"],
  antigravity: ["login", "--status"],
};

async function discover(provider: ArenaProvider, signal: AbortSignal): Promise<Discovery | undefined> {
  const check = await runCli(provider, statusArgs[provider], signal, "", undefined, provider !== "claude");
  if (check.code !== 0) {
    if (check.code === 1 && (provider === "antigravity" || /not (?:logged|signed) in|login required|please (?:sign|log) in/i.test(check.output))) return;
    if (provider === "claude" && check.code === 1 && JSON.parse(check.output).loggedIn === false) return;
    throw new Error("Status unavailable");
  }
  if (provider === "grok") {
    if (/not (?:logged in|signed in|authenticated)|logged out|login required/i.test(check.output)) return;
    if (!/logged in|signed in|authenticated|api key/i.test(check.output)) throw new Error("Unknown Grok login status");
    return { billing: /api key/i.test(check.output) ? "API key" : "Signed in", models: parseGrokModelsOutput(check.output) };
  }
  if (provider === "antigravity") {
    const list = await runCli(provider, ["models"], signal);
    if (list.code !== 0) throw new Error("Model list unavailable");
    return { billing: "Signed in", models: parseAgyModelsOutput(list.output) };
  }
  let billing = "Signed in";
  if (provider === "claude") {
    const auth = JSON.parse(check.output);
    if (auth.loggedIn === false) return;
    if (auth.loggedIn !== true) throw new Error("Unknown Claude login status");
    if (auth.authMethod === "claude.ai") billing = "Claude.ai";
    else if (/api.?key|console/i.test(auth.authMethod)) billing = "API";
  } else {
    if (/not logged in/i.test(check.output)) return;
    if (!/logged in/i.test(check.output)) throw new Error("Unknown Codex login status");
    if (/api key/i.test(check.output)) billing = "API key";
    else if (/chatgpt/i.test(check.output)) billing = "ChatGPT";
  }
  const list = provider === "claude" ? await discoverClaudeStatus() : await discoverCodexStatus();
  // The older tournament catalog supplies examples on failure. Never offer those for a paid match.
  if (!list.available || list.error) throw new Error("Model list unavailable");
  return { billing, models: list.models };
}

const providers = Object.keys(CLIS) as ArenaProvider[];
const busy = (a: ArenaAccount) => a.state === "checking" || a.state === "signingIn";

export class ModelGateway {
  private readonly entries = new Map<ArenaProvider, Discovery>();
  private readonly lifetime = new AbortController();
  readonly accounts: ArenaAccount[] = providers.map(provider => ({
    provider, name: CLIS[provider].name, state: "unchecked", detail: "Not checked",
  }));

  get connecting(): boolean { return this.accounts.some(busy); }

  async refresh(provider: ArenaProvider, changed: () => void, login?: () => Promise<void>) {
    const account = this.accounts.find(a => a.provider === provider)!;
    if (busy(account) || this.lifetime.signal.aborted) return;
    const update = (state: ArenaAccount["state"], detail: string) => {
      account.state = state;
      account.detail = detail;
      changed();
    };
    this.entries.delete(provider);
    if (!cliCommand(provider, [])) {
      update("missing", "Install " + CLIS[provider].bin + " on PATH, then restart VS Code.");
      return;
    }
    try {
      if (login) {
        update("signingIn", "Finish sign-in in VS Code");
        await login();
      }
      update("checking", "Checking account…");
      const data = await discover(provider, AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(30_000)]));
      if (!data) {
        update("signedOut", "Sign in to choose models");
        return;
      }
      data.models = data.models.filter(m => !m.hidden && /^[a-z0-9][a-z0-9._:/[\]-]*$/i.test(m.id));
      if (!data.models.length) {
        update("error", "No models listed. Refresh or switch accounts.");
        return;
      }
      this.entries.set(provider, data);
      const n = data.models.length;
      update("ready", data.billing + " · " + n + (n === 1 ? " model" : " models"));
    } catch {
      update("error", "Couldn’t check access. Refresh or sign in again.");
    }
  }

  catalog(showAccount = false): ArenaModel[] {
    return providers.flatMap(provider => (this.entries.get(provider)?.models ?? []).map(model => ({
      provider, id: "cli:" + provider + ":" + model.id,
      name: CLIS[provider].name + " · " + model.label + (showAccount ? " (" + this.entries.get(provider)!.billing + ")" : ""),
      efforts: model.efforts,
    })));
  }

  async ask(id: string, prompt: string, signal: AbortSignal, effort = ""): Promise<string> {
    signal.throwIfAborted();
    const provider = providers.find(p => id.startsWith("cli:" + p + ":"));
    const model = provider && this.entries.get(provider)?.models.find(m => "cli:" + provider + ":" + m.id === id);
    if (!provider || !model) throw new Error("Model unavailable. Refresh CLI accounts.");
    if (effort && !model.efforts.includes(effort)) throw new Error("Unsupported effort for this model.");
    return requestReply(provider, model.id, effort, prompt,
      AbortSignal.any([signal, this.lifetime.signal, AbortSignal.timeout(660_000)]));
  }

  dispose(): void {
    this.lifetime.abort();
  }
}
