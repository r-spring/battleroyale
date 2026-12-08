"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { arenaHtml } = require("../out/webviewHtml.js");

test("arenaHtml enforces strict nonce CSP with zero inline scripts or style attributes and includes all 4 tabs", () => {
  const html = arenaHtml("vscode-webview-resource:", "testNonce123==", {
    battleCss: "https://file/battle.css",
    arenaCss: "https://file/arena.css",
    arenaJs: "https://file/arena.js",
  });

  assert.match(html, /default-src 'none'/);
  assert.match(html, /script-src 'nonce-testNonce123=='/);
  assert.match(html, /<script nonce="testNonce123==" src="https:\/\/file\/arena\.js"><\/script>/);

  // Ensure no inline <style> tags or inline style="" attributes
  assert.doesNotMatch(html, /<style[\s>]/i);
  assert.doesNotMatch(html, /\sstyle\s*=/i);

  // All 4 tabs + F105 modal
  assert.match(html, /data-tab="setup"/);
  assert.match(html, /data-tab="live"/);
  assert.match(html, /data-tab="debrief"/);
  assert.match(html, /data-tab="foundry"/);
  assert.match(html, /id="battle-overlay"/);
  assert.match(html, /id="radar-canvas"/);
});
