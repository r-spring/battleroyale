import * as vscode from "vscode";
import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { programCommand, programPath } from "./program";
import type { ArenaModel } from "./types";

type Vendor = "openai" | "anthropic";
interface ApiModel { vendor: Vendor; model: string; name: string; efforts: string[] }
type ApiResult = { models?: ApiModel[]; text?: string; error?: string };

interface PendingCall {
  resolve: (value: ApiResult) => void;
  reject: (err: Error) => void;
  cleanup: () => void;
}

/**
 * Keeps one credential-scoped `apiBridge.js` process per vendor alive while active,
 * avoiding per-request process spawn, Credential Manager, and TLS handshake overhead.
 */
class VendorRelay {
  private child: ChildProcess | undefined;
  private nextId = 1;
  private readonly pending = new Map<number, PendingCall>();
  private idleTimer: NodeJS.Timeout | undefined;
  private readonly key: string;

  constructor(private readonly vendor: Vendor) {
    this.key = vendor === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY";
  }

  private scheduleIdleReap(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.pending.size > 0 || !this.child) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = undefined;
      if (this.pending.size === 0) this.close();
    }, 60_000);
    this.idleTimer.unref?.();
  }

  private ensureProcess(): ChildProcess {
    if (this.child && this.child.exitCode === null && !this.child.killed) {
      return this.child;
    }
    const cmd = programCommand("with-secrets", [
      this.key, "--", programPath("node"), join(__dirname, "apiBridge.js"), this.vendor, "--persistent",
    ]);
    const proc = spawn(cmd.file, cmd.args, {
      cwd: tmpdir(), windowsHide: true, windowsVerbatimArguments: !!cmd.verbatim, stdio: ["pipe", "pipe", "ignore"],
    });
    this.child = proc;

    const failAll = (reason: string) => {
      if (this.child === proc) this.child = undefined;
      if (this.idleTimer) {
        clearTimeout(this.idleTimer);
        this.idleTimer = undefined;
      }
      for (const [, entry] of this.pending) {
        entry.cleanup();
        entry.reject(new Error(reason));
      }
      this.pending.clear();
    };

    const rl = createInterface({ input: proc.stdout });
    rl.on("line", (line) => {
      if (!line) return;
      let parsed: ApiResult & { id?: number };
      try {
        parsed = JSON.parse(line);
      } catch {
        return;
      }
      if (typeof parsed.id !== "number") return;
      const entry = this.pending.get(parsed.id);
      if (!entry) return;
      this.pending.delete(parsed.id);
      entry.cleanup();
      if (parsed.error) entry.reject(new Error(`${this.vendor} · ${parsed.error}`));
      else entry.resolve(parsed);
      this.scheduleIdleReap();
    });

    proc.stdin.on("error", () => { /* close/error handler reports failure */ });
    proc.on("error", () => {
      rl.close();
      failAll(`${this.vendor} unavailable. Check with-secrets and ${this.key}.`);
    });
    proc.on("close", () => {
      rl.close();
      failAll(`${this.vendor} unavailable. Check with-secrets and ${this.key}.`);
    });

    return proc;
  }

  call(signal: AbortSignal, request?: { model: string; effort: string; prompt: string }): Promise<ApiResult> {
    signal.throwIfAborted();
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
    const proc = this.ensureProcess();
    const id = this.nextId++;

    return new Promise<ApiResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (!this.pending.delete(id)) return;
        cleanup();
        try {
          proc.stdin?.write(JSON.stringify({ id, cancel: true }) + "\n");
        } catch { /* ignore */ }
        reject(new Error(`${this.vendor} request timed out.`));
        this.scheduleIdleReap();
      }, 660_000);
      timeout.unref?.();

      const onAbort = () => {
        if (!this.pending.delete(id)) return;
        cleanup();
        try {
          proc.stdin?.write(JSON.stringify({ id, cancel: true }) + "\n");
        } catch { /* ignore */ }
        reject(signal.reason instanceof Error ? signal.reason : new Error(String(signal.reason ?? "Aborted")));
        this.scheduleIdleReap();
      };

      const cleanup = () => {
        clearTimeout(timeout);
        signal.removeEventListener("abort", onAbort);
      };

      this.pending.set(id, { resolve, reject, cleanup });
      signal.addEventListener("abort", onAbort, { once: true });

      // The prompt and provider model ID are data only, never CLI arguments.
      try {
        proc.stdin?.write(JSON.stringify({ id, request: request ?? null }) + "\n");
      } catch {
        if (this.pending.delete(id)) {
          cleanup();
          reject(new Error(`${this.vendor} unavailable. Check with-secrets and ${this.key}.`));
        }
      }
    });
  }

  close(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
    const proc = this.child;
    this.child = undefined;
    if (proc) {
      try {
        proc.stdin?.end();
      } catch { /* ignore */ }
      setTimeout(() => {
        if (proc.exitCode === null) proc.kill();
      }, 1500).unref();
    }
  }
}

