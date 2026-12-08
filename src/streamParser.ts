// Provider JSONL / text stream normalizer.
// Converts live stdout lines from claude, codex, grok, antigravity, gemini, and custom agents
// into uniform NormalizedStreamEvent objects for the Referee and Stance Radar.
import type { NormalizedStreamEvent, ProviderId } from "./types";

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function countLines(text: unknown): number {
  if (typeof text !== "string" || !text) return 0;
  return text.split(/\r?\n/).length;
}

function extractInputFields(input: unknown): {
  command?: string;
  filePath?: string;
  size?: { add: number; del: number };
  summary?: string;
  codePayload?: string;
} {
  if (!input || typeof input !== "object") {
    return { summary: typeof input === "string" ? input.slice(0, 120) : undefined };
  }
  const obj = input as Record<string, unknown>;
  const command =
    str(obj.command) ??
    str(obj.CommandLine) ??
    str(obj.cmd) ??
    str(obj.script);
  const filePath =
    str(obj.file_path) ??
    str(obj.path) ??
    str(obj.TargetFile) ??
    str(obj.AbsolutePath) ??
    str(obj.SearchPath) ??
    str(obj.DirectoryPath) ??
    str(obj.notebook_path) ??
    str(obj.file);
  const newText = str(obj.new_string) ?? str(obj.content) ?? str(obj.Replacement) ?? str(obj.CodeContent);
  const oldText = str(obj.old_string) ?? str(obj.Target);
  const size =
    newText !== undefined || oldText !== undefined
      ? { add: countLines(newText), del: countLines(oldText) }
      : undefined;
  const codePayload = newText ?? str(obj.content);
  const summary =
    command?.split(/\r?\n/)[0]?.slice(0, 100) ??
    filePath ??
    str(obj.pattern) ??
    str(obj.Query) ??
    JSON.stringify(obj).slice(0, 100);

  return { command, filePath, size, summary, codePayload };
}

