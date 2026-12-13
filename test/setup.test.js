"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// Isolated webview only. The stub captures requests without running the extension,
// account tools, a VM, or any match code. Uses an existing Playwright installation.
test("setup explains blockers, preserves drafts and posts the reviewed match once", {
  skip: process.env.BATTLE_ROYALE_UI_CHECK !== "1",
}, async t => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1030, height: 760 } });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    window.messages = [];
    window.acquireVsCodeApi = () => ({ postMessage: message => window.messages.push(structuredClone(message)) });
  });
  await page.goto(pathToFileURL(path.resolve(__dirname, "../media/arena.html")).href);
  const send = data => page.evaluate(data => window.dispatchEvent(new MessageEvent("message", { data })), data);
  const snapshot = {
    matches: [], models: [], accounts: ["claude", "codex", "grok", "antigravity"].map(provider =>
      ({ provider, name: provider, state: "unchecked", detail: "Not checked" })),
    arenaVm: { available: true, busy: false, message: "", standby: "warming" },
    settings: { aggressionTier: "tactical", defaultRounds: 3, roundTimeoutMinutes: 15, seconds: 90,
      requests: 8, announcerConfirm: true, autoAdvanceRounds: true, roundResetMode: "fresh-worktree" },
  };
  const load = (changes = {}, view) => send({ type: "snapshot", snapshot: { ...snapshot, ...changes }, view });
  await load();
  assert.deepEqual(errors, []);
  assert.equal(await page.isEnabled("#battle-button"), true);
  assert.match(await page.textContent("#status-banner"), /No model calls/);
  if (process.env.BATTLE_ROYALE_UI_CAPTURE === "1") {
    await page.screenshot({ path: ".scratch/arena-setup.png" });
  }
  await page.click("#demo-toggle");
  await page.click("[data-tab=setup]");
  assert.equal(await page.isEnabled("#battle-button"), true);
  await page.fill("#case-list", "1 → 2\n1 → 4");
  assert.match(await page.textContent("#launch-state"), /repeats input/);
  assert.equal(await page.isDisabled("#battle-button"), true);
  await page.click("#fix-setup");
  assert.equal(await page.evaluate(() => document.activeElement.id), "case-list");

  await page.click("#custom-task");
  await page.fill("#battle-prompt", "My draft");
  await load({ connecting: true });
  await page.click("#quick-match");
  await page.click("#battle-yes");
  assert.equal(await page.isDisabled("#quick-match"), true);
  const launches = () => page.evaluate(() => window.messages.filter(m => m.type === "startMatch").map(m => m.config));
  const [quick] = await launches();
  assert.equal(quick.seconds, 30);
  assert.equal(quick.rounds, 1);
  assert.equal(quick.roster.length, 4);
  assert.ok(quick.roster.every(f => f.model === "local"));
  assert.equal(quick.kind, "formula");
  assert.match(quick.examples, /12 → 38/);
  await load({ arenaVm: { busy: true, message: "Preparing" } });
  await load({ models: [{ id: "cli:codex:test", provider: "codex", name: "Codex · Test", efforts: ["high"] }],
    accounts: [{ provider: "codex", name: "Codex", state: "ready", detail: "Signed in" }] }, "setup");
  assert.equal(await page.inputValue("#battle-prompt"), "My draft");
  await page.click("#fix-setup");
  assert.equal(await page.inputValue("#judge-model"), "manual");
  assert.match(await page.textContent("#status-banner"), /96 CLI requests/);
  await page.fill('[aria-label="Fighter 2 name"]', "sir plus");
  assert.equal(await page.isDisabled("#battle-button"), true);
  await page.fill('[aria-label="Fighter 2 name"]', "Second");
  await page.fill("#round-seconds", "600");
  await page.click("#extend-limit");
  assert.equal(await page.inputValue("#round-timeout"), "35");
  await page.setViewportSize({ width: 390, height: 700 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click("#battle-button");
  await page.keyboard.press("Escape");
  assert.equal((await launches()).length, 1);
  await page.click("#battle-button");
  await page.click("#battle-yes");
  const posted = await launches();
  assert.equal(posted.length, 2);
  assert.ok(posted[1].roster.every(f => f.model === "cli:codex:test"));
  assert.equal(posted[1].userPrompt, "My draft");
  await load({ arenaVm: { available: false } });
  await send({ type: "error", action: "startMatch", text: "Multipass unavailable" });
  assert.match(await page.textContent("#launch-state"), /Multipass/);
  assert.equal(await page.isDisabled("#quick-match"), true);
  assert.deepEqual(errors, []);
});
