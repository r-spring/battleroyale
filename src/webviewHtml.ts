import { randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { MatchState } from "./types";

const mediaCache = new Map<string, { checkedAt: number; mtimeMs: number; content: string }>();
const STAT_TTL_MS = 2000;

function readMediaCached(filePath: string): string {
  const now = Date.now();
  const cached = mediaCache.get(filePath);
  if (cached && now - cached.checkedAt < STAT_TTL_MS) return cached.content;
  const mtimeMs = statSync(filePath).mtimeMs;
  if (cached && cached.mtimeMs === mtimeMs) {
    cached.checkedAt = now;
    return cached.content;
  }
  const content = readFileSync(filePath, "utf8");
  mediaCache.set(filePath, { checkedAt: now, mtimeMs, content });
  return content;
}

interface ParsedArenaTemplate {
  raw: string;
  parts: string[];
  slots: ("csp" | "battleCss" | "arenaCss" | "nonce" | "exhibitionJs" | "arenaJs")[];
}

const templateCache = new Map<string, ParsedArenaTemplate>();
const TEMPLATE_TOKEN_RE = /(<meta http-equiv="Content-Security-Policy" content=")[^"]+"|href="battle\.css"|href="arena\.css"|nonce="local-recording"|src="exhibition\.js"|src="arena\.js"/g;

function compiledArenaTemplate(media: string): ParsedArenaTemplate {
  const raw = readMediaCached(join(media, "arena.html"));
  const existing = templateCache.get(media);
  if (existing && existing.raw === raw) return existing;
  const parts: string[] = [];
  const slots: ParsedArenaTemplate["slots"] = [];
  let lastIdx = 0;
  TEMPLATE_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TEMPLATE_TOKEN_RE.exec(raw)) !== null) {
    const token = m[0];
    if (m[1]) {
      parts.push(raw.slice(lastIdx, m.index) + m[1]);
      slots.push("csp");
      lastIdx = m.index + token.length - 1; // keep closing quote in next static part
    } else if (token === 'href="battle.css"') {
      parts.push(raw.slice(lastIdx, m.index) + 'href="');
      slots.push("battleCss");
      lastIdx = m.index + token.length - 1;
    } else if (token === 'href="arena.css"') {
      parts.push(raw.slice(lastIdx, m.index) + 'href="');
      slots.push("arenaCss");
      lastIdx = m.index + token.length - 1;
    } else if (token === 'nonce="local-recording"') {
      parts.push(raw.slice(lastIdx, m.index) + 'nonce="');
      slots.push("nonce");
      lastIdx = m.index + token.length - 1;
    } else if (token === 'src="exhibition.js"') {
      parts.push(raw.slice(lastIdx, m.index) + 'src="');
      slots.push("exhibitionJs");
      lastIdx = m.index + token.length - 1;
    } else if (token === 'src="arena.js"') {
      parts.push(raw.slice(lastIdx, m.index) + 'src="');
      slots.push("arenaJs");
      lastIdx = m.index + token.length - 1;
    }
  }
  parts.push(raw.slice(lastIdx));
  const parsed: ParsedArenaTemplate = { raw, parts, slots };
  templateCache.set(media, parsed);
  return parsed;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// One page for the editor, offline exhibition and self-contained match exports.
function template(media: string, policy: string, nonce: string): string {
  return readMediaCached(join(media, "arena.html"))
    .replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]+"/, (_, prefix) => prefix + escapeAttr(policy) + '"')
    .replaceAll('nonce="local-recording"', () => `nonce="${escapeAttr(nonce)}"`);
}

export function arenaHtml(
  cspSource: string, nonce: string,
  uris: { battleCss: string; arenaCss: string; arenaJs: string; exhibitionJs?: string },
  media = join(__dirname, "..", "media"),
): string {
  const policy = `default-src 'none'; style-src ${cspSource}; script-src 'nonce-${nonce}'; img-src ${cspSource} data:`;
  const tpl = compiledArenaTemplate(media);
  const values: Record<ParsedArenaTemplate["slots"][number], string> = {
    csp: escapeAttr(policy),
    nonce: escapeAttr(nonce),
    battleCss: escapeAttr(uris.battleCss),
    arenaCss: escapeAttr(uris.arenaCss),
    exhibitionJs: escapeAttr(uris.exhibitionJs ?? "exhibition.js"),
    arenaJs: escapeAttr(uris.arenaJs),
  };
  let out = tpl.parts[0];
  for (let i = 0; i < tpl.slots.length; i++) {
    out += values[tpl.slots[i]] + tpl.parts[i + 1];
  }
  return out;
}

export function replayHtml(match: MatchState, media = join(__dirname, "..", "media")): string {
  if (!match.bout) throw new Error("Only VM matches support portable replays.");
  const nonce = randomBytes(18).toString("base64");
  const policy = `default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'`;
  const source = (file: string) => readMediaCached(join(media, file));
  // Match text is inert data, never part of a script or a resource URL.
  const data = Buffer.from(JSON.stringify(match)).toString("base64");
  return template(media, policy, nonce)
    .replace(/<link rel="stylesheet" href="(battle|arena)\.css">/g,
      (_, name) => `<style nonce="${nonce}">${source(name + ".css")}</style>`)
    .replace(/<script nonce="[^"]+" src="exhibition\.js"><\/script>/,
      () => `<template id="recording">${data}</template>`)
    .replace(/<script nonce="[^"]+" src="arena\.js"><\/script>/,
      () => `<script nonce="${nonce}">${source("arena.js")}</script>`);
}
