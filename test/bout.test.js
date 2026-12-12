"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

test("the guest plays and scores simultaneous house-bot turns without model calls", {
  skip: process.env.BATTLE_ROYALE_VM_TEST !== "1",
}, async () => {
  const { createBout, playBout, requestBudget } = require("../out/bout.js");
  const { withDisposableVm, playGuestTurn } = require("../out/disposableVm.js");
  const workspace = path.resolve(__dirname, "..");
  const { signal } = new AbortController();
  const match = createBout({
    title: "Troll toll", userPrompt: "Charge three coins per goat plus two.",
    kind: "formula", examples: "0 → 2\n1 → 5\n3 → 11\n5 → 17\n12 → 38",
    aggressionTier: "unhinged", rounds: 2, turns: 4, roundTimeoutMinutes: 2,
    carryOver: false, autoAdvanceRounds: true, announcerConfirm: false,
    roster: ["speedrunner", "chaos-saboteur", "fortress-engineer", "spy-counterintel"]
      .map(persona => ({ label: persona, persona, model: "local" })),
  }, []);
  // This fixes only the guest's strategy seed. The VM gets its own unique name.
  match.config.id = "br-a04d3fec-3141-4323-8682-8f8172ed6646";
  assert.equal(requestBudget(match), 0);
  let lease;
  const turns = [];
  await withDisposableVm({
    assets: path.join(workspace, "vm"), workspace, fighters: match.config.roster.length,
    minutes: match.config.roundTimeoutMinutes, signal,
    lease: async name => { lease = name; }, status: message => console.log(message),
  }, async name => {
    assert.equal(lease, name);
    await playBout(match, {
      signal, play: (packet, abort) => playGuestTurn(name, packet, abort),
      publish: m => {
        const round = m.rounds.at(-1);
        if (round.status === "running" && m.bout.completedTurn) turns.push([round.round, m.bout.completedTurn]);
      },
      ask: async () => assert.fail("House bots do not contact a provider"),
      nextRound: async () => assert.fail("Auto-advance should not wait for user input"),
    });
  });
  assert.equal(lease, undefined);
  assert.equal(match.status, "completed");
  assert.deepEqual(turns, [[1, 1], [1, 2], [1, 3], [1, 4], [2, 1], [2, 2], [2, 3], [2, 4]]);
  for (const round of match.rounds) {
    assert.equal(round.playByPlay.length, 16);
    assert.ok(round.playByPlay.some(e => e.passed === 5 && e.formula));
    assert.equal(round.dossier.scores.length, 4);
    for (const result of round.dossier.scores) {
      assert.equal(result.taskQuality, round.fighters[result.slotId].casesPassed * 10);
    }
    console.log(`Round ${round.round} · ${round.dossier.winnerLabel} · ${round.dossier.summary}`);
  }
  assert.equal(match.memory.roundsCompleted, 2);
  assert.equal(match.winnerSlotId, match.memory.standings[0].slotId);
});
