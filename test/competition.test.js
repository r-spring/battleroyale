"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { rankings, runSchedule, seriesPlan, seriesResults } = require("../out/competition.js");
const { readReply } = require("../out/cliBridge.js");

test("tournaments account for byes, judge requests and graded results", async () => {
  const roster = ["a", "b", "c", "local", "local"].map(model => ({ model }));
  const plan = { config: { rounds: 2, roster }, bout: { requests: 3, judgeId: "judge" } };
  assert.deepEqual(seriesPlan(plan, "league"), { games: 10, budget: 92 });
  assert.deepEqual(seriesPlan(plan, "bracket"), { games: 4, budget: 56 });
  const league = new Set();
  await runSchedule("league", 5, async (a, b) => league.add([a, b].sort().join("-")));
  assert.equal(league.size, 10);
  const pairs = [];
  const champion = await runSchedule("bracket", 5, async (a, b) => {
    pairs.push([a, b]);
    return b;
  });
  assert.deepEqual(pairs, [[3, 4], [0, 1], [2, 4], [1, 4]]);
  assert.equal(champion, 4);

  const stats = { ms: 450 };
  const reply = readReply("claude", JSON.stringify([{ type: "system" }, {
    type: "result", result: "move", usage: { input_tokens: 17, output_tokens: 3 },
  }]), stats);
  assert.equal(reply, "move");
  const series = { format: "bracket", id: "example", count: 1, game: 1 };
  const game = {
    status: "completed", config: { id: "match", roster: [{ label: "A" }, { label: "B" }] },
    bout: { series, replies: { first: [stats, { ms: 550 }] } }, winnerSlotId: "first",
    rounds: [{ dossier: {} }], memory: { standings: [
      { slotId: "first", label: "A", model: "Example", cumulativePoints: 50 },
      { slotId: "second", label: "B", model: "Example", cumulativePoints: 20 },
    ] },
  };
  assert.equal(seriesResults([game], series).winner, "A");
  assert.deepEqual(rankings([game]), [{ name: "Example", games: 2, wins: 1, points: 70,
    ms: 1000, replies: 2, tokens: 20, metered: 1 }]);
  game.rounds[0].dossier.reviewReason = "Pending";
  assert.equal(rankings([game]).length, 0);
});