/** The guest has no network or credentials. Only text crosses this boundary. */
export class ModelGateway {
  private models = new Map<string, vscode.LanguageModelChat>();

  private direct = new Map<string, ApiModel>();

  private readonly relays: Record<Vendor, VendorRelay> = {
    openai: new VendorRelay("openai"),
    anthropic: new VendorRelay("anthropic"),
  };

  dispose(): void {
    this.relays.openai.close();
    this.relays.anthropic.close();
  }

  async connectProvider(vendor: Vendor): Promise<number> {
    const result = await this.relays[vendor].call(AbortSignal.timeout(20_000));
    if (!Array.isArray(result.models)) throw new Error("Invalid model catalog.");
    for (const [id, entry] of this.direct) if (entry.vendor === vendor) this.direct.delete(id);
    for (const item of result.models) {
      const id = `api:${vendor}:${item.model}`;
      this.direct.set(id, { ...item, vendor });
    }
    return result.models.length;
  }

  async connect(): Promise<void> {
    const available = await vscode.lm.selectChatModels();
    this.models = new Map(available.map(m => [JSON.stringify([m.vendor, m.id]), m]));
  }

  catalog(): ArenaModel[] {
    return [
      ...[...this.models].map(([id, model]) => ({ id, name: `${model.name} · ${model.vendor}` })),
      ...[...this.direct].map(([id, item]) => ({
        id, name: `${item.name} · ${item.vendor === "openai" ? "OpenAI" : "Anthropic"} API`, efforts: item.efforts,
      })),
    ];
  }

  async ask(id: string, prompt: string, signal: AbortSignal, effort = ""): Promise<string> {
    signal.throwIfAborted();
    const direct = this.direct.get(id);
    if (direct) {
      if (effort && !direct.efforts.includes(effort)) throw new Error("Unsupported effort for this model.");
      const result = await this.relays[direct.vendor].call(signal, { model: direct.model, effort, prompt });
      if (typeof result.text !== "string") throw new Error("Empty model response.");
      return result.text;
    }
    if (effort) throw new Error("This VS Code model manages its own effort.");
    const model = this.models.get(id);
    if (!model) throw new Error("Model unavailable. Refresh the VS Code model list.");
    const cancel = new vscode.CancellationTokenSource();
    let interrupt: () => void;
    const stopped = new Promise<never>((_, reject) => {
      interrupt = () => {
        cancel.cancel();
        reject(signal.reason);
      };
      signal.addEventListener("abort", interrupt, { once: true });
    });
    const read = async () => {
      const message = vscode.LanguageModelChatMessage.User(prompt);
      if (await model.countTokens(message, cancel.token) > model.maxInputTokens) {
        throw new Error(`${model.name} cannot fit this board. Choose a smaller source file or fewer players.`);
      }
      signal.throwIfAborted();
      const response = await model.sendRequest([message], {}, cancel.token);
      let text = "";
      for await (const part of response.text) {
        text += part;
        if (text.length > 32_768) {
          cancel.cancel();
          throw new Error(`${model.name} exceeded the 32,768 character response limit.`);
        }
      }
      return text;
    };
    try {
      return await Promise.race([read(), stopped]);
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      if (error instanceof vscode.LanguageModelError) {
        throw new Error(`${model.name} declined the request (${error.code}). Check model access and quota.`);
      }
      throw error;
    } finally {
      signal.removeEventListener("abort", interrupt!);
      cancel.dispose();
    }
  }
}
