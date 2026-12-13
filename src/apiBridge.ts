// Standalone relay. Launched with exactly one provider key by with-secrets.
// No workspace, model-specified URL, shell, tools, or provider response logs.
import { createInterface } from "node:readline";

type Vendor = "openai" | "anthropic";
type Request = { model: string; effort: string; prompt: string };
type CatalogRow = {
  id: string;
  display_name?: string;
  capabilities?: { effort?: Record<string, { supported?: boolean }> };
};

function efforts(vendor: Vendor, row: CatalogRow): string[] {
  if (vendor === "anthropic") {
    const levels = row.capabilities?.effort;
    return ["low", "medium", "high", "xhigh", "max"].filter(level => levels?.[level]?.supported === true);
  }
  // API choices differ from the Codex CLI. Do not import CLI-only effort levels.
  if (/^gpt-6(?:\.3-astra|\.1-sol|-astra)(?:-|$)/.test(row.id)) return ["low", "medium", "high", "xhigh", "max"];
  if (/^gpt-6\.2-(?:sol|astra)(?:-|$)/.test(row.id)) return ["low", "medium", "high", "xhigh"];
  if (/^gpt-5\.[245](?:-\d|$)/.test(row.id)) return ["none", "low", "medium", "high", "xhigh"];
  if (/^(gpt-5(?:[-.]|$)|o[34])/.test(row.id) && !/-pro|-chat/.test(row.id)) return ["low", "medium", "high"];
  return [];
}

async function relay(vendor: Vendor, request: Request | null, signal: AbortSignal) {
  const openai = vendor === "openai";
  const root = openai ? "https://api.openai.com/v1" : "https://api.anthropic.com/v1";
  const key = openai ? process.env.OPENAI_API_KEY : process.env.ANTHROPIC_API_KEY;
  if (!key) return { error: "No provider credential available." };
  const headers: Record<string, string> = openai
    ? { authorization: `Bearer ${key}` }
    : { "x-api-key": key, "anthropic-version": "2023-06-01" };
  if (!request) {
    const models = [];
    let cursor = "";
    do {
      const after = cursor ? `?after_id=${encodeURIComponent(cursor)}` : "";
      const result = await fetch(root + "/models" + after, { signal, headers, redirect: "error" });
      if (!result.ok) return { error: `Model list returned HTTP ${result.status}.` };
      const list = await result.json() as { data: CatalogRow[]; has_more?: boolean; last_id?: string };
      if (!Array.isArray(list.data)) return { error: "Invalid provider catalog." };
      for (const row of list.data) {
        if (openai && (!/^(gpt-[456]|o[34])/.test(row.id) ||
          /audio|image|realtime|transcribe|tts|search|deep-research|instruct|chatgpt|computer-use/.test(row.id))) continue;
        if (!openai && !row.id.startsWith("claude-")) continue;
        models.push({ model: row.id, name: row.display_name || row.id, efforts: efforts(vendor, row) });
      }
      if (!openai && list.has_more && (!list.last_id || list.last_id === cursor)) return { error: "Incomplete model catalog." };
      cursor = !openai && list.has_more ? list.last_id! : "";
    } while (cursor);
    models.sort((a, b) => b.model.localeCompare(a.model, "en", { numeric: true }));
    return { models };
  }
  const { model, prompt, effort } = request;
  const body = openai
    ? { model, input: prompt, store: false, max_output_tokens: 16384, ...(effort ? { reasoning: { effort } } : {}) }
    : { model, messages: [{ role: "user", content: prompt }], max_tokens: 16384, ...(effort ? { output_config: { effort } } : {}) };
  const result = await fetch(root + (openai ? "/responses" : "/messages"), {
    method: "POST", headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify(body), signal, redirect: "error",
  });
  if (!result.ok) return { error: `Request returned HTTP ${result.status}. Check model, effort, access and quota.` };
  type Part = { type: string; text?: string };
  const data = await result.json() as { output?: { content?: Part[] }[]; content?: Part[] };
  const parts = openai ? data.output?.flatMap(item => item.content || []) : data.content;
  const text = parts?.filter(part => part.type === (openai ? "output_text" : "text")).map(p => p.text).join("");
  if (!text || text.length > 32768) return { error: "Expected 1–32,768 characters from the model." };
  return { text };
}

// This file is a program, run directly from source or from the packaged JS.
function main() {
  const vendor = process.argv[2];
  if (vendor !== "openai" && vendor !== "anthropic") process.exit(1);
  const persistent = process.argv[3] === "--persistent";
  const lines = createInterface({ input: process.stdin });

  if (!persistent) {
    const controller = new AbortController();
    lines.once("close", () => controller.abort());
    lines.once("line", async line => {
      let data: unknown;
      try {
        data = await relay(vendor, JSON.parse(line), controller.signal);
      } catch {
        data = { error: "Provider connection failed." };
      }
      process.stdout.write(JSON.stringify(data), () => process.exit(0));
    });
    return;
  }

  // Persistent per-vendor worker: multiplexes concurrent requests over one
  // credential-scoped process so HTTP keep-alive and Node startup are reused.
  const inflight = new Map<number, AbortController>();
  let closed = false;
  lines.on("close", () => {
    closed = true;
    for (const c of inflight.values()) c.abort();
    inflight.clear();
    process.exit(0);
  });
  lines.on("line", line => {
    if (!line) return;
    let msg: { id?: number; cancel?: boolean; request?: Request | null };
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    const id = msg.id;
    if (typeof id !== "number") return;
    if (msg.cancel) {
      inflight.get(id)?.abort();
      inflight.delete(id);
      return;
    }
    const controller = new AbortController();
    inflight.set(id, controller);
    void (async () => {
      let data: Record<string, unknown>;
      try {
        data = await relay(vendor, msg.request ?? null, controller.signal);
      } catch {
        data = { error: "Provider connection failed." };
      } finally {
        inflight.delete(id);
      }
      if (!closed && !controller.signal.aborted) {
        process.stdout.write(JSON.stringify({ id, ...data }) + "\n");
      }
    })();
  });
}

main();
