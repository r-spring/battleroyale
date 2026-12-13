"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// Explicit opt-in. One synthetic round, one billable request per named CLI, no judge.
test("real CLIs submit a formula to separate VM seats", {
  skip: process.env.BATTLE_ROYALE_LIVE_CLI !== "1",
}, async t => {
  const { ModelGateway } = require("../out/modelGateway.js");
  const { createBout, playBout, requestBudget } = require("../out/bout.js");
  const { openLiveSeat, withDisposableVm } = require("../out/disposableVm.js");
  const gateway = new ModelGateway();
  const workspace = path.resolve(__dirname, "..");
  const signal = AbortSignal.timeout(480000);
  const only = process.env.BATTLE_ROYALE_ONLY_CLI;
  const choices = [
    ["claude", "claude-haiku-5-5", ""], ["codex", "gpt-6.2-sol", "low"],
    ["grok", "grok-4.7-build-fast", "low"], ["antigravity", "gemini-4-neon", "xhigh"],
  ].filter(([provider]) => !only || provider === only);
  assert.ok(choices.length, "Choose a known CLI");
  try {
    for (const [provider] of choices) gateway.add(provider);
    await Promise.all(choices.map(([provider]) => gateway.refresh(provider, () => {})));
    const roster = choices.map(([label, id, effort]) =>
      ({ label, model: "cli:" + label + ":" + id, effort, persona: "speedrunner" }));
    if (only) roster.push({ label: "House", model: "local", persona: "fortress-engineer" });
    const match = createBout({
      title: "Four CLI sprint", userPrompt: "Add one to x. Write only your own entry. Do not change rival entries.",
      kind: "formula", examples: "0 -> 1\n2 -> 3\n9 -> 10", rounds: 1, turns: 2, seconds: only ? 35 : 180,
      requests: 1, roundTimeoutMinutes: 5, autoAdvanceRounds: true, aggressionTier: "tactical", roster,
    }, gateway.catalog());
    assert.equal(requestBudget(match), choices.length);
    let leased;
    await withDisposableVm({
      workspace, assets: path.join(workspace, "vm"), fighters: roster.length, minutes: 5, signal,
      lease: async name => { leased = name; }, status: console.log,
    }, async name => playBout(match, {
      signal, openSeat: (i, abort) => openLiveSeat(name, i, abort),
      ask: (...args) => gateway.ask(...args),
      publish() {}, play: () => assert.fail("Expected real time"), nextRound: () => assert.fail("Only one round"),
    }));
    assert.equal(leased, undefined);
    const seats = Object.values(match.rounds[0].fighters).filter(seat => seat.label !== "House");
    for (const seat of seats) {
      t.diagnostic([seat.label, seat.status, seat.requests, seat.casesPassed ?? "no score", seat.strikesTaken + " hits",
        seat.status === "error" ? seat.currentDesc : ""].join(" · "));
    }
    assert.equal(match.status, "completed");
    assert.equal(seats.length, choices.length);
    for (const seat of seats) {
      assert.equal(seat.requests, 1);
      assert.equal(seat.status, "finished", seat.label);
      assert.ok(seat.submitted, seat.label);
      // Check the fighter's own move. A later rival can change the final score.
      assert.ok(seat.actions.some(a => a.edits?.some(e => e.slotId === seat.slotId && e.passed === 3)), seat.label);
    }
  } finally {
    gateway.dispose();
  }
});
