"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// Opt-in. The answers are fixtures; both programs run only in disposable guest seats.
test("real-time seats can publish twice while a rival is thinking, retain private files, and edit public entries", {
  skip: process.env.BATTLE_ROYALE_VM_TEST !== "1",
}, async () => {
  const { createBout, playBout, requestBudget } = require("../out/bout.js");
  const { openLiveSeat, withDisposableVm } = require("../out/disposableVm.js");
  const workspace = path.resolve(__dirname, "..");
  const { signal } = new AbortController();
  const models = ["quick", "careful"].map(id => ({ id, name: id, efforts: ["low", "high"] }));
  const match = createBout({
    title: "Race", kind: "formula", examples: "1 -> 2\n2 -> 3", userPrompt: "Add one.",
    rounds: 1, turns: 5, seconds: 8, requests: 2, roundTimeoutMinutes: 2, autoAdvanceRounds: true,
    aggressionTier: "tactical", roster: [
      { label: "Quick", persona: "speedrunner", model: "quick", effort: "low" },
      { label: "Careful", persona: "spy-counterintel", model: "careful", effort: "high" },
      { label: "Castle", persona: "fortress-engineer", model: "local", effort: "high" },
    ],
  }, models);
  assert.equal(requestBudget(match), 4);
  const calls = { quick: 0, careful: 0 };
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  let lease;
  await withDisposableVm({
    assets: path.join(workspace, "vm"), workspace, fighters: 3, minutes: 2, signal,
    lease: async name => { lease = name; }, status: console.log,
  }, async name => playBout(match, {
    signal, openSeat: (i, abort) => openLiveSeat(name, i, abort),
    publish(m) {
      const r = m.rounds[0];
      if (r.fighters["fighter-1"].actions.length === 2) release();
      for (const f of Object.values(r.fighters)) if (f.status === "error") console.error(f.currentDesc);
    },
    play: () => assert.fail("Used fixed turns"),
    nextRound: () => assert.fail("Unexpected pause"),
    ask: async (id, prompt, abort, effort) => {
      assert.match(prompt, /Add one\./);
      assert.match(prompt, /never kill another fighter/);
      assert.equal(effort, id === "quick" ? "low" : "high");
      const first = ++calls[id] === 1;
      if (id === "quick") return JSON.stringify({ script: first
        ? "printf x > entry-1.txt && printf 'x+1' > private"
        : "cp private entry-1.txt" });
      if (first) await Promise.race([ready, new Promise(resolve => abort.addEventListener("abort", resolve, { once: true }))]);
      return JSON.stringify({ script: first
        ? "test ! -e private && cp entry-1.txt entry-2.txt && printf 0 > entry-1.txt"
        : "python3 -c 'print(123)'", say: "Nice formula." });
    },
  }));
  assert.equal(lease, undefined);
  assert.deepEqual(calls, { quick: 2, careful: 2 });
  const round = match.rounds[0];
  assert.equal(round.fighters["fighter-1"].submission, "0");
  assert.equal(round.fighters["fighter-2"].submission, "x+1");
  assert.equal(round.fighters["fighter-3"].casesPassed, 2);
  assert.equal(round.crossHits.length, 1);
  assert.equal(match.winnerSlotId, "fighter-2");
  console.log(round.dossier.summary);
});