function parseGenericJsonEvent(obj: Record<string, unknown>, now: number): NormalizedStreamEvent[] {
  const events: NormalizedStreamEvent[] = [];
  const t = now;

  // 1. Claude / Antigravity / Grok assistant message with content array
  if (obj.type === "assistant" && obj.message && typeof obj.message === "object") {
    const msg = obj.message as Record<string, unknown>;
    const content = Array.isArray(msg.content) ? msg.content : [];
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      const b = block as Record<string, unknown>;
      if (b.type === "tool_use") {
        const fields = extractInputFields(b.input);
        events.push({
          t,
          type: "tool_use",
          toolName: str(b.name) ?? "tool",
          callId: str(b.id),
          command: fields.command,
          filePath: fields.filePath,
          inputSummary: fields.summary,
          text: fields.codePayload,
          size: fields.size,
          raw: b,
        });
      } else if (b.type === "text" && str(b.text)) {
        events.push({ t, type: "assistant_text", text: str(b.text), raw: b });
      }
    }
    if (events.length) return events;
  }

  // 2. Claude / Antigravity user tool_result
  if (obj.type === "user" && obj.message && typeof obj.message === "object") {
    const msg = obj.message as Record<string, unknown>;
    const content = Array.isArray(msg.content) ? msg.content : [];
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      const b = block as Record<string, unknown>;
      if (b.type === "tool_result") {
        const resultText = typeof b.content === "string" ? b.content : JSON.stringify(b.content ?? "");
        events.push({
          t,
          type: "tool_result",
          callId: str(b.tool_use_id),
          failed: b.is_error === true,
          text: resultText.slice(0, 500),
          raw: b,
        });
      }
    }
    if (events.length) return events;
  }

  // 3. Claude content_block_start
  if (obj.type === "content_block_start" && obj.content_block && typeof obj.content_block === "object") {
    const b = obj.content_block as Record<string, unknown>;
    if (b.type === "tool_use") {
      const fields = extractInputFields(b.input);
      events.push({
        t,
        type: "tool_use",
        toolName: str(b.name) ?? "tool",
        callId: str(b.id),
        command: fields.command,
        filePath: fields.filePath,
        inputSummary: fields.summary,
        text: fields.codePayload,
        size: fields.size,
        raw: b,
      });
      return events;
    }
  }

  // 4. Codex exec --json events: item.started / item.completed
  if ((obj.type === "item.started" || obj.type === "item.completed") && obj.item && typeof obj.item === "object") {
    const item = obj.item as Record<string, unknown>;
    const itemType = str(item.type);
    if (itemType === "command_execution") {
      const cmd = str(item.command) ?? "";
      if (obj.type === "item.started") {
        events.push({
          t,
          type: "tool_use",
          toolName: "Bash",
          toolKind: "execute",
          callId: str(item.id),
          command: cmd,
          inputSummary: cmd.split(/\r?\n/)[0]?.slice(0, 100),
          raw: item,
        });
      } else {
        const exitCode = typeof item.exit_code === "number" ? item.exit_code : 0;
        events.push({
          t,
          type: "tool_result",
          toolName: "Bash",
          callId: str(item.id),
          command: cmd,
          failed: exitCode !== 0 || item.status === "failed",
          text: str(item.aggregated_output)?.slice(0, 500),
          raw: item,
        });
      }
      return events;
    }
    if (itemType === "file_change") {
      const changes = Array.isArray(item.changes) ? item.changes : [];
      for (const ch of changes) {
        if (!ch || typeof ch !== "object") continue;
        const c = ch as Record<string, unknown>;
        events.push({
          t,
          type: "tool_use",
          toolName: c.kind === "delete" ? "Delete" : "Edit",
          toolKind: "edit",
          callId: str(item.id),
          filePath: str(c.path),
          inputSummary: `${String(c.kind ?? "edit")} ${String(c.path ?? "")}`,
          raw: c,
        });
      }
      if (events.length) return events;
    }
    if (itemType === "mcp_tool_call") {
      const fields = extractInputFields(item.arguments);
      events.push({
        t,
        type: obj.type === "item.completed" ? "tool_result" : "tool_use",
        toolName: str(item.tool) ?? "mcp_tool",
        callId: str(item.id),
        command: fields.command,
        filePath: fields.filePath,
        inputSummary: fields.summary,
        failed: item.status === "failed" || !!item.error,
        raw: item,
      });
      return events;
    }
    if (itemType === "agent_message" && str(item.text)) {
      events.push({ t, type: "assistant_text", text: str(item.text), raw: item });
      return events;
    }
  }

  // 5. Gemini CLI / Antigravity / Grok direct tool_use & tool_result
  if (obj.type === "tool_use" || obj.event === "tool_use" || obj.type === "tool_call" || obj.event === "tool_call") {
    const toolName = str(obj.tool_name) ?? str(obj.name) ?? str(obj.tool) ?? "tool";
    const fields = extractInputFields(obj.parameters ?? obj.input ?? obj.arguments ?? obj);
    events.push({
      t,
      type: "tool_use",
      toolName,
      toolKind: str(obj.kind),
      callId: str(obj.tool_id) ?? str(obj.id),
      command: fields.command,
      filePath: fields.filePath,
      inputSummary: fields.summary,
      text: fields.codePayload,
      size: fields.size,
      raw: obj,
    });
    return events;
  }

  if (obj.type === "tool_result" || obj.event === "tool_result") {
    const failed = obj.status === "error" || obj.is_error === true || obj.failed === true;
    events.push({
      t,
      type: "tool_result",
      toolName: str(obj.tool_name) ?? str(obj.name),
      callId: str(obj.tool_id) ?? str(obj.id),
      failed,
      text: (str(obj.output) ?? str(obj.result) ?? str(obj.error) ?? "").slice(0, 500),
      raw: obj,
    });
    return events;
  }

  // 6. Gemini / Grok / Antigravity message or result envelopes
  if ((obj.type === "message" || obj.event === "message" || obj.event === "assistant") && obj.role !== "user") {
    const content = str(obj.content) ?? str(obj.text);
    if (content) {
      events.push({ t, type: "assistant_text", text: content, raw: obj });
      return events;
    }
  }

  if (obj.type === "result" || obj.event === "result") {
    const text = str(obj.result) ?? str(obj.response) ?? str(obj.text);
    if (obj.is_error === true) {
      events.push({ t, type: "error", text: text ?? "Provider returned error result", failed: true, raw: obj });
    } else if (text) {
      events.push({ t, type: "assistant_text", text, raw: obj });
    } else {
      events.push({ t, type: "system", text: "turn completed", raw: obj });
    }
    return events;
  }

  if (obj.type === "error" || obj.type === "turn.failed" || obj.event === "error") {
    const errObj = obj.error && typeof obj.error === "object" ? (obj.error as Record<string, unknown>) : undefined;
    const msg = str(obj.message) ?? str(errObj?.message) ?? str(obj.error) ?? "Unknown provider error";
    events.push({ t, type: "error", text: msg, failed: true, raw: obj });
    return events;
  }

  // 7. Generic fallback for custom JSON lines carrying tool/command/file fields
  if (str(obj.command) || str(obj.filePath) || str(obj.file_path) || str(obj.toolName) || str(obj.tool_name)) {
    const fields = extractInputFields(obj.input ?? obj);
    events.push({
      t,
      type: "tool_use",
      toolName: str(obj.toolName) ?? str(obj.tool_name) ?? str(obj.name) ?? "custom_tool",
      command: fields.command,
      filePath: fields.filePath,
      inputSummary: fields.summary,
      text: fields.codePayload,
      size: fields.size,
      raw: obj,
    });
    return events;
  }

  return events;
}

export function parseStreamLine(_provider: ProviderId, rawLine: string, now = Date.now()): NormalizedStreamEvent[] {
  const trimmed = rawLine.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const events = parseGenericJsonEvent(parsed as Record<string, unknown>, now);
        if (events.length) return events;
        return [{ t: now, type: "system", text: trimmed.slice(0, 160), raw: parsed }];
      }
    } catch {
      /* fall through to plain text */
    }
  }

  return [{ t: now, type: "assistant_text", text: trimmed }];
}
