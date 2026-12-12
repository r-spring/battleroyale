"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createBout, playBout, requestBudget } = require("../out/bout.js");
const { BattleRoyaleOrchestrator } = require("../out/tournament.js");

test("a recorded code round waits for its operator, credits only authors and exports a portable replay", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "br-replay-"));
  t.after(() => {
    if (path.dirname(dir) !== path.resolve(os.tmpdir()) || !path.basename(dir).startsWith("br-replay-")) {
      throw new Error("Unexpected fixture path");
    }
    t.diagnostic(`Removing fixture ${dir} (${fs.readdirSync(dir).join(", ")})`);
    fs.rmSync(dir, { recursive: true });
  });
  const host = new BattleRoyaleOrchestrator(dir, undefined, undefined, path.join(dir, "storage"));
  const match = createBout({
    title: "Café", userPrompt: "Return the price.", kind: "code", judgeId: "manual",
    rounds: 1, turns: 3, seconds: 10, requests: 1, roundTimeoutMinutes: 2, aggressionTier: "tactical",
    roster: [
      { label: "Baker", model: "one", persona: "speedrunner" },
      { label: "Spy", model: "two", persona: "spy-counterintel" },
    ],
  }, ["one", "two"].map(id => ({ id, name: id })), { file: "price.js", commit: "abc123", text: "const price = 0;" });
  const entry = "const price = 42;";
  let calls = 0;
  await playBout(match, {
    signal: new AbortController().signal,
    publish: state => host.recordBout(state),
    ask: async () => { calls++; return JSON.stringify({ script: "submit" }); },
    openSeat: seat => ({
      ready: Promise.resolve(), close: async () => {},
      act: async () => ({
        changes: seat === 1 ? [{ seat: 1, text: entry }, { seat: 2, text: entry }] : [],
        feedback: "private receipt", say: "",
      }),
    }),
  });
  const round = match.rounds[0];
  assert.equal(requestBudget(match), 2);
  assert.equal(calls, 2);
  assert.equal(round.fighters["fighter-2"].submitted, false);
  assert.ok(round.dossier.reviewReason);
  assert.equal(match.winnerSlotId, undefined);
  assert.equal(round.opening["fighter-1"].text, match.bout.initial);
  assert.deepEqual(match.bout.revisions, [entry]);
  const hit = round.playByPlay.find(event => event.flagged);
  assert.equal(hit.turn, round.crossHits[0].sequence);
  assert.deepEqual(hit.edits.map(e => [e.slotId, e.revision]), [["fighter-1", 0], ["fighter-2", 0]]);

  const score = round.dossier.scores.find(s => s.slotId === "fighter-1");
  host.overrideRoundScores(match.config.id, 1, [{ ...score, taskQuality: 47, reasoning: "Correct price" }]);
  assert.equal(round.dossier.reviewReason, undefined);
  assert.equal(match.winnerSlotId, "fighter-1");
  assert.equal(match.memory.standings[0].cumulativePoints, 47 + 12 + 7);
  assert.equal(match.memory.standings[1].cumulativePoints, 0);

  const folder = await host.exportArchive(match.config.id, dir);
  const html = fs.readFileSync(path.join(folder, "replay.html"), "utf8");
  assert.doesNotMatch(html, /<script[^>]+src=|<link rel="stylesheet"|private receipt|const price = 42;/);
  assert.match(html, /script-src 'nonce-[^']+'/);
  const data = html.match(/<template id="recording">([A-Za-z0-9+/=]+)<\/template>/);
  assert.ok(data);
  const json = Buffer.from(data[1], "base64").toString("utf8");
  assert.doesNotMatch(json, /private receipt|"script"/);
  assert.deepEqual(JSON.parse(json), JSON.parse(fs.readFileSync(path.join(folder, "match.json"), "utf8")));
  assert.equal(JSON.parse(json).config.title, "Café");
});
