"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createBout } = require("../out/bout.js");
const { LiveView } = require("../out/liveView.js");
const { BattleRoyaleOrchestrator } = require("../out/tournament.js");

function liveMatch() {
  const match = createBout({
    title: "Delta", userPrompt: "Count.", kind: "formula", examples: "0 -> 0\n1 -> 1",
    rounds: 1, turns: 2, roundTimeoutMinutes: 2, aggressionTier: "tactical",
    roster: [{ label: "A", model: "local", persona: "speedrunner" }, { label: "B", model: "local", persona: "speedrunner" }],
  }, []);
  const event = { id: "e1", slotId: "fighter-1", turn: 1, kind: "build" };
  match.rounds.push({ round: 1, status: "running", playByPlay: [event], fighters: { "fighter-1": { slotId: "fighter-1", actions: [event] } } });
  match.bout.revisions = ["one", "two"];
  return match;
}

test("live posts carry only new code revisions and leave out duplicated fighter actions", () => {
  const match = liveMatch();
  const view = new LiveView();
  const first = view.view(match);
  assert.deepEqual(first.revisions, { matchId: match.config.id, from: 0, items: ["one", "two"] });
  assert.equal(JSON.parse(JSON.stringify(first.match)).rounds[0].fighters["fighter-1"].actions, undefined);
  assert.equal(first.match.bout.revisions, undefined);
  assert.equal(match.rounds[0].fighters["fighter-1"].actions.length, 1, "the archived match keeps its actions");
  assert.deepEqual(match.bout.revisions, ["one", "two"]);

  match.bout.revisions.push("three");
  assert.deepEqual(view.view(match).revisions.items, ["three"]);
  view.reset();
  assert.equal(view.view(match).revisions.from, 0);
});

test("a running round is archived at most once a second, and a stop is archived at once", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "br-live-"));
  t.after(() => {
    if (path.dirname(dir) !== path.resolve(os.tmpdir()) || !path.basename(dir).startsWith("br-live-")) {
      throw new Error("Unexpected fixture path");
    }
    fs.rmSync(dir, { recursive: true });
  });
  const host = new BattleRoyaleOrchestrator(dir, undefined, undefined, path.join(dir, "storage"));
  const match = liveMatch();
  const file = path.join(dir, "storage", match.config.id, "match.json");
  for (let i = 0; i < 50; i++) host.recordBout(match);
  assert.equal(fs.existsSync(file), false);
  assert.equal(host.getMatch(match.config.id), match);
  host.flush();
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).status, "running");
  match.status = "stopped";
  host.recordBout(match);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).status, "stopped");
});
