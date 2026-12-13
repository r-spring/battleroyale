import { createHash } from "node:crypto";
import { mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CLIS, cliCommand, grokPlan, requestReply, runCli } from "./cliBridge";
import { discoverClaudeStatus, discoverCodexStatus, parseAgyModelsOutput, parseGrokModelsOutput } from "./providers";
import type { ArenaAccount, ArenaModel, ArenaProvider, ProviderModelInfo, Quota, ReplyStats } from "./types";

interface Discovery {
  identity?: string;
  quotas?: Quota[];
  billing: string;
  models: ProviderModelInfo[];
}

const statusArgs = {
  claude: ["auth", "status", "--json"],
  codex: ["login", "status"],
  grok: ["models"],
  antigravity: ["login", "--status"],
};

export function quotas(provider: ArenaProvider, raw: unknown): Quota[] {
  const result: Quota[] = [];
  const add = (label: string, percent: number, reset?: number) => {
    if (Number.isFinite(percent) && percent >= 0 && percent <= 100)
      result.push({ label, remaining: Math.round(percent * 10) / 10, reset: Number.isFinite(reset) ? reset : undefined });
  };
  if (provider === "codex") {
    const windows = raw as Record<string, { usedPercent: number; windowDurationMins: number; resetsAt?: number }>;
    for (const w of [windows?.primary, windows?.secondary]) {
      if (typeof w?.usedPercent !== "number") continue;
      const mins = w.windowDurationMins;
      add(mins === 10080 ? "Weekly" : mins ? mins / 60 + "h" : "Plan", 100 - w.usedPercent,
        w.resetsAt ? w.resetsAt * 1000 : undefined);
    }
  } else if (provider === "antigravity") {
    type Group = { name: string; buckets: { remaining_fraction: number; window: string; reset_time: string }[] };
    const data = raw as { command?: { data?: { groups?: Group[] } } };
    for (const group of data?.command?.data?.groups ?? []) {
      for (const b of group.buckets) if (typeof b.remaining_fraction === "number")
        add(group.name + " · " + b.window, b.remaining_fraction * 100, Date.parse(b.reset_time));
    }
  } else if (provider === "grok") {
    const data = raw as { creditUsagePercent?: number; currentPeriod?: { end?: string } };
    if (typeof data?.creditUsagePercent === "number") add("Plan", 100 - data.creditUsagePercent, Date.parse(data.currentPeriod?.end ?? ""));
  }
  return result;
}

async function discover(provider: ArenaProvider, signal: AbortSignal, home?: string): Promise<Discovery | undefined> {
  const check = await runCli(provider, statusArgs[provider], signal, "", undefined, provider !== "claude", home);
  if (check.code !== 0) {
    if (check.code === 1 && (provider === "antigravity" || /not (?:logged|signed) in|login required|please (?:sign|log) in/i.test(check.output))) return;
    if (provider === "claude" && check.code === 1 && JSON.parse(check.output).loggedIn === false) return;
    throw new Error("Status unavailable");
  }
  const account: { identity?: string; limits?: unknown } = {};
  if (provider === "grok" || provider === "antigravity") {
    account.identity = check.output.match(/[\w.+-]+@[\w.-]+\.[a-z]+/i)?.[0];
    const readQuota = async () => {
      try {
        const timeout = AbortSignal.any([signal, AbortSignal.timeout(8000)]);
        if (provider === "grok") return quotas(provider, await grokPlan(timeout, home));
        const usage = await runCli(provider, ["usage", "--json"], timeout, "", undefined, false, home);
        return usage.code === 0 ? quotas(provider, JSON.parse(usage.output)) : [];
      } catch { return []; } // Optional metadata must never block a working login.
    };
    if (provider === "antigravity") {
      const [list, limits] = await Promise.all([runCli(provider, ["models"], signal), readQuota()]);
      if (list.code !== 0) throw new Error("Model list unavailable");
      return { billing: "Signed in", identity: account.identity, quotas: limits, models: parseAgyModelsOutput(list.output) };
    }
    if (/not (?:logged in|signed in|authenticated)|logged out|login required/i.test(check.output)) return;
    if (!/logged in|signed in|authenticated|api key/i.test(check.output)) throw new Error("Unknown Grok login status");
    return { billing: /api key/i.test(check.output) ? "API key" : "Signed in", identity: account.identity,
      quotas: await readQuota(), models: parseGrokModelsOutput(check.output) };
  }
  let billing = "Signed in";
  if (provider === "claude") {
    const auth = JSON.parse(check.output);
    if (auth.loggedIn === false) return;
    if (auth.loggedIn !== true) throw new Error("Unknown Claude login status");
    if (typeof auth.email === "string") account.identity = auth.email;
    if (auth.authMethod === "claude.ai") billing = "Claude.ai";
    else if (/api.?key|console/i.test(auth.authMethod)) billing = "API";
  } else {
    if (/not logged in/i.test(check.output)) return;
    if (!/logged in/i.test(check.output)) throw new Error("Unknown Codex login status");
    if (/api key/i.test(check.output)) billing = "API key";
    else if (/chatgpt/i.test(check.output)) billing = "ChatGPT";
  }
  const env = cliCommand(provider, [], home)!.env;
  const list = provider === "claude" ? await discoverClaudeStatus(15000, env) : await discoverCodexStatus(15000, env, account);
  // The older tournament catalog supplies examples on failure. Never offer those for a paid match.
  if (!list.available || list.error) throw new Error("Model list unavailable");
  return { billing, identity: account.identity, quotas: quotas(provider, account.limits), models: list.models };
}

