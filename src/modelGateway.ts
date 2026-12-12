import * as vscode from "vscode";
import type { ArenaModel } from "./types";

/** The guest has no network or credentials. Only text crosses this boundary. */
export class ModelGateway {
  private models = new Map<string, vscode.LanguageModelChat>();

  async connect(): Promise<void> {
    const available = await vscode.lm.selectChatModels();
    this.models = new Map(available.map(m => [JSON.stringify([m.vendor, m.id]), m]));
  }

  catalog(): ArenaModel[] {
    return [...this.models].map(([id, model]) => ({ id, name: `${model.name} · ${model.vendor}` }));
  }

  async ask(id: string, prompt: string, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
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
