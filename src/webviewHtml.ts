import { randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { MatchState } from "./types";

const mediaCache = new Map<string, { mtimeMs: number; content: string }>();

function readMediaCached(filePath: string): string {
  const mtimeMs = statSync(filePath).mtimeMs;
  const cached = mediaCache.get(filePath);
  if (cached && cached.mtimeMs === mtimeMs) return cached.content;
  const content = readFileSync(filePath, "utf8");
  mediaCache.set(filePath, { mtimeMs, content });
  return content;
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
  return template(media, policy, nonce)
    .replace('href="battle.css"', () => `href="${escapeAttr(uris.battleCss)}"`)
    .replace('href="arena.css"', () => `href="${escapeAttr(uris.arenaCss)}"`)
    .replace('src="exhibition.js"', () => `src="${escapeAttr(uris.exhibitionJs ?? "exhibition.js")}"`)
    .replace('src="arena.js"', () => `src="${escapeAttr(uris.arenaJs)}"`);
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
