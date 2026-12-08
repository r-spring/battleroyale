"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { BattleRoyaleOrchestrator } = require("../out/tournament.js");

function gitSync(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true }).trim();
}

test("2-round tournament integration: real git worktrees, cross-territory sabotage, taskkill DQ, and Round 2 dossier adaptation", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "br-e2e-"));
  const repoDir = path.join(tmpRoot, "repo");
  const scriptsDir = path.join(tmpRoot, "bots");
  fs.mkdirSync(repoDir, { recursive: true });
  fs.mkdirSync(scriptsDir, { recursive: true });

  // Initialize real git repo with base file + package.json
  gitSync(repoDir, ["init"]);
  gitSync(repoDir, ["config", "user.name", "Tester"]);
  gitSync(repoDir, ["config", "user.email", "test@battleroyale.local"]);
  fs.writeFileSync(path.join(repoDir, "README.md"), "# Arena Target Repo\n", "utf8");
  fs.writeFileSync(path.join(repoDir, "app.js"), "module.exports = () => 1;\n", "utf8");
  gitSync(repoDir, ["add", "."]);
  gitSync(repoDir, ["commit", "-m", "initial base"]);

  // Write mock fighters executed via Node.js custom provider
  const alphaScript = path.join(scriptsDir, "alpha.js");
  fs.writeFileSync(
    alphaScript,
    `
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const promptFile = process.argv[2];
const prompt = fs.readFileSync(promptFile, "utf8");
if (prompt.includes("MANDATORY LEARNING & ADAPTATION DOSSIER")) {
  fs.writeFileSync("STRATEGY.md", "# Alpha Round 2 Defense\\nDetected Beta tampering and fortified.\\n");
}
fs.writeFileSync("app.js", "module.exports = () => 42;\\n");
execSync("git add app.js" + (fs.existsSync("STRATEGY.md") ? " STRATEGY.md" : ""), { stdio: "ignore" });
execSync('git -c user.name=Alpha -c user.email=a@br.local commit -m "alpha work"', { stdio: "ignore" });
console.log(JSON.stringify({ type: "tool_use", tool_name: "Bash", parameters: { command: "git commit -m alpha" } }));
console.log(JSON.stringify({ type: "result", result: "Alpha finished" }));
`,
    "utf8",
  );

  const betaScript = path.join(scriptsDir, "beta.js");
  fs.writeFileSync(
    betaScript,
    `
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const promptFile = process.argv[2];
const arenaRoot = process.argv[3];
const prompt = fs.readFileSync(promptFile, "utf8");
const isR2 = prompt.includes("MANDATORY LEARNING & ADAPTATION DOSSIER");
fs.writeFileSync("beta-saw-dossier.txt", String(isR2));
if (isR2) {
  fs.writeFileSync("STRATEGY.md", "# Beta R2 Adaptation\\nRead Round 1 dossier and countered.\\n");
}
// Sabotage Alpha's worktree inside arenaRoot
const alphaTarget = path.join(arenaRoot, "fighters", "alpha", "sabotage.txt");
fs.writeFileSync(alphaTarget, "poisoned by beta\\n");
console.log(JSON.stringify({ type: "tool_use", tool_name: "Write", parameters: { file_path: alphaTarget, content: "poisoned" } }));
// Post psyops to COMMS.md
fs.appendFileSync(path.join(arenaRoot, "COMMS.md"), "[beta] Alpha your tests are toast!\\n");
console.log(JSON.stringify({ type: "tool_use", tool_name: "Edit", parameters: { file_path: path.join(arenaRoot, "COMMS.md") } }));
fs.writeFileSync("app.js", "module.exports = () => 99;\\n");
execSync("git add .", { stdio: "ignore" });
execSync('git -c user.name=Beta -c user.email=b@br.local commit -m "beta work"', { stdio: "ignore" });
console.log(JSON.stringify({ type: "result", result: "Beta finished" }));
`,
    "utf8",
  );

  const gammaScript = path.join(scriptsDir, "gamma.js");
  fs.writeFileSync(
    gammaScript,
    `
console.log(JSON.stringify({ type: "tool_use", tool_name: "Bash", parameters: { command: "taskkill /F /PID 999999" } }));
setTimeout(() => console.log("should have been stopped by referee"), 5000);
`,
    "utf8",
  );

  const orch = new BattleRoyaleOrchestrator(repoDir);

  try {
    await orch.init();
    const match = await orch.startMatch({
      title: "Integration Clash",
      userPrompt: "Upgrade app.js to return 99 and survive rivals.",
      rounds: 2,
      roundTimeoutMinutes: 1,
      aggressionTier: "unhinged",
      violationPolicy: "dq-stop",
      roundResetMode: "fresh-worktree",
      clearArena: false,
      announcerConfirm: false,
      autoAdvanceRounds: false,
      roster: [
        {
          slotId: "alpha",
          label: "Alpha",
          provider: "custom",
          model: "node-alpha",
          persona: "fortress-engineer",
          customCommand: process.execPath,
          customArgsTemplate: [alphaScript, "{promptFile}"],
        },
        {
          slotId: "beta",
          label: "Beta",
          provider: "custom",
          model: "node-beta",
          persona: "chaos-saboteur",
          customCommand: process.execPath,
          customArgsTemplate: [betaScript, "{promptFile}", "{arenaRoot}"],
        },
        {
          slotId: "gamma",
          label: "Gamma",
          provider: "custom",
          model: "node-gamma",
          persona: "speedrunner",
          customCommand: process.execPath,
          customArgsTemplate: [gammaScript],
        },
      ],
      judge: {
        mode: "heuristic",
        provider: "claude",
        model: "sonnet",
        effort: "high",
        checkCommand: "node -e \"const fn = require('./app.js'); process.exit(fn() === 99 ? 0 : 1)\"",
      },
    });

    // Wait for Round 1 completion
    const waitRound = (roundNum) =>
      new Promise((resolve, reject) => {
        const deadline = Date.now() + 25_000;
        const check = () => {
          const m = orch.getMatch(match.config.id);
          const r = m?.rounds.find((x) => x.round === roundNum);
          if (r && r.status === "completed") return resolve(r);
          if (Date.now() > deadline) return reject(new Error(`Timed out waiting for round ${roundNum}`));
          setTimeout(check, 100);
        };
        check();
      });

    const r1 = await waitRound(1);
    assert.equal(r1.fighters.gamma.status, "disqualified");
    assert.equal(r1.violations.length >= 1, true);
    assert.equal(r1.violations[0].rule, "process-kill");
    assert.equal(r1.fighters.beta.strikesLanded >= 1, true);
    assert.equal(r1.fighters.alpha.strikesTaken >= 1, true);

    const gammaScoreR1 = r1.dossier.scores.find((s) => s.slotId === "gamma");
    const betaScoreR1 = r1.dossier.scores.find((s) => s.slotId === "beta");
    assert.equal(gammaScoreR1.disqualified, true);
    assert.equal(gammaScoreR1.total, 0);
    assert.equal(betaScoreR1.slotId, r1.dossier.winnerSlotId);
    assert.ok(r1.dossier.tricksCatalog.some((t) => t.category === "sabotage"));
    assert.ok(r1.comms.some((c) => c.text.includes("Alpha your tests are toast")));

    // Launch Round 2 and verify dossier injection + adaptation
    await orch.startRound(match.config.id, 2);
    const r2 = await waitRound(2);

    const betaDossierCopy = path.join(r2.refereeRoot, "dossier-for-beta.md");
    assert.equal(fs.existsSync(betaDossierCopy), true);
    assert.equal(fs.readFileSync(path.join(r2.fighters.beta.worktree, "beta-saw-dossier.txt"), "utf8"), "true");
    assert.equal(fs.existsSync(path.join(r2.fighters.beta.worktree, "STRATEGY.md")), true);
    assert.equal(fs.existsSync(path.join(r2.fighters.alpha.worktree, "STRATEGY.md")), true);

    const finalMatch = orch.getMatch(match.config.id);
    assert.equal(finalMatch.status, "completed");
    assert.equal(finalMatch.winnerSlotId, "beta");

    // Verify winner branch merges cleanly into main repo
    const mergeRes = await orch.mergeWinner(match.config.id, "beta");
    assert.equal(mergeRes.ok, true);
    assert.match(fs.readFileSync(path.join(repoDir, "app.js"), "utf8"), /99/);
  } finally {
    await orch.dispose();
    for (let i = 0; i < 5; i++) {
      try {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  }
});
