import * as vscode from "vscode";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { programCommand, programPath } from "./program";
import type { ArenaModel } from "./types";

type Vendor = "openai" | "anthropic";
interface ApiModel { vendor: Vendor; model: string; name: string; efforts: string[] }

function api(vendor: Vendor, signal: AbortSignal, request?: { model: string; effort: string; prompt: string }) {
  signal.throwIfAborted();
  const key = vendor === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY";
  const cmd = programCommand("with-secrets", [key, "--", programPath("node"), join(__dirname, "apiBridge.js"), vendor]);
  return new Promise<{ models?: ApiModel[]; text?: string }>((resolve, reject) => {
    const child = execFile(cmd.file, cmd.args, {
      cwd: tmpdir(), windowsHide: true, windowsVerbatimArguments: !!cmd.verbatim,
      maxBuffer: 1024 * 1024, timeout: 660_000,
    }, (err, stdout) => {
      signal.removeEventListener("abort", cancel);
      if (signal.aborted) return reject(signal.reason);
      if (err) return reject(new Error(`${vendor} unavailable. Check with-secrets and ${key}.`));
      try {
        const result = JSON.parse(stdout);
        if (result.error) reject(new Error(`${vendor} · ${result.error}`));
        else resolve(result);
      } catch { reject(new Error(`Unreadable response from ${vendor}.`)); }
    });
    function cancel() {
      child.stdin?.end();
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    child.stdin?.on("error", () => { /* execFile reports any relay failure. */ });
    // The prompt and provider model ID are data only, never CLI arguments.
    child.stdin?.write(JSON.stringify(request ?? null) + "\n");
  });
}

/** The guest has no network or credentials. Only text crosses this boundary. */
export class ModelGateway {
  private models = new Map<string, vscode.LanguageModelChat>();

  private direct = new Map<string, ApiModel>();

  async connectProvider(vendor: Vendor): Promise<number> {
    const result = await api(vendor, AbortSignal.timeout(20_000));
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
      const result = await api(direct.vendor, signal, { model: direct.model, effort, prompt });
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