const providers = Object.keys(CLIS) as ArenaProvider[];
const busy = (a: ArenaAccount) => a.state === "checking" || a.state === "signingIn";

export class ModelGateway {
  private readonly entries = new Map<string, Discovery>();
  private readonly homes = new Map<string, string>();
  private readonly lifetime = new AbortController();
  readonly accounts: ArenaAccount[] = [];
  private readonly profiles: ArenaAccount[] = providers.map(provider => ({
    id: provider, provider, name: CLIS[provider].name, state: "unchecked", detail: "Not checked",
  }));

  constructor(selected: readonly string[] = []) {
    for (const p of providers) {
      if (p === "antigravity") continue;
      try {
        for (const entry of readdirSync(this.root(p), { withFileTypes: true })) {
          if (entry.isDirectory() && !entry.name.startsWith(".")) this.register(p, entry.name);
        }
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") this.profiles.find(a => a.provider === p)!.detail = "Cannot read additional profiles";
      }
    }
    for (const id of selected) this.add(id);
  }

  available() {
    return this.profiles.filter(p => !this.accounts.some(a => a.id === p.id));
  }

  add(id: string) {
    const profile = this.available().find(p => p.id === id);
    if (profile) this.accounts.push({ ...profile });
  }

  remove(id: string) {
    const index = this.accounts.findIndex(a => a.id === id && !busy(a));
    if (index < 0) return;
    this.accounts.splice(index, 1);
    this.entries.delete(id);
  }

  private root(provider: ArenaProvider) { return join(homedir(), "." + provider + "-accounts"); }

  private register(provider: ArenaProvider, label: string) {
    const id = provider + "@" + createHash("sha256").update(label).digest("hex").slice(0, 16);
    this.homes.set(id, join(this.root(provider), label));
    this.profiles.push({ id, provider, name: CLIS[provider].name + " · " + label, state: "unchecked", detail: "Not checked" });
    return id;
  }

  addProfile(provider: ArenaProvider, label: string) {
    if (provider === "antigravity" || !/^[a-zA-Z0-9][\w -]{0,31}$/.test(label)) throw new Error("Invalid CLI profile.");
    mkdirSync(this.root(provider), { recursive: true, mode: 0o700 });
    try { mkdirSync(join(this.root(provider), label), { mode: 0o700 }); }
    catch { throw new Error("Choose a new profile name. That folder already exists or is unavailable."); }
    const id = this.register(provider, label);
    this.add(id);
    return id;
  }

  get connecting(): boolean { return this.accounts.some(busy); }

  async refresh(id: string, changed: () => void, login?: (home?: string) => Promise<void>, logout = false) {
    const account = this.accounts.find(a => a.id === id);
    if (!account || busy(account) || this.lifetime.signal.aborted) return;
    const { provider } = account;
    const home = this.homes.get(id);
    const update = (state: ArenaAccount["state"], detail: string) => {
      account.state = state;
      account.detail = detail;
      changed();
    };
    this.entries.delete(id);
    account.identity = undefined;
    account.quotas = undefined;
    if (!cliCommand(provider, [])) {
      update("missing", "Install " + CLIS[provider].bin + " on PATH, then restart VS Code.");
      return;
    }
    try {
      if (logout) {
        update("checking", "Signing out…");
        const args = provider === "claude" ? ["auth", "logout"] : ["logout"];
        const result = await runCli(provider, args, AbortSignal.timeout(30_000), "", undefined, false, home);
        if (result.code !== 0) throw new Error("Sign-out failed");
      } else if (login) {
        update("signingIn", "Finish sign-in in VS Code");
        await login(home);
      }
      update("checking", "Checking account…");
      const data = await discover(provider, AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(30_000)]), home);
      if (!data) {
        update("signedOut", "Sign in to choose models");
        return;
      }
      data.models = data.models.filter(m => !m.hidden && /^[a-z0-9][a-z0-9._:/[\]-]*$/i.test(m.id));
      if (!data.models.length) {
        update("error", "No models listed. Refresh or switch accounts.");
        return;
      }
      this.entries.set(id, data);
      account.identity = data.identity;
      account.quotas = data.quotas;
      const n = data.models.length;
      update("ready", data.billing + " · " + n + (n === 1 ? " model" : " models"));
    } catch {
      update("error", logout ? "Couldn’t confirm sign-out. Refresh to check." : "Couldn’t check access. Refresh or sign in again.");
    }
  }

  catalog(showAccount = false): ArenaModel[] {
    return this.accounts.flatMap(({ id, provider, name }) => (this.entries.get(id)?.models ?? []).map(model => ({
      provider, accountId: id, id: "cli:" + id + ":" + model.id,
      pickerName: name + " · " + model.label,
      name: showAccount ? name + " · " + model.label + " (" + this.entries.get(id)!.billing + ")" : CLIS[provider].name + " · " + model.label,
      efforts: model.efforts,
    })));
  }

  async ask(id: string, prompt: string, signal: AbortSignal, effort = "", stats?: ReplyStats): Promise<string> {
    signal.throwIfAborted();
    const account = this.accounts.find(a => id.startsWith("cli:" + a.id + ":"));
    const model = account && this.entries.get(account.id)?.models.find(m => "cli:" + account.id + ":" + m.id === id);
    if (!account || !model) throw new Error("Model unavailable. Refresh CLI accounts.");
    if (effort && !model.efforts.includes(effort)) throw new Error("Unsupported effort for this model.");
    return requestReply(account.provider, model.id, effort, prompt,
      AbortSignal.any([signal, this.lifetime.signal, AbortSignal.timeout(660_000)]), this.homes.get(account.id), stats);
  }

  dispose(): void {
    this.lifetime.abort();
  }
}
