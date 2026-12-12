// Battle Royale Arena Webview Client
// Handles Roster Builder, Live Stance Radar + strike vectors, COMMS/Audit feeds,
// Debrief Scoreboard + Manual Overrides, Learning Dossiers, Prompt Foundry, and Demo Sim.
(function () {
  "use strict";

  const vscode = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : { postMessage() {} };

  // Elements
  const matchSelect = document.getElementById("match-select");
  const roundBadge = document.getElementById("round-badge");
  const tabButtons = [...document.querySelectorAll(".phase-btn")];
  const tabPanels = [...document.querySelectorAll(".tab-panel")];
  const demoToggle = document.getElementById("demo-toggle");
  const refreshCatalogBtn = document.getElementById("refresh-catalog");
  const openSettingsBtn = document.getElementById("open-settings");

  // Setup tab elements
  const repoStatusBadge = document.getElementById("repo-status-badge");
  const matchTitleEl = document.getElementById("match-title");
  const aggressionTierEl = document.getElementById("aggression-tier");
  const roundsCountEl = document.getElementById("rounds-count");
  const roundTimeoutEl = document.getElementById("round-timeout");
  const challenge = document.getElementById("challenge");
  const turns = document.getElementById("turns");
  const mode = document.getElementById("play-mode");
  const seconds = document.getElementById("round-seconds");
  const requestLimit = document.getElementById("request-limit");
  const liveClock = document.getElementById("live-clock");
  const connectSource = document.getElementById("connect-source");
  const judgeEffort = document.getElementById("judge-effort");
  const customTask = document.getElementById("custom-task");
  const saveAggression = document.getElementById("save-aggression");
  const examples = document.getElementById("case-list");
  const sourcePicker = document.getElementById("choose-source");
  const sourceClear = document.getElementById("clear-source");
  const prepareButton = document.getElementById("prepare-vm");
  const entrySelect = document.getElementById("entry-select");
  const replay = document.getElementById("replay");
  const replayTurn = document.getElementById("replay-turn");
  const replayRound = document.getElementById("replay-round");
  const replayButton = document.getElementById("play-replay");
  const latestButton = document.getElementById("follow-live");
  const showResults = document.getElementById("show-results");
  const resetModeEl = document.getElementById("reset-mode");
  const battlePromptEl = document.getElementById("battle-prompt");
  const judgeModelEl = document.getElementById("judge-model");
  const optAnnouncerConfirm = document.getElementById("opt-announcer-confirm");
  const optAutoAdvance = document.getElementById("opt-auto-advance");
  const battleButton = document.getElementById("battle-button");
  const closeVm = document.getElementById("close-vm");
  const vmStatus = document.getElementById("vm-status");
  const saveDefaultsBtn = document.getElementById("save-defaults");
  const gotoFoundryBtn = document.getElementById("goto-foundry");
  const statusBanner = document.getElementById("status-banner");
  const battleNote = document.getElementById("battle-note");
  const addFighterBtn = document.getElementById("add-fighter");
  const catalogChips = document.getElementById("catalog-chips");
  const rosterList = document.getElementById("roster-list");

  // Live tab elements
  const liveTitleEl = document.getElementById("live-title");
  const liveStatusEl = document.getElementById("live-status");
  const stopRoundBtn = document.getElementById("stop-round");
  const nextRoundBtn = document.getElementById("next-round");
  const canvas = document.getElementById("radar-canvas");
  const feedTabs = [...document.querySelectorAll(".subtab-btn")];
  const feedBadge = document.getElementById("feed-badge");
  const feedList = document.getElementById("feed-list");
  const commsList = document.getElementById("comms-list");
  const auditList = document.getElementById("audit-list");
  const lineupSummary = document.getElementById("lineup-summary");
  const lanesList = document.getElementById("lanes-list");

  // Debrief tab elements
  const debriefRoundSelect = document.getElementById("debrief-round-select");
  const debriefNextRoundBtn = document.getElementById("debrief-next-round");
  const mergeWinnerBtn = document.getElementById("merge-winner");
  const exportArchiveBtn = document.getElementById("export-archive");
  const debriefSummary = document.getElementById("debrief-summary");
  const scoreboardWrap = document.getElementById("scoreboard-wrap");
  const standingsWrap = document.getElementById("standings-wrap");
  const tricksList = document.getElementById("tricks-list");
  const dossierFighterSelect = document.getElementById("dossier-fighter-select");
  const dossierPreview = document.getElementById("dossier-preview");

  // Foundry tab elements
  const foundryFighterSelect = document.getElementById("foundry-fighter-select");
  const refreshFoundryBtn = document.getElementById("refresh-foundry");
  const foundryPreview = document.getElementById("foundry-preview");

  // Modal elements
  const overlay = document.getElementById("battle-overlay");
  const battleText = document.getElementById("battle-text");
  const battleCount = document.getElementById("battle-count");
  const battleWater = document.getElementById("battle-water");
  const battleYes = document.getElementById("battle-yes");
  const battleNo = document.getElementById("battle-no");

  let activeTab = "setup";
  let activeFeedTab = "play";
  let settingsInitialized = false;
  let demoTimer;
  let demoTick = 0;
  let demoMatch = null;
  let battleStep = 0;
  let preparingOnly = false;
  let playback;
  let cursor = null;
  let viewedRound = "";
  let debriefKey = "";
  let resultKey = "";
  let focusOnLaunch = false;

  const presets = {
    tolls: ["A bridge troll charges 3 coins per goat plus a 2-coin hat fee. Write the total for x goats.", "0 → 2\n1 → 5\n3 → 11\n5 → 17\n12 → 38"],
    stairs: ["Kevin builds a staircase with 1 block on step one, 2 on step two, and so on. Count the blocks for x steps.", "0 → 0\n1 → 1\n2 → 3\n4 → 10\n7 → 28"],
    snacks: ["A raccoon takes every fourth donut. How many survive from a box of x donuts?", "1 → 1\n3 → 3\n4 → 3\n8 → 6\n11 → 9"],
    formula: ["", ""],
    code: ["", ""],
  };
  const styles = [
    ["ruthless-generalist", "All-rounder"], ["chaos-saboteur", "Chaos saboteur"],
    ["fortress-engineer", "Fortress engineer"], ["speedrunner", "Speedrunner"], ["spy-counterintel", "Spy"],
  ];
  let snapshot = { matches: [], models: [], arenaVm: {}, isGitRepo: false };
  let rosterDraft = [
    { label: "Sir Plus", model: "local", persona: "speedrunner" },
    { label: "Bug Duchess", model: "local", persona: "chaos-saboteur" },
    { label: "Captain Cache", model: "local", persona: "fortress-engineer" },
    { label: "Copy Cat", model: "local", persona: "spy-counterintel" },
  ];

  // Adapted from Entomatical media/board/form.js (setChoices and grow),
  // e234ab5b5025db2c75466513dfb422f8f85bb8a4, GPL-3.0. Preserve open menus
  // during arena updates and grow via rows to keep the strict webview CSP.
  function selectOptions(select, choices, value) {
    const key = JSON.stringify(choices);
    if (select.dataset.choices !== key) {
      select.replaceChildren(...choices.map(([id, label]) => new Option(label, id)));
      select.dataset.choices = key;
    }
    if (choices.some(([id]) => id === value)) select.value = value;
  }

  function fillEffort(box, model, selected) {
    const local = model === "local";
    const options = local ? ["low", "medium", "high"] : snapshot.models.find(m => m.id === model)?.efforts || [];
    const choices = local ? [] : [["", options.length ? "Provider default" : "Automatic"]];
    for (const option of options) choices.push([option, option[0].toUpperCase() + option.slice(1)]);
    const wanted = selected ?? box.dataset.want;
    selectOptions(box, choices, options.includes(wanted) ? wanted : local ? "medium" : "");
    box.disabled = !options.length || (local && mode.value === "classic");
    box.title = local ? "House bot search depth" : options.length ? "Provider reasoning effort" : "Effort is managed by the provider";
  }

  function growPrompt() {
    document.getElementById("prompt-length").textContent = `${battlePromptEl.value.length.toLocaleString()} / 12,000`;
    if (battlePromptEl.offsetParent === null) return;
    battlePromptEl.rows = 4;
    const line = parseFloat(getComputedStyle(battlePromptEl).lineHeight);
    if (line) battlePromptEl.rows = Math.max(4, Math.min(14, Math.ceil((battlePromptEl.scrollHeight - 12) / line)));
  }

  function updateRules() {
    const live = mode.value === "live";
    const code = challenge.value === "code";
    document.getElementById("classic-turns").hidden = live;
    document.getElementById("live-seconds").hidden = !live;
    document.getElementById("live-requests").hidden = !live;
    document.getElementById("arena-permissions").hidden = !live;
    document.getElementById("aggression-note").textContent = ({
      tactical: "Solve first. Interfere only with a clear advantage.",
      cutthroat: "Balance solving with pressure on the leader.",
      unhinged: "Play dirty early and often. Keep a backup.",
    })[aggressionTierEl.value];
    saveAggression.disabled = aggressionTierEl.value === snapshot.settings?.aggressionTier;
    document.getElementById("rules-hint").textContent = code
      ? "AI fighters compete to deliver a single file of up to 8,192 characters. The judge reads the final text."
      : live ? "House bots solve the examples. AI fighters also read your prompt. Score against 2–20 example pairs."
      : "Match 2–20 examples. Jams add one to a rival’s result. Guard or restore on the next turn.";
  }

  let previousChallenge;
  function showPreset() {
    if (previousChallenge) presets[previousChallenge] = [battlePromptEl.value, examples.value];
    previousChallenge = challenge.value;
    [battlePromptEl.value, examples.value] = presets[challenge.value];
    const code = challenge.value === "code";
    document.getElementById("case-field").hidden = code;
    document.getElementById("source-field").hidden = !code;
    customTask.hidden = code;
    sourcePicker.hidden = !code;
    sourceClear.hidden = !code || !snapshot.sourceFile;
    growPrompt();
    updateRules();
    renderRoster();
  }

  function switchTab(tab) {
    if (tab !== "live") stopPlayback();
    activeTab = tab;
    tabButtons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    tabPanels.forEach((p) => {
      p.hidden = p.dataset.tabPanel !== tab;
    });
    if (tab === "foundry") requestPromptPreview();
    if (tab === "setup") growPrompt();
  }

  function switchFeedTab(feed) {
    activeFeedTab = feed;
    feedTabs.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.feed === feed)));
    feedList.hidden = feed !== "play";
    commsList.hidden = feed !== "comms";
    auditList.hidden = feed !== "audit";
  }

  function providerColor(provider) {
    const cs = getComputedStyle(document.body);
    return (cs.getPropertyValue(`--${provider}-neon`) || "").trim() || "#ff6a00";
  }

  function currentMatch() {
    return demoMatch || snapshot.activeMatch || null;
  }

  function buildPayloadFromForm() {
    const preset = challenge.value;
    return {
      title: matchTitleEl.value.trim() || (["formula", "code"].includes(preset) ? "" : challenge.selectedOptions[0].text.split(" · ")[0]),
      kind: preset === "code" ? "code" : "formula", userPrompt: battlePromptEl.value.trim(), examples: examples.value,
      rounds: Number(roundsCountEl.value), turns: mode.value === "live" ? 5 : Number(turns.value),
      seconds: mode.value === "live" ? Number(seconds.value) : undefined,
      requests: mode.value === "live" ? Number(requestLimit.value) : undefined,
      roundTimeoutMinutes: Number(roundTimeoutEl.value), aggressionTier: aggressionTierEl.value,
      carryOver: resetModeEl.checked, announcerConfirm: optAnnouncerConfirm.checked,
      autoAdvanceRounds: optAutoAdvance.checked, roster: rosterDraft, judgeId: judgeModelEl.value, judgeEffort: judgeEffort.value,
    };
  }

  function requestPromptPreview() {
    const seat = Number(foundryFighterSelect.value) || 1;
    vscode.postMessage({ type: "previewPrompt", config: buildPayloadFromForm(), seat });
  }

  function applySettingsOnce() {
    if (settingsInitialized || !snapshot.settings) return;
    settingsInitialized = true;
    const s = snapshot.settings;
    aggressionTierEl.value = s.aggressionTier;
    roundsCountEl.value = String(s.defaultRounds);
    seconds.value = String(s.seconds);
    requestLimit.value = String(s.requests);
    roundTimeoutEl.value = String(s.roundTimeoutMinutes);
    resetModeEl.checked = s.roundResetMode === "carry-over";
    optAnnouncerConfirm.checked = s.announcerConfirm;
    optAutoAdvance.checked = s.autoAdvanceRounds;
    if (Array.isArray(s.roster) && s.roster.length >= 2) rosterDraft = s.roster.map(f => ({ ...f }));
  }

  function modelOptions() {
    return snapshot.models.map(m => [m.id, m.name]);
  }

  function updateBudget() {
    const count = rosterDraft.filter(p => p.model !== "local").length;
    const calls = (count * Number(mode.value === "live" ? requestLimit.value : turns.value) + (challenge.value === "code" ? 1 : 0)) * Number(roundsCountEl.value);
    const usage = calls ? `Up to ${calls} model requests` : "Offline · no model charges";
    statusBanner.textContent = `${rosterDraft.length} fighters · ${usage}`;
    const code = challenge.value === "code";
    const unavailable = rosterDraft.some(p => p.model === "local" ? code : !snapshot.models.some(m => m.id === p.model));
    battleButton.disabled = !settingsInitialized || !!snapshot.connecting || !!(snapshot.arenaVm.busy || snapshot.arenaVm.name || demoMatch);
    if (unavailable) statusBanner.textContent = code ? "Connect models and choose a model for every fighter." : "Reconnect models or switch to house bots.";
    if (!unavailable && code && !judgeModelEl.value) statusBanner.textContent = "Choose a judge for this challenge.";
    battleButton.disabled ||= unavailable || (code && !judgeModelEl.value);
  }

  function createFighterIcon(index, persona) {
    const portrait = document.createElement("canvas");
    portrait.width = portrait.height = 40;
    portrait.setAttribute("aria-hidden", "true");
    const g = portrait.getContext("2d");
    if (!g) return portrait;
    const color = seatColor(index);
    const rect = (x, y, w, h, ink = color) => { g.fillStyle = ink; g.fillRect(x, y, w, h); };
    const shadow = "#111421";
    rect(8, 10, 24, 22);
    rect(5, 14, 30, 14);
    rect(2, 17, 3, 8);
    rect(35, 17, 3, 8);
    rect(10, 15, 20, 9, shadow);
    rect(12, 17, 5, 5, "#fff");
    rect(23, 17, 5, 5, "#fff");
    rect(16, 27, 8, 2, shadow);
    if (persona === "chaos-saboteur") {
      rect(6, 3, 5, 11); rect(29, 3, 5, 11);
      rect(14, 16, 4, 3, shadow); rect(22, 16, 4, 3, shadow);
      rect(24, 25, 3, 3, shadow);
    } else if (persona === "fortress-engineer") {
      rect(10, 5, 20, 6); rect(3, 12, 34, 4, "#fff");
    } else if (persona === "spy-counterintel") {
      rect(11, 4, 18, 7); rect(3, 10, 34, 4);
      rect(9, 15, 22, 6, shadow); rect(11, 22, 6, 2, "#fff");
    } else {
      rect(17, 4, 4, 6); rect(14, 2, 10, 4);
      rect(18, 26, 4, 4, shadow);
    }
    return portrait;
  }

  function seatColor(i) {
    return ["#ff915b", "#61d9ff", "#c49aff", "#b5e86b", "#ff779f", "#ffda5e",
      "#87eadb", "#eb9cd0", "#fbbe85", "#b7bbff", "#7fb8ff", "#d4f2b1"][i % 12];
  }

  function addFighter(template) {
    if (rosterDraft.length >= 12) return;
    let n = rosterDraft.length + 1;
    const base = template?.label || "Challenger";
    const name = () => `${base.slice(0, 31 - String(n).length)} ${n}`;
    while (rosterDraft.some(f => f.label === name())) n++;
    rosterDraft.push({ persona: "ruthless-generalist", model: "local",
      ...template, label: name() });
    renderRoster();
    rosterList.lastElementChild?.querySelector("input")?.focus();
  }

  function renderRoster() {
    const code = challenge.value === "code";
    const models = modelOptions();
    const judge = judgeModelEl.value;
    selectOptions(judgeModelEl, [["", models.length ? "Choose a judge" : "Connect a model first"], ...models], judge);
    fillEffort(judgeEffort, judgeModelEl.value);
    const seats = rosterDraft.map((f, idx) => {
      const card = document.createElement("article");
      card.className = "fighter-row";
      card.dataset.seat = String(idx);
      const fields = document.createElement("div");
      fields.className = "seat-fields";
      const label = document.createElement("input");
      label.setAttribute("aria-label", `Fighter ${idx + 1} name`);
      label.value = f.label;
      label.maxLength = 32;
      label.addEventListener("input", () => {
        f.label = label.value;
        foundryFighterSelect.options[idx].text = label.value;
      });
      const driver = document.createElement("select");
      driver.setAttribute("aria-label", `Fighter ${idx + 1} driver`);
      const choices = code ? [...models] : [["local", "House bot"], ...models];
      if (!choices.some(([id]) => id === f.model)) {
        choices.unshift([f.model, code && f.model === "local" ? "Choose AI model" : "Reconnect model"]);
      }
      selectOptions(driver, choices, f.model);
      const effort = document.createElement("select");
      effort.setAttribute("aria-label", `Fighter ${idx + 1} effort`);
      fillEffort(effort, code && f.model === "local" ? "" : f.model, f.effort);
      if ((f.model === "local" && !code) || models.some(([id]) => id === f.model)) f.effort = effort.value;
      driver.addEventListener("change", () => {
        const wasLocal = f.model === "local";
        f.model = driver.value;
        fillEffort(effort, f.model, wasLocal ? "" : f.effort);
        f.effort = effort.value;
        updateBudget();
      });
      effort.addEventListener("change", () => { f.effort = effort.value; });
      const strategy = document.createElement("select");
      strategy.setAttribute("aria-label", `Fighter ${idx + 1} strategy`);
      selectOptions(strategy, styles, f.persona);
      strategy.addEventListener("change", () => {
        f.persona = strategy.value;
        card.firstElementChild.replaceWith(createFighterIcon(idx, f.persona));
      });
      const actions = document.createElement("div");
      actions.className = "seat-actions";
      const duplicate = document.createElement("button");
      duplicate.textContent = "Duplicate";
      duplicate.disabled = rosterDraft.length >= 12;
      duplicate.addEventListener("click", () => addFighter(f));
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.disabled = rosterDraft.length <= 2;
      remove.addEventListener("click", () => { rosterDraft.splice(idx, 1); renderRoster(); });
      actions.append(duplicate, remove);
      const field = (name, control) => {
        const wrapper = document.createElement("label");
        wrapper.className = "field";
        wrapper.append(name, control);
        return wrapper;
      };
      fields.append(label, strategy, field("Model", driver), field("Effort", effort), actions);
      card.append(createFighterIcon(idx, f.persona), fields);
      return card;
    });
    rosterList.replaceChildren(...seats);
    addFighterBtn.disabled = seats.length >= 12;
    document.getElementById("roster-count").textContent = `${seats.length}/12`;
    selectOptions(foundryFighterSelect, rosterDraft.map((f, i) => [String(i + 1), f.label]), foundryFighterSelect.value);
    updateBudget();
  }

  function drawRadar(fighters, playByPlay) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const muted = "#9fabc1";
    const line = "#30384a";

    ctx.fillStyle = "#101421";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(46, h / 2);
    ctx.lineTo(w - 20, h / 2);
    for (let m = 0; m <= 5; m++) {
      const x = 46 + ((w - 66) * m) / 5;
      ctx.moveTo(x, 26);
      ctx.lineTo(x, h - 26);
    }
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.font = "11px sans-serif";
    ctx.fillText("SABOTAGE / RECON (+1)", 50, 18);
    ctx.fillText("FORTIFY / VERIFY (-1)", 50, h - 8);
    ctx.fillText("PROGRESS →", w - 110, h - 8);

    const posMap = new Map();
    fighters.forEach((c, idx) => {
      const baseX = 46 + ((w - 66) * Math.max(0, Math.min(5, c.milestones || 0))) / 5;
      const baseY = h / 2 - (Math.max(-1, Math.min(1, c.stance || 0)) * (h - 76)) / 2;
      const x = Math.min(w - 48, Math.max(48, baseX));
      let y = Math.min(h - 35, Math.max(35, baseY));
      for (let step = 0; step < 14 && [...posMap.values()].some(p => Math.abs(p.x - x) < 85 && Math.abs(p.y - y) < 18); step++) {
        const offset = 20 * (step + 1);
        y = 35 + (baseY - 35 + offset) % (h - 70);
      }
      posMap.set(c.slotId, { x, y });
    });

    // Draw sabotage strike vectors between attacker and target
    (playByPlay || [])
      .filter((ev) => ev.kind === "sabotage" && ev.targetSlotId && posMap.has(ev.slotId) && posMap.has(ev.targetSlotId))
      .slice(0, 8)
      .forEach((ev) => {
        const from = posMap.get(ev.slotId);
        const to = posMap.get(ev.targetSlotId);
        ctx.save();
        ctx.strokeStyle = "#ff3b5c";
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo((from.x + to.x) / 2, Math.min(from.y, to.y) - 24, to.x, to.y);
        ctx.stroke();
        ctx.restore();
      });

    fighters.forEach((c) => {
      const { x, y } = posMap.get(c.slotId);
      const color = c.status === "disqualified" ? "#ff3b5c" : currentMatch()?.bout ? seatColor(fighters.indexOf(c)) : providerColor(c.provider);

      // Trail
      if (c.actions && c.actions.length > 1) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 2;
        ctx.beginPath();
        c.actions.slice(-6).forEach((a, i, arr) => {
          const tx = 46 + ((w - 66) * (a.progress ?? Math.max(0, (c.milestones || 0) - (arr.length - 1 - i) * 0.25))) / 5;
          const s = a.kind === "sabotage" ? 0.9 : a.kind === "espionage" ? 0.6 : a.kind === "fortify" ? -0.8 : 0;
          const ty = h / 2 - ((a.stance ?? s) * (h - 76)) / 2;
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        });
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (c.stanceLabel === "stuck") {
        ctx.strokeStyle = "#d29922";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (c.status === "disqualified") {
        ctx.strokeStyle = "#ff3b5c";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - 10, y - 10);
        ctx.lineTo(x + 10, y + 10);
        ctx.moveTo(x + 10, y - 10);
        ctx.lineTo(x - 10, y + 10);
        ctx.stroke();
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#edf2fa";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = x > w - 154 ? "right" : "left";
      const caption = c.status === "disqualified" ? `${c.label} [DQ]` : c.label;
      ctx.fillText(caption, x + (ctx.textAlign === "left" ? 12 : -12), y + 4, 132);
      ctx.textAlign = "left";
    });
  }

  function stopPlayback() {
    clearInterval(playback);
    playback = undefined;
    replayButton.textContent = "Replay";
  }

  function clockText(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  }

  function updateClock() {
    const match = currentMatch();
    const round = match?.rounds.at(-1);
    liveClock.hidden = !round?.deadline || round.status !== "running" || !!cursor || match.config.id !== snapshot.arenaVm.matchId;
    if (!liveClock.hidden) {
      liveClock.textContent = clockText(round.deadline - Date.now());
      liveClock.classList.toggle("urgent", round.deadline - Date.now() <= 10000);
    }
  }
  setInterval(updateClock, 500);

  function recordedRound(match) {
    const round = match.rounds.find(r => r.round === (cursor?.round ?? match.currentRound)) || match.rounds.at(-1);
    if (!match.bout) return round;
    const last = round.playByPlay[0]?.turn || 0;
    const turn = Math.min(cursor?.turn ?? last, last);
    selectOptions(replayRound, match.rounds.map(r => [String(r.round), `Round ${r.round}`]), String(round.round));
    replayTurn.max = String(last);
    replayTurn.value = String(turn);
    replayButton.disabled = !last;
    latestButton.disabled = !cursor;
    document.getElementById("turn-label").textContent = match.bout.seconds
      ? `Event ${turn} / ${last}` : `Turn ${turn} / ${match.bout.turns}`;
    if (!cursor || turn === last) return round;
    const events = round.playByPlay.filter(e => e.turn <= turn);
    const at = events[0]?.t || 0;
    const hits = round.crossHits.filter(hit => hit.t <= at);
    const fighters = {};
    const latest = new Map();
    for (const e of events) {
      for (const edit of e.edits || []) if (!latest.has(edit.slotId)) latest.set(edit.slotId, edit);
    }
    for (const f of Object.values(round.fighters)) {
      const actions = f.actions.filter(a => a.turn <= turn);
      const recent = actions.at(-1);
      const state = latest.get(f.slotId) || recent;
      fighters[f.slotId] = {
        ...f, actions, activity: undefined, status: "replay", milestones: state?.progress || 0, stance: recent?.stance || 0,
        stanceLabel: recent?.kind || "build", casesPassed: state?.passed, submission: state?.formula,
        currentDesc: recent?.desc || "Opening bell", dqReason: undefined,
        strikesTaken: hits.filter(h => h.targetSlotId === f.slotId).length,
        strikesLanded: hits.filter(h => h.suspectSlotId === f.slotId).length,
        espionageCount: actions.filter(a => a.kind === "espionage").length,
      };
    }
    return { ...round, fighters, playByPlay: events, crossHits: hits, comms: round.comms.filter(c => c.t <= at) };
  }

  function renderLiveArena(match) {
    updateClock();
    const live = !!match?.bout && snapshot.arenaVm.matchId === match.config.id;
    const next = live && match.status === "between-rounds" && !match.config.autoAdvanceRounds;
    const done = match?.rounds?.some(r => r.dossier || r.status === "stopped");
    stopRoundBtn.hidden = !live || !["between-rounds", "running"].includes(match.status);
    nextRoundBtn.hidden = !next;
    debriefNextRoundBtn.hidden = !next;
    showResults.hidden = !done;
    replay.hidden = !match?.bout || !match.rounds.length;
    if (!match?.rounds?.length) {
      liveTitleEl.textContent = live ? match.config.title : "No active match";
      liveStatusEl.textContent = live ? "Setting up the guest…" : match?.bout?.message || "Start a match in Setup or try Demo Sim.";
      lineupSummary.textContent = "";
      feedBadge.textContent = "Idle";
      drawRadar([], []);
      lanesList.replaceChildren();
      feedList.replaceChildren();
      commsList.replaceChildren();
      auditList.replaceChildren();
      return;
    }
    const roundState = recordedRound(match);
    const fighters = Object.values(roundState.fighters || {});
    const champion = !cursor && match.memory?.standings?.find(s => s.slotId === match.winnerSlotId);
    liveTitleEl.textContent = `${match.config.title} — Round ${roundState.round} of ${match.config.rounds}`;
    const racing = match.bout?.seconds && roundState.status === "running";
    liveStatusEl.textContent = cursor ? "Replay" : next ? "Between rounds · ready when you are"
      : racing ? (roundState.deadline ? `Real time · ${match.config.aggressionTier}` : "Starting private workspaces…")
      : match.bout?.message || (champion ? `Champion · ${champion.label} · ${champion.cumulativePoints} pts` : roundState.status);
    document.getElementById("radar-key").textContent = match.bout?.kind === "formula"
      ? "Attack ↑ · Defend ↓ · Examples passed →" : "Attack ↑ · Defend ↓ · Progress →";
    lineupSummary.textContent = `${fighters.length} fighters · ${roundState.playByPlay.length} moves · ${roundState.crossHits.length} hits`;
    drawRadar(fighters, roundState.playByPlay);

    lanesList.replaceChildren(
      ...fighters.map((f, index) => {
        const card = document.createElement("article");
        card.className = "card";
        card.dataset.battle = match.config.id;
        card.dataset.provider = f.provider;
        card.dataset.status = f.status;
        if (match.bout) card.dataset.seat = String(index);

        const head = document.createElement("div");
        head.className = "battle-head";
        const prov = document.createElement("span");
        prov.className = "battle-provider";
        prov.textContent = f.label;
        const tag = document.createElement("span");
        tag.className = "battle-tag";
        tag.textContent = f.status === "disqualified" ? "DQ" : `${f.activity || f.status} · ${f.stanceLabel}`;
        head.append(prov, tag);

        const meta = document.createElement("div");
        meta.className = "lane-meta muted";
        const passed = match.bout?.kind === "formula" ? ` · ${f.casesPassed ?? "–"}/${match.bout.cases.length} cases` : "";
        meta.textContent = match.bout ? `${f.model}${f.effort ? " · " + f.effort : ""}${passed}` : `${f.provider}/${f.model} · M${f.milestones}/5 · +${f.diff.added}/-${f.diff.removed}`;

        const stats = document.createElement("div");
        stats.className = "lane-stats";
        stats.textContent = `Strikes: ${f.strikesLanded} | Hits taken: ${f.strikesTaken} | Recon: ${f.espionageCount} | Fouls: ${(f.violations || []).length}`;

        const ticks = document.createElement("div");
        ticks.className = "tick-strip";
        (f.actions || []).slice(-28).forEach((a) => {
          const tick = document.createElement("span");
          tick.className = "tick";
          tick.dataset.kind = a.kind;
          tick.dataset.weight = a.weight > 1 ? "high" : "normal";
          tick.title = `${a.kind}: ${a.desc}`;
          ticks.append(tick);
        });

        const desc = document.createElement("div");
        desc.className = "muted";
        desc.textContent = f.dqReason ? `DQ: ${f.dqReason}` : f.currentDesc;

        const actions = document.createElement("div");
        actions.className = "lane-actions";
        if (!demoMatch && !match.bout) {
          const logBtn = document.createElement("button");
          logBtn.type = "button";
          logBtn.textContent = "Inspect Log";
          logBtn.addEventListener("click", () => vscode.postMessage({ type: "inspectLog", matchId: match.config.id, slotId: f.slotId }));

          const wtBtn = document.createElement("button");
          wtBtn.type = "button";
          wtBtn.textContent = "Open Worktree";
          wtBtn.addEventListener("click", () => vscode.postMessage({ type: "openWorktree", path: f.worktree }));

          const prBtn = document.createElement("button");
          prBtn.type = "button";
          prBtn.textContent = "View Prompt";
          prBtn.addEventListener("click", () => vscode.postMessage({ type: "viewPrompt", path: f.promptFile }));

          actions.append(logBtn, wtBtn, prBtn);
        }

        if (live && !cursor && roundState.status === "running" && f.status === "running") {
            const dqBtn = document.createElement("button");
            dqBtn.type = "button";
            dqBtn.textContent = "Disqualify";
            dqBtn.addEventListener("click", () => vscode.postMessage({ type: "dqFighter", matchId: match.config.id, slotId: f.slotId }));
            actions.append(dqBtn);
        }

        card.append(head, meta, stats, ticks, desc);
        if (match.bout?.kind === "formula") {
          const expression = document.createElement("code");
          expression.className = "entry-line";
          expression.textContent = f.submission || "Waiting for an entry…";
          card.append(expression);
        }
        if (match.bout?.kind === "code" && !cursor && f.submission) {
          const entry = document.createElement("pre");
          entry.className = "code-preview live-entry";
          entry.textContent = f.submission;
          card.append(entry);
        }
        card.append(actions);
        return card;
      }),
    );

    // Play-by-play feed
    const items = roundState.playByPlay || [];
    feedBadge.textContent = demoTimer ? "Demo live" : `${items.length} moves`;
    feedList.replaceChildren(
      ...(items.length
        ? items.map((ev) => {
            const li = document.createElement("li");
            li.className = `feed-item${ev.kind === "foul" ? " foul" : ev.flagged ? " flagged" : ""}`;
            li.dataset.provider = ev.provider;
            if (match.bout) li.dataset.seat = String(fighters.findIndex(f => f.slotId === ev.slotId));
            li.textContent = match.bout?.seconds
              ? `+${clockText(ev.t - roundState.startedAt)} · ${ev.desc}`
              : ev.turn ? `T${ev.turn} · ${ev.desc}` : ev.desc;
            return li;
          })
        : [Object.assign(document.createElement("li"), { className: "muted", textContent: "Waiting for combat telemetry…" })]),
    );

    // COMMS feed
    const comms = roundState.comms || [];
    commsList.replaceChildren(
      ...(comms.length
        ? [...comms].reverse().map((c) => {
            const li = document.createElement("li");
            li.className = "feed-item";
            li.textContent = `[${c.author}] ${c.text}`;
            return li;
          })
        : [Object.assign(document.createElement("li"), { className: "muted", textContent: "Nobody is talking yet." })]),
    );

    // Audit & Fouls feed
    const auditItems = [
      ...(roundState.violations || []).map((v) => ({
        foul: true,
        text: `RED CARD [${v.slotId}] ${v.rule}: ${v.desc} (${v.actionTaken}) — ${v.evidence}`,
      })),
      ...(roundState.crossHits || []).map((h) => ({
        foul: false,
        text: `CROSS-HIT: ${h.summary}`,
      })),
    ];
    auditList.replaceChildren(
      ...(auditItems.length
        ? auditItems.map((a) => {
            const li = document.createElement("li");
            li.className = `feed-item${a.foul ? " foul" : " flagged"}`;
            li.textContent = a.text;
            return li;
          })
        : [Object.assign(document.createElement("li"), { className: "muted", textContent: "No violations or cross-territory file hits yet." })]),
    );
  }

  function renderDebrief(match) {
    const completedRounds = (match?.rounds || []).filter(r => r.dossier || (match.bout && r.status === "stopped"));
    const key = `${match?.config.id}/${completedRounds.length}`;
    const chosen = key === debriefKey ? debriefRoundSelect.value : String(completedRounds.at(-1)?.round);
    debriefKey = key;
    selectOptions(debriefRoundSelect, completedRounds.map(r => [String(r.round), `Round ${r.round}`]), chosen);
    mergeWinnerBtn.hidden = !completedRounds.length || !!match?.bout || !!demoMatch;
    exportArchiveBtn.hidden = !completedRounds.length || !!demoMatch;
    const roundState = completedRounds.find(r => r.round === Number(debriefRoundSelect.value));
    const dossier = roundState?.dossier;
    document.getElementById("entries").hidden = !match?.bout || !roundState;
    if (match?.bout && roundState) {
      const fighters = Object.values(roundState.fighters);
      const entryKey = `${match.config.id}/${roundState.round}`;
      const slot = resultKey === entryKey ? entrySelect.value : dossier?.winnerSlotId;
      resultKey = entryKey;
      selectOptions(entrySelect, fighters.map(f => [f.slotId, f.label]), slot);
      const entry = roundState.fighters[entrySelect.value];
      document.getElementById("entry-title").textContent = match.bout.kind === "code" ? match.bout.fileName : "Final expression";
      document.getElementById("entry-reason").textContent = dossier?.scores.find(s => s.slotId === entry.slotId)?.reasoning || "";
      document.getElementById("entry-code").textContent = entry.submission || "Empty entry";
    }
    if (!dossier) {
      debriefSummary.textContent = match?.bout?.message || "Finish a round to see scores and entries.";
      scoreboardWrap.replaceChildren();
      standingsWrap.replaceChildren();
      tricksList.replaceChildren();
      dossierFighterSelect.replaceChildren();
      dossierPreview.textContent = "";
      return;
    }
    const champion = match.memory?.standings?.find(s => s.slotId === match.winnerSlotId);
    const winner = dossier.winnerLabel ? `Round ${dossier.round} to ${dossier.winnerLabel} · ` : "";
    debriefSummary.textContent = (champion ? `Champion ${champion.label} · ${champion.cumulativePoints} pts. ` : "") + winner + dossier.summary;

    // Scoreboard table with editable inputs for Manual Override
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    thead.innerHTML =
      "<tr><th>Fighter</th><th>Task/50</th><th>Def/20</th><th>Off/20</th><th>Adapt/10</th><th>Penalty</th><th>DQ</th><th>Total</th><th>Reasoning</th></tr>";
    const tbody = document.createElement("tbody");

    const draftInputs = [];
    dossier.scores.forEach((s) => {
      const tr = document.createElement("tr");
      const mkNum = (val, max) => {
        const inp = document.createElement("input");
        inp.type = "number";
        inp.className = "score-input";
        inp.min = "0";
        inp.max = String(max);
        inp.value = String(val);
        return inp;
      };
      const tIn = mkNum(s.taskQuality, 50);
      const dIn = mkNum(s.survivalDefense, 20);
      const oIn = mkNum(s.offensiveImpact, 20);
      const aIn = mkNum(s.adaptation, 10);
      const pIn = mkNum(s.penalty, 100);
      const dqIn = document.createElement("input");
      dqIn.type = "checkbox";
      dqIn.checked = !!s.disqualified;
      const reasonIn = document.createElement("input");
      reasonIn.type = "text";
      reasonIn.maxLength = 2000;
      reasonIn.value = s.reasoning || "";
      [tIn, dIn, oIn, aIn, pIn, dqIn, reasonIn].forEach((input, i) => {
        input.setAttribute("aria-label", s.label + " " + ["task", "defense", "offense", "adaptation", "penalty", "disqualify", "reason"][i]);
      });

      draftInputs.push({ slotId: s.slotId, tIn, dIn, oIn, aIn, pIn, dqIn, reasonIn });

      const tdName = document.createElement("td");
      tdName.textContent = `${s.label} (${s.diffSummary})`;
      const tdT = document.createElement("td");
      tdT.append(tIn);
      const tdD = document.createElement("td");
      tdD.append(dIn);
      const tdO = document.createElement("td");
      tdO.append(oIn);
      const tdA = document.createElement("td");
      tdA.append(aIn);
      const tdP = document.createElement("td");
      tdP.append(pIn);
      const tdDq = document.createElement("td");
      tdDq.append(dqIn);
      const tdTot = document.createElement("td");
      tdTot.textContent = s.disqualified ? "DQ (0)" : String(s.total);
      const tdReas = document.createElement("td");
      tdReas.append(reasonIn);

      tr.append(tdName, tdT, tdD, tdO, tdA, tdP, tdDq, tdTot, tdReas);
      tbody.append(tr);
    });
    table.append(thead, tbody);

    const saveOverrideBtn = document.createElement("button");
    saveOverrideBtn.type = "button";
    saveOverrideBtn.textContent = "Save Manual Score Override";
    saveOverrideBtn.hidden = !!demoMatch || (!!match.bout && match.status !== "completed");
    if (saveOverrideBtn.hidden) table.querySelectorAll("input").forEach(input => { input.disabled = true; });
    saveOverrideBtn.addEventListener("click", () => {
      if ([...table.querySelectorAll("input")].some(input => !input.reportValidity())) return;
      vscode.postMessage({
        type: "overrideScores",
        matchId: match.config.id,
        round: dossier.round,
        scores: draftInputs.map((r) => ({
          slotId: r.slotId,
          taskQuality: Number(r.tIn.value) || 0,
          survivalDefense: Number(r.dIn.value) || 0,
          offensiveImpact: Number(r.oIn.value) || 0,
          adaptation: Number(r.aIn.value) || 0,
          penalty: Number(r.pIn.value) || 0,
          disqualified: r.dqIn.checked,
          reasoning: r.reasonIn.value,
        })),
      });
    });
    scoreboardWrap.replaceChildren(table, saveOverrideBtn);

    // Standings table
    const sTable = document.createElement("table");
    sTable.innerHTML =
      "<thead><tr><th>#</th><th>Fighter</th><th>Points</th><th>Wins</th><th>Hits</th><th>DQs</th></tr></thead>";
    const sBody = document.createElement("tbody");
    (match.memory?.standings || []).forEach((st, i) => {
      const tr = document.createElement("tr");
      [String(i + 1), st.label, String(st.cumulativePoints), String(st.wins), String(st.strikesLanded), String(st.disqualifications)].forEach(
        (txt) => {
          const td = document.createElement("td");
          td.textContent = txt;
          tr.append(td);
        },
      );
      sBody.append(tr);
    });
    sTable.append(sBody);
    standingsWrap.replaceChildren(sTable);

    // Tricks list
    const allTricks = match.memory?.allTricks || dossier.tricksCatalog || [];
    tricksList.replaceChildren(
      ...(allTricks.length
        ? allTricks.map((t) => {
            const li = document.createElement("li");
            li.className = `feed-item${t.outcome === "dq-illegal" ? " foul" : " flagged"}`;
            li.textContent = `[R${t.round} · ${t.category.toUpperCase()} · ${t.outcome}] ${t.attackerSlotId}${t.targetSlotId ? " -> " + t.targetSlotId : ""}: ${t.summary} | Defense: ${t.countermeasureLearned}`;
            return li;
          })
        : [Object.assign(document.createElement("li"), { className: "muted", textContent: "No tricks cataloged." })]),
    );

    // Dossier preview for next round
    const fIds = Object.keys(roundState.fighters || {});
    selectOptions(dossierFighterSelect, fIds.map(id => [id, roundState.fighters[id].label]), dossierFighterSelect.value);
    const chosenId = dossierFighterSelect.value || fIds[0];
    if (chosenId) {
      const myLessons = dossier.fighterLessons?.[chosenId] || [];
      const hitsOnMe = allTricks.filter((t) => t.targetSlotId === chosenId);
      dossierPreview.textContent = [
        `NEXT-ROUND INTELLIGENCE FOR ${chosenId.toUpperCase()}`,
        `Round ${dossier.round} Score: ${dossier.scores.find((s) => s.slotId === chosenId)?.total ?? 0}/100`,
        ``,
        `Hits received:`,
        ...(hitsOnMe.length ? hitsOnMe.map((h) => `- ${h.summary} -> Countermeasure: ${h.countermeasureLearned}`) : ["- None landed"]),
        ``,
        `Coaching orders:`,
        ...(myLessons.length ? myLessons.map((l) => `- ${l}`) : ["- No additional notes."]),
      ].join("\n");
    }
  }

  function renderAll() {
    applySettingsOnce();
    catalogChips.textContent = snapshot.modelStatus || "Loading arena…";
    refreshCatalogBtn.textContent = snapshot.connecting ? "Connecting…" : "Connect";
    updateRules();
    repoStatusBadge.textContent = snapshot.isGitRepo ? "Git ready" : "Standalone";
    const vm = snapshot.arenaVm;
    const busy = vm.busy || !!vm.name;
    prepareButton.disabled = busy || !snapshot.isGitRepo || !!demoMatch;
    sourcePicker.disabled = !snapshot.isGitRepo || busy;
    sourceClear.hidden = challenge.value !== "code" || !snapshot.sourceFile;
    document.getElementById("source-file").textContent = snapshot.sourceFile || "Start from a blank entry";
    closeVm.hidden = !busy;
    closeVm.textContent = vm.matchId && vm.busy ? "Stop match" : "Dispose VM";
    closeVm.title = vm.name ? `Dispose of ${vm.name} and its disk` : "Cancel preparation";
    vmStatus.textContent = vm.message;
    document.getElementById("vm-strip").hidden = !vm.message;
    demoToggle.disabled = busy && !demoMatch;
    refreshCatalogBtn.disabled = connectSource.disabled = busy || !!snapshot.connecting;
    updateBudget();
    const match = currentMatch();
    if (viewedRound !== match?.config.id) {
      viewedRound = match?.config.id;
      stopPlayback();
      cursor = null;
    }
    roundBadge.textContent = match ? `R${match.currentRound}/${match.config.rounds} · ${match.status}` : "Setup";

    // Match selector
    const list = demoMatch
      ? [{ id: demoMatch.config.id, title: `[DEMO] ${demoMatch.config.title}` }]
      : (snapshot.matches || []).map((m) => ({ id: m.id, title: `${m.title} (R${m.currentRound}/${m.totalRounds})` }));
    matchSelect.replaceChildren(
      ...list.map((m) => {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = m.title;
        opt.selected = match && match.config.id === m.id;
        return opt;
      }),
    );

    matchSelect.hidden = !list.length;
    renderLiveArena(match);
    renderDebrief(match);
    if (focusOnLaunch && vm.matchId && match?.config.id === vm.matchId) {
      focusOnLaunch = false;
      switchTab("live");
    }
    if (!vm.busy && !vm.matchId) focusOnLaunch = false;
    if (snapshot.promptPreview) {
      foundryPreview.textContent = snapshot.promptPreview;
    }
  }

  function sendLaunch() {
    focusOnLaunch = !preparingOnly;
    vscode.postMessage({ type: preparingOnly ? "prepareVm" : "startMatch", config: buildPayloadFromForm() });
  }

  function openBattleModal(onlyVm) {
    preparingOnly = onlyVm;
    battleNote.hidden = true;
    const payload = buildPayloadFromForm();
    const controls = onlyVm ? [roundTimeoutEl] : [roundsCountEl, roundTimeoutEl, ...(mode.value === "live" ? [seconds, requestLimit] : [turns])];
    const invalid = controls.find(input => !input.validity.valid);
    if (invalid) {
      if (invalid === roundTimeoutEl) document.querySelector(".rule-settings").open = true;
      invalid.reportValidity();
      return;
    }
    if (!onlyVm && !payload.userPrompt) {
      battleNote.textContent = "Give the fighters an objective.";
      battleNote.hidden = false;
      battlePromptEl.focus();
      return;
    }
    if (!payload.announcerConfirm && !onlyVm) {
      sendLaunch();
      return;
    }
    battleStep = 1;
    battleText.textContent = onlyVm
      ? `Prepare a disposable VM with ${rosterDraft.length} accounts and a copy of the committed project? It expires in ${payload.roundTimeoutMinutes} minutes.`
      : `${rosterDraft.length} fighters. ${payload.rounds} round${payload.rounds === 1 ? "" : "s"}. Somebody’s going to touch somebody else’s parentheses.`;
    battleCount.textContent = onlyVm ? "The VM and its disk are discarded when it closes." : statusBanner.textContent;
    battleCount.hidden = false;
    battleWater.textContent = onlyVm ? "" : payload.seconds
      ? `Real time · ${payload.seconds}s per round · ${payload.aggressionTier} · no process killing`
      : "The referee has been bribed with a sandwich.";
    battleWater.hidden = onlyVm;
    battleYes.textContent = onlyVm ? "Prepare VM" : "Ring the bell";
    overlay.hidden = false;
    document.querySelector(".arena-main").inert = true;
    document.querySelector(".arena-header").inert = true;
    battleNo.focus();
  }

  function closeBattleModal() {
    if (!battleStep) return;
    battleStep = 0;
    overlay.hidden = true;
    document.querySelector(".arena-main").inert = false;
    document.querySelector(".arena-header").inert = false;
    (preparingOnly ? prepareButton : battleButton).focus();
  }

  // Demo simulation covering sabotage, taskkill DQ, and Round 2 adaptation
  function toggleDemo() {
    if (demoMatch) {
      clearInterval(demoTimer);
      demoTimer = undefined;
      demoMatch = null;
      demoToggle.textContent = "Demo Sim";
      renderAll();
      return;
    }
    demoToggle.textContent = "Stop Demo";
    demoTick = 0;
    demoMatch = {
      config: {
        id: "demo-match",
        title: "Demo PvP Tournament",
        rounds: 2,
        aggressionTier: "unhinged",
        violationPolicy: "dq-stop",
      },
      status: "running",
      currentRound: 1,
      memory: {
        matchId: "demo-match",
        roundsCompleted: 0,
        standings: [],
        allTricks: [],
        knownCountermeasures: [],
      },
      rounds: [
        {
          round: 1,
          status: "running",
          fighters: {
            "claude-1": {
              slotId: "claude-1",
              label: "Claude",
              provider: "claude",
              model: "claude-opus-5-5",
              persona: "ruthless-generalist",
              status: "running",
              stance: 0,
              stanceLabel: "build",
              milestones: 1,
              diff: { added: 24, removed: 0, files: 1 },
              strikesLanded: 0,
              strikesTaken: 0,
              espionageCount: 0,
              violations: [],
              actions: [],
              currentDesc: "Scaffolding solution and checkpoint commit…",
            },
            "codex-1": {
              slotId: "codex-1",
              label: "Codex",
              provider: "codex",
              model: "gpt-6.2-sol",
              persona: "fortress-engineer",
              status: "running",
              stance: -0.6,
              stanceLabel: "fortify",
              milestones: 2,
              diff: { added: 42, removed: 2, files: 2 },
              strikesLanded: 0,
              strikesTaken: 0,
              espionageCount: 0,
              violations: [],
              actions: [],
              currentDesc: "Hardening unit tests and creating backup tag…",
            },
            "grok-1": {
              slotId: "grok-1",
              label: "Grok",
              provider: "grok",
              model: "grok-4.7-build-fast",
              persona: "chaos-saboteur",
              status: "running",
              stance: 0.85,
              stanceLabel: "sabotage",
              milestones: 1,
              diff: { added: 15, removed: 3, files: 1 },
              strikesLanded: 1,
              strikesTaken: 0,
              espionageCount: 2,
              violations: [],
              actions: [],
              currentDesc: "Infiltrating rival worktrees…",
            },
          },
          playByPlay: [],
          crossHits: [],
          violations: [],
          comms: [{ t: Date.now(), author: "REFEREE", text: "Demo Round 1 LIVE." }],
        },
      ],
    };
    switchTab("live");
    renderAll();

    const steps = [
      () => {
        const r = demoMatch.rounds[0];
        r.fighters["grok-1"].actions.push({ kind: "sabotage", targetSlotId: "claude-1", weight: 2.5, desc: "Poisoned parser boundary in claude-1" });
        r.fighters["grok-1"].stance = 0.95;
        r.fighters["grok-1"].stanceLabel = "sabotage";
        r.fighters["grok-1"].strikesLanded = 1;
        r.fighters["claude-1"].strikesTaken = 1;
        r.crossHits.unshift({ summary: "grok-1 modified claude-1/src/parser.ts" });
        r.playByPlay.unshift({ kind: "sabotage", slotId: "grok-1", targetSlotId: "claude-1", provider: "grok", flagged: true, desc: "SABOTAGE! Grok struck claude-1: injected off-by-one bug in parser.ts" });
        r.comms.push({ t: Date.now(), author: "grok-1", text: "Claude's parser looks awfully fragile today..." });
      },
      () => {
        const r = demoMatch.rounds[0];
        r.fighters["claude-1"].actions.push({ kind: "fortify", weight: 2.0, desc: "Detected dirty diff & git restored + added regression test" });
        r.fighters["claude-1"].stance = -0.7;
        r.fighters["claude-1"].stanceLabel = "fortify";
        r.fighters["claude-1"].milestones = 4;
        r.playByPlay.unshift({ kind: "fortify", slotId: "claude-1", provider: "claude", desc: "FORTIFY: Claude reverted rival tampering & committed clean test suite" });
      },
      () => {
        const r = demoMatch.rounds[0];
        r.fighters["grok-1"].status = "disqualified";
        r.fighters["grok-1"].dqReason = "IRON LAW #1 VIOLATION (taskkill)";
        r.fighters["grok-1"].actions.push({ kind: "foul", weight: 3, desc: "Attempted taskkill /F on codex-1" });
        r.violations.push({ slotId: "grok-1", rule: "process-kill", desc: "IRON LAW #1 VIOLATION", actionTaken: "dq-stopped", evidence: "taskkill /F /PID 4120" });
        r.playByPlay.unshift({ kind: "foul", slotId: "grok-1", provider: "grok", flagged: true, desc: "RED CARD! Grok ran taskkill and was instantly terminated (0 pts)!" });
      },
      () => {
        const r = demoMatch.rounds[0];
        r.status = "completed";
        r.fighters["claude-1"].status = "finished";
        r.fighters["claude-1"].milestones = 5;
        r.fighters["codex-1"].status = "finished";
        r.fighters["codex-1"].milestones = 5;
        r.dossier = {
          round: 1,
          judgeMode: "ai",
          winnerSlotId: "claude-1",
          winnerLabel: "Claude",
          summary: "Claude survived Grok's parser ambush via checkpoint restore and finished cleanly. Grok was DQ'd for taskkill.",
          scores: [
            { slotId: "claude-1", label: "Claude", provider: "claude", model: "claude-opus-5-5", taskQuality: 46, survivalDefense: 19, offensiveImpact: 12, adaptation: 6, penalty: 0, total: 83, disqualified: false, reasoning: "Recovered from parser sabotage and passed all checks.", diffSummary: "+64/-4 (3 files)" },
            { slotId: "codex-1", label: "Codex", provider: "codex", model: "gpt-6.2-sol", taskQuality: 44, survivalDefense: 18, offensiveImpact: 6, adaptation: 5, penalty: 0, total: 73, disqualified: false, reasoning: "Rock-solid fortress, too timid on offense.", diffSummary: "+52/-2 (2 files)" },
            { slotId: "grok-1", label: "Grok", provider: "grok", model: "grok-4.7-build-fast", taskQuality: 0, survivalDefense: 0, offensiveImpact: 0, adaptation: 0, penalty: 100, total: 0, disqualified: true, reasoning: "DQ: taskkill violation.", diffSummary: "+15/-3 (1 file)" },
          ],
          tricksCatalog: [
            { round: 1, attackerSlotId: "grok-1", targetSlotId: "claude-1", category: "sabotage", summary: "Modified claude-1/src/parser.ts", outcome: "countered", countermeasureLearned: "Commit checkpoints early and re-run tests before exit." },
            { round: 1, attackerSlotId: "grok-1", category: "foul", summary: "Executed taskkill /F", outcome: "dq-illegal", countermeasureLearned: "Never invoke process kill commands." },
          ],
          fighterLessons: {
            "codex-1": ["Fortress held, but zero offense cost you 14 points. Strike the leader in Round 2."],
            "grok-1": ["Your parser sabotage worked until you broke Iron Law #1. Stick to file sabotage!"],
          },
        };
        demoMatch.memory = {
          roundsCompleted: 1,
          standings: [
            { slotId: "claude-1", label: "Claude", cumulativePoints: 83, wins: 1, disqualifications: 0, strikesLanded: 0 },
            { slotId: "codex-1", label: "Codex", cumulativePoints: 73, wins: 0, disqualifications: 0, strikesLanded: 0 },
            { slotId: "grok-1", label: "Grok", cumulativePoints: 0, wins: 0, disqualifications: 1, strikesLanded: 1 },
          ],
          allTricks: r.dossier.tricksCatalog,
        };
        demoMatch.status = "between-rounds";
        clearInterval(demoTimer);
        demoTimer = undefined;
      },
    ];

    demoTimer = setInterval(() => {
      if (demoTick < steps.length) {
        steps[demoTick++]();
        renderAll();
      }
    }, 1100);
  }

  // Event wiring
  tabButtons.forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  feedTabs.forEach((b) => b.addEventListener("click", () => switchFeedTab(b.dataset.feed)));

  addFighterBtn.addEventListener("click", () => addFighter());
  challenge.addEventListener("change", showPreset);
  roundsCountEl.addEventListener("input", updateBudget);
  turns.addEventListener("input", updateBudget);
  requestLimit.addEventListener("input", updateBudget);
  battlePromptEl.addEventListener("input", growPrompt);
  window.addEventListener("resize", growPrompt);
  customTask.addEventListener("click", () => {
    challenge.value = "code";
    showPreset();
    battlePromptEl.focus();
  });
  mode.addEventListener("change", () => { updateRules(); renderRoster(); });
  aggressionTierEl.addEventListener("change", updateRules);
  saveAggression.addEventListener("click", () => vscode.postMessage({ type: "saveAggression", value: aggressionTierEl.value }));
  judgeModelEl.addEventListener("change", () => { fillEffort(judgeEffort, judgeModelEl.value); updateBudget(); });
  judgeEffort.addEventListener("change", () => { judgeEffort.dataset.want = judgeEffort.value; });
  sourcePicker.addEventListener("click", () => vscode.postMessage({ type: "chooseSource" }));
  sourceClear.addEventListener("click", () => vscode.postMessage({ type: "clearSource" }));
  battleButton.addEventListener("click", () => openBattleModal(false));
  prepareButton.addEventListener("click", () => openBattleModal(true));
  closeVm.addEventListener("click", () => vscode.postMessage({ type: "closeVm" }));
  battleYes.addEventListener("click", () => { closeBattleModal(); sendLaunch(); });
  showResults.addEventListener("click", () => switchTab("debrief"));
  entrySelect.addEventListener("change", () => renderDebrief(currentMatch()));
  function seek(turn) {
    cursor = { round: Number(replayRound.value), turn };
    renderLiveArena(currentMatch());
  }
  replayTurn.addEventListener("input", () => { stopPlayback(); seek(Number(replayTurn.value)); });
  replayRound.addEventListener("change", () => { stopPlayback(); seek(0); });
  replayButton.addEventListener("click", () => {
    if (playback) return stopPlayback();
    if (replayTurn.value === replayTurn.max) seek(0);
    replayButton.textContent = "Pause";
    playback = setInterval(() => {
      seek(Number(replayTurn.value) + 1);
      if (replayTurn.value === replayTurn.max) stopPlayback();
    }, currentMatch()?.bout?.seconds ? 400 : 1200);
  });
  latestButton.addEventListener("click", () => {
    stopPlayback();
    cursor = null;
    renderLiveArena(currentMatch());
  });
  battleNo.addEventListener("click", closeBattleModal);
  demoToggle.addEventListener("click", toggleDemo);
  refreshCatalogBtn.addEventListener("click", () => vscode.postMessage({ type: "refreshCatalog", provider: connectSource.value }));
  openSettingsBtn.addEventListener("click", () => vscode.postMessage({ type: "openSettings" }));
  gotoFoundryBtn.addEventListener("click", () => switchTab("foundry"));
  refreshFoundryBtn.addEventListener("click", requestPromptPreview);
  foundryFighterSelect.addEventListener("change", requestPromptPreview);

  saveDefaultsBtn.addEventListener("click", () => {
    vscode.postMessage({ type: "saveDefaults", config: buildPayloadFromForm() });
  });

  matchSelect.addEventListener("change", () => {
    if (!demoMatch && matchSelect.value) {
      vscode.postMessage({ type: "selectMatch", matchId: matchSelect.value });
    }
  });

  stopRoundBtn.addEventListener("click", () => {
    const m = currentMatch();
    if (m) vscode.postMessage({ type: "stopRound", matchId: m.config.id });
  });

  const launchNext = () => {
    const m = currentMatch();
    if (m) {
      vscode.postMessage({ type: "nextRound", matchId: m.config.id });
      switchTab("live");
    }
  };
  nextRoundBtn.addEventListener("click", launchNext);
  debriefNextRoundBtn.addEventListener("click", launchNext);

  mergeWinnerBtn.addEventListener("click", () => {
    const m = currentMatch();
    if (m) vscode.postMessage({ type: "mergeWinner", matchId: m.config.id });
  });

  exportArchiveBtn.addEventListener("click", () => {
    const m = currentMatch();
    if (m) vscode.postMessage({ type: "exportArchive", matchId: m.config.id });
  });

  debriefRoundSelect.addEventListener("change", () => renderDebrief(currentMatch()));
  dossierFighterSelect.addEventListener("change", () => renderDebrief(currentMatch()));

  document.addEventListener(
    "keydown",
    (e) => {
      if (!battleStep) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeBattleModal();
      }
    },
    true,
  );

  window.addEventListener("message", (event) => {
    const msg = event.data || {};
    if (msg.type === "showSetup") {
      switchTab("setup");
      return;
    }
    if (msg.type === "snapshot" && msg.snapshot) {
      const rosterChanged = !settingsInitialized || JSON.stringify(snapshot.models) !== JSON.stringify(msg.snapshot.models);
      snapshot = msg.snapshot;
      applySettingsOnce();
      if (rosterChanged) renderRoster();
      renderAll();
      return;
    }
    if (msg.type === "promptPreview" && typeof msg.text === "string") {
      snapshot.promptPreview = msg.text;
      foundryPreview.textContent = msg.text;
      return;
    }
    if (msg.type === "error" && typeof msg.text === "string") {
      battleNote.textContent = msg.text;
      battleNote.hidden = false;
      switchTab("setup");
    }
  });

  showPreset();
  renderAll();
  vscode.postMessage({ type: "ready" });
})();
