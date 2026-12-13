// Battle Royale Arena Webview Client
// Handles Roster Builder, Live Stance Radar + strike vectors, COMMS/Audit feeds,
// Debrief Scoreboard + Manual Overrides, Learning Dossiers, Prompt Foundry, and offline replays.
(function () {
  "use strict";

  const standalone = typeof acquireVsCodeApi !== "function";
  const vscode = standalone ? { postMessage() {} } : acquireVsCodeApi();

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
  const broadcast = document.getElementById("broadcast");
  const editReview = document.getElementById("edit-review");
  const reviewSeat = document.getElementById("review-seat");
  const speed = document.getElementById("replay-speed");
  const prevEvent = document.getElementById("prev-event");
  const nextEvent = document.getElementById("next-event");
  const prevHighlight = document.getElementById("prev-highlight");
  const nextHighlight = document.getElementById("next-highlight");
  const openEntry = document.getElementById("open-entry");
  const rematch = document.getElementById("rematch");
  const playExhibition = document.getElementById("play-exhibition");
  let highlightTurns = [];
  let demoMatch = null;
  let battleStep = 0;
  let preparingOnly = false;
  let playback;
  let cursor = null;
  let viewedRound = "";
  let debriefKey = "";
  let resultKey = "";
  let scoreKey = "";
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
  let revisionCache = { id: "", list: [] };  let rosterDraft = [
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
    if (tab === "live") renderLiveArena(currentMatch());
    if (tab === "debrief") renderDebrief(currentMatch());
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
    const calls = (count * Number(mode.value === "live" ? requestLimit.value : turns.value) + (challenge.value === "code" && judgeModelEl.value !== "manual" ? 1 : 0)) * Number(roundsCountEl.value);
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
    selectOptions(judgeModelEl, [["", "Choose a judge"], ["manual", "I’ll judge · no API call"], ...models], judge);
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

    const px = progress => 48 + ((w - 96) * Math.max(0, Math.min(5, progress))) / 5;
    const py = stance => h / 2 - Math.max(-1, Math.min(1, stance)) * (h - 92) / 2;
    if (radarBackdrop?.width !== w || radarBackdrop.height !== h) radarBackdrop = drawBackdrop(w, h, px);
    ctx.drawImage(radarBackdrop, 0, 0);
    drawFighters(ctx, w, h, px, py, fighters, playByPlay);
  }

  // The grid, gradient and axis labels never change for a canvas size.
  let radarBackdrop;
  function drawBackdrop(w, h, px) {
    const backdrop = document.createElement("canvas");
    backdrop.width = w;
    backdrop.height = h;
    const ctx = backdrop.getContext("2d");
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#241b2a");
    sky.addColorStop(.5, "#101624");
    sky.addColorStop(1, "#112739");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#334056";
    for (let x = 0; x < w; x += 16) {
      for (let y = 0; y < h; y += 16) ctx.fillRect(x, y, 1, 1);
    }
    ctx.strokeStyle = "#ffffff17";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let m = 0; m <= 5; m++) {
      ctx.moveTo(px(m), 26);
      ctx.lineTo(px(m), h - 26);
    }
    for (const radius of [60, 120, 180, 240]) {
      ctx.moveTo(w / 2 + radius, h / 2);
      ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.strokeStyle = "#65728b";
    ctx.beginPath();
    ctx.moveTo(24, h / 2);
    ctx.lineTo(w - 24, h / 2);
    ctx.stroke();
    ctx.font = "bold 11px Consolas, monospace";
    ctx.fillStyle = "#ff9fb0";
    ctx.fillText("↑  ATTACK", 16, 18);
    ctx.fillStyle = "#69d9ff";
    ctx.fillText("↓  DEFEND", 16, h - 10);
    ctx.fillStyle = "#b8c3dd";
    ctx.fillText("PROGRESS  →", w - 92, h - 10);
    return backdrop;
  }

  const portraits = new Map();
  function portrait(index, persona) {
    const key = `${index}:${persona}`;
    if (!portraits.has(key)) portraits.set(key, createFighterIcon(index, persona));
    return portraits.get(key);
  }

  function drawFighters(ctx, w, h, px, py, fighters, playByPlay) {
    const posMap = new Map();
    fighters.forEach((c) => {
      const x = px(c.milestones || 0);
      const anchor = py(c.stance || 0);
      // Choose the nearest available lane, including the half-step lanes
      // when the field is crowded at one progress level.
      const free = y => [...posMap.values()].every(p => Math.abs(p.x - x) > 100 || Math.abs(p.y - y) >= 23);
      const lanes = Array.from({ length: 12 }, (_, i) => 37 + i * 24);
      const y = free(anchor) ? anchor : lanes.filter(free).sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor))[0] ?? anchor;
      posMap.set(c.slotId, { x, y });
    });

    // All targets of a single action get a vector. Fade old strikes.
    const shots = playByPlay.filter(e => e.kind === "sabotage" && e.flagged && e.targetSlotId).slice(0, 5).reverse();
    for (const ev of shots) {
      const targets = ev.edits?.filter(edit => edit.slotId !== ev.slotId).map(edit => edit.slotId);
      const from = posMap.get(ev.slotId);
      for (const slot of targets?.length ? targets : [ev.targetSlotId]) {
        const to = posMap.get(slot);
        if (!from || !to) continue;
        const hot = ev.turn === playByPlay[0]?.turn;
        const midX = (from.x + to.x) / 2 + (Math.abs(from.x - to.x) < 80 ? (from.x > w / 2 ? -115 : 115) : 0);
        const midY = Math.max(4, Math.min(from.y, to.y) - 54);
        const angle = Math.atan2(to.y - midY, to.x - midX);
        ctx.save();
        ctx.strokeStyle = ctx.fillStyle = "#ff657d";
        ctx.globalAlpha = hot ? 1 : .38;
        ctx.lineWidth = hot ? 3 : 1.5;
        if (!hot) ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(midX, midY, to.x, to.y);
        ctx.stroke();
        ctx.translate(to.x, to.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(-24, -6);
        ctx.lineTo(-24, 6);
        ctx.fill();
        ctx.restore();
      }
    }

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
          const tx = px(a.progress ?? (c.milestones || 0) - (arr.length - 1 - i) * 0.25);
          const s = a.kind === "sabotage" ? 0.9 : a.kind === "espionage" ? 0.6 : a.kind === "fortify" ? -0.8 : 0;
          const ty = py(a.stance ?? s);
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        });
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      const last = playByPlay[0];
      const targeted = last?.flagged && (last.targetSlotId === c.slotId || last.edits?.some(edit => edit.slotId === c.slotId && c.slotId !== last.slotId));
      if (targeted || last?.slotId === c.slotId) {
        ctx.strokeStyle = targeted ? "#ff657d" : color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(portrait(fighters.indexOf(c), c.persona), x - 13, y - 13, 26, 26);
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = x > w - 155 ? "right" : "left";
      const caption = c.status === "disqualified" ? `${c.label} [DQ]` : c.label;
      const labelX = x + (ctx.textAlign === "left" ? 21 : -21);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#101523";
      ctx.strokeText(caption, labelX, y + 4, 135);
      ctx.fillStyle = color;
      ctx.fillText(caption, labelX, y + 4, 135);
      ctx.textAlign = "left";
    });
  }

  function stopPlayback() {
    clearTimeout(playback);
    playback = undefined;
    replayButton.textContent = cursor && replayTurn.value !== replayTurn.max ? "Play" : "Replay";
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
  if (!standalone) setInterval(updateClock, 500);

  // Events are newest first. In a live race the author and the owner of a
  // changed entry can differ. Older tapes only kept an actor's own formula.
  function entryAt(match, round, slot, through) {
    for (const e of round.playByPlay) {
      if (e.turn > through) continue;
      const change = e.edits?.find(edit => edit.slotId === slot);
      if (change) return { ...change, text: change.formula ?? match.bout.revisions?.[change.revision] };
      if (!round.opening && e.slotId === slot && e.formula !== undefined) return { ...e, text: e.formula };
      if (!round.opening && match.bout.seconds && e.targetSlotId === slot) return {};
    }
    return round.opening?.[slot] || {};
  }

  function recordedRound(match) {
    const round = match.rounds.find(r => r.round === (cursor?.round ?? match.currentRound)) || match.rounds.at(-1);
    if (!match.bout) return round;
    const last = round.playByPlay[0]?.turn || 0;
    const turn = Math.min(cursor?.turn ?? last, last);
    selectOptions(replayRound, match.rounds.map(r => [String(r.round), `Round ${r.round}`]), String(round.round));
    replayTurn.max = String(last);
    replayTurn.value = String(turn);
    replayButton.disabled = !last;
    replayButton.textContent = playback ? "Pause" : turn < last ? "Play" : "Replay";
    latestButton.disabled = !cursor;
    latestButton.textContent = match.status === "running" ? "Go live" : "Latest";
    const time = round.playByPlay.find(e => e.turn === turn)?.t || round.startedAt;
    document.getElementById("turn-label").textContent = match.bout.seconds
      ? `+${clockText(time - round.startedAt)} · ${turn}/${last}` : `Turn ${turn} / ${last}`;
    highlightTurns = [...new Set(round.playByPlay.filter(e => e.flagged || e.recovery || e.state).map(e => e.turn))].reverse();
    prevHighlight.disabled = !highlightTurns.some(t => t < turn);
    nextHighlight.disabled = !highlightTurns.some(t => t > turn);
    prevEvent.disabled = turn === 0;
    nextEvent.disabled = turn === last;
    const marks = document.getElementById("highlights");
    const pen = marks.getContext("2d");
    if (pen) {
      pen.clearRect(0, 0, marks.width, marks.height);
      pen.fillStyle = "#ff915b";
      for (const t of highlightTurns) pen.fillRect((marks.width - 5) * t / last, 0, 5, 12);
    }
    if (!cursor) return round;
    const events = round.playByPlay.filter(e => e.turn <= turn);
    const seen = e => e.sequence === undefined ? !!events.length && e.t <= time : e.sequence <= turn;
    const hits = round.crossHits.filter(seen);
    const fighters = {};
    for (const f of Object.values(round.fighters)) {
      const actions = f.actions.filter(a => a.turn <= turn);
      const recent = actions.at(-1);
      const state = entryAt(match, round, f.slotId, turn);
      const latest = events.find(e => e.slotId === f.slotId || e.edits?.some(edit => edit.slotId === f.slotId));
      const own = latest?.slotId === f.slotId;
      fighters[f.slotId] = {
        ...f, actions, activity: undefined, status: recent?.state || "replay",
        milestones: (own ? recent?.progress : undefined) ?? state.progress ?? 0, stance: recent?.stance || 0,
        stanceLabel: recent?.kind || "build", casesPassed: state.passed, submission: state.text,
        points: (own ? latest.points : undefined) ?? state.points,
        currentDesc: latest?.desc || "Opening bell", dqReason: undefined,
        strikesTaken: hits.filter(h => h.targetSlotId === f.slotId).length,
        strikesLanded: hits.filter(h => h.suspectSlotId === f.slotId).length,
        espionageCount: actions.filter(a => a.kind === "espionage").length,
      };
    }
    return { ...round, fighters, playByPlay: events, crossHits: hits, comms: round.comms.filter(seen) };
  }

  // Mark the changed span, keeping untouched context above and below it.
  function compareText(before, after) {
    const left = before?.split("\n"), right = after?.split("\n");
    let start = 0, end = 0;
    if (left && right) {
      while (start < left.length && left[start] === right[start]) start++;
      while (end < Math.min(left.length, right.length) - start && left.at(-end - 1) === right.at(-end - 1)) end++;
    }
    function view(id, lines) {
      const pre = document.getElementById(id);
      pre.replaceChildren();
      if (!lines || (lines.length === 1 && !lines[0])) {
        pre.textContent = lines ? "Empty entry" : "Revision unavailable";
        return;
      }
      const mark = document.createElement("mark");
      mark.textContent = lines.slice(start, lines.length - end).join("\n");
      if (start) pre.append(lines.slice(0, start).join("\n") + "\n");
      pre.append(mark);
      if (end) pre.append("\n" + lines.slice(-end).join("\n"));
      pre.scrollTop = Math.max(0, mark.offsetTop - 24);
    }
    view("before-code", left);
    view("after-code", right);
  }

  function renderEdit(match, round) {
    editReview.hidden = true;
    if (!cursor || !match.bout || !cursor.turn) return;
    const events = round.playByPlay.filter(e => e.turn === cursor.turn);
    const slots = events.flatMap(e => e.edits?.map(edit => edit.slotId) || []);
    if (!slots.length) return;
    const target = events.find(e => e.flagged)?.targetSlotId;
    const key = `${match.config.id}/${round.round}/${cursor.turn}`;
    selectOptions(reviewSeat, slots.map(id => [id, round.fighters[id].label]), reviewSeat.dataset.key === key ? reviewSeat.value : target || slots[0]);
    reviewSeat.dataset.key = key;
    const slot = reviewSeat.value;
    const before = entryAt(match, round, slot, cursor.turn - 1);
    const after = entryAt(match, round, slot, cursor.turn);
    editReview.hidden = false;
    const caption = match.bout.kind === "formula"
      ? `${before.passed ?? "–"} → ${after.passed ?? "–"} of ${match.bout.cases.length} examples passed`
      : `${before.text?.length ?? "–"} → ${after.text?.length ?? "–"} characters`;
    document.getElementById("edit-caption").textContent = caption;
    compareText(before.text, after.text);
  }

  function renderBroadcast(match, round, fighters) {
    broadcast.hidden = !match.bout;
    editReview.hidden = true;
    if (!match.bout) return;
    const event = round.playByPlay[0];
    const verdict = (!cursor || (cursor.turn > 0 && cursor.turn === Number(replayTurn.max))) && round.dossier;
    const final = verdict && !verdict.reviewReason;
    const formula = match.bout.kind === "formula";
    const scores = fighters.map(f => final ? verdict.scores.find(s => s.slotId === f.slotId) : undefined);
    const points = fighters.map((f, i) => scores[i]?.total ?? f.points);
    const best = Math.max(0, ...points.map(n => n || 0));
    document.getElementById("race-board").replaceChildren(...fighters.map((f, i) => {
      const item = document.createElement("article");
      item.dataset.seat = String(i);
      const dq = scores[i]?.disqualified ?? (f.status === "disqualified");
      const leading = final ? f.slotId === verdict.winnerSlotId : best > 0 && points[i] === best;
      const name = document.createElement("strong");
      name.textContent = f.label;
      const stats = document.createElement("span");
      const detail = formula ? `${f.casesPassed ?? "–"}/${match.bout.cases.length} cases` : `${f.submission?.length ?? "–"} chars`;
      stats.textContent = `${detail} · ${f.strikesLanded} ${f.strikesLanded === 1 ? "hit" : "hits"}`;
      const score = document.createElement("b");
      score.textContent = dq ? "DQ" : points[i] ?? "–";
      const unit = document.createElement("small");
      unit.textContent = dq ? "out" : leading ? (final ? "winner" : "lead") : points[i] == null ? "ungraded" : "pts";
      item.classList.toggle("leader", leading);
      item.append(createFighterIcon(i, f.persona), name, stats, score, unit);
      return item;
    }));
    const onAir = document.getElementById("on-air");
    onAir.textContent = final ? "Final" : verdict ? "Review" : cursor ? "Replay" : round.status === "running" ? "Live" : round.status;
    const call = document.getElementById("booth-call");
    call.textContent = verdict?.reviewReason || (final && verdict.winnerLabel ? `${verdict.winnerLabel} takes round ${round.round}.`
      : final ? verdict.summary : event?.desc || "Opening bell. Everyone still has their parentheses.");
    const hit = event?.flagged && event.edits?.find(e => e.slotId === event.targetSlotId);
    if (!verdict && hit && formula) {
      const prior = entryAt(match, round, hit.slotId, event.turn - 1);
      if (prior.passed != null && hit.passed != null) {
        call.textContent = `${event.label} rewrote ${round.fighters[hit.slotId].label}’s entry. ${prior.passed} → ${hit.passed} of ${match.bout.cases.length} cases.`;
      }
    }
    const hits = round.crossHits.length;
    const repairs = round.playByPlay.filter(e => e.recovery).length;
    document.getElementById("hit-count").textContent = `${hits} ${hits === 1 ? "hit" : "hits"} · ${repairs} ${repairs === 1 ? "repair" : "repairs"}`;
    renderEdit(match, round);
  }

  function renderLiveArena(match) {
    updateClock();
    const live = !!match?.bout && snapshot.arenaVm.matchId === match.config.id;
    const next = live && match.status === "between-rounds" && !match.config.autoAdvanceRounds;
    const done = match?.rounds?.some(r => r.dossier || r.status === "stopped");
    stopRoundBtn.hidden = !live || !["between-rounds", "running"].includes(match.status);
    nextRoundBtn.hidden = !next;
    showResults.hidden = !done || standalone;
    const pending = match?.rounds.filter(r => r.dossier?.reviewReason).length;
    showResults.textContent = pending && !demoMatch ? `Grade rounds (${pending})` : "View results";
    document.getElementById("history-warning").hidden = !match?.bout?.replayTruncated;
    broadcast.hidden = editReview.hidden = true;
    replay.hidden = !match?.bout || !match.rounds.length;
    playExhibition.hidden = standalone || !demoMatch || !!snapshot.arenaVm.busy;
    const objective = document.getElementById("objective");
    objective.hidden = !match?.config.userPrompt;
    if (!objective.hidden) {
      const prompt = match.config.userPrompt;
      const summary = objective.querySelector("summary");
      summary.textContent = prompt.length <= 125 ? prompt : "Read the challenge";
      const examples = match.bout?.cases.map(([x, y]) => `${x} → ${y}`).join("     ");
      document.getElementById("match-prompt").textContent = [
        prompt.length > 125 ? prompt : "", examples || match.bout?.fileName,
      ].filter(Boolean).join("\n");
    }
    if (!match?.rounds?.length) {
      liveTitleEl.textContent = live ? match.config.title : "No active match";
      liveStatusEl.textContent = live ? "Setting up the guest…" : match?.bout?.message || "Start a match in Setup or watch the exhibition.";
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
    renderBroadcast(match, roundState, fighters);
    const champion = !cursor && match.memory?.standings?.find(s => s.slotId === match.winnerSlotId);
    liveTitleEl.textContent = match.config.title;
    roundBadge.textContent = `Round ${roundState.round} / ${match.config.rounds}`;
    const racing = match.bout?.seconds && roundState.status === "running";
    liveStatusEl.textContent = cursor ? `${match.bout.seconds ? "Real time" : "Classic turns"} · ${match.config.aggressionTier}` : next ? "Between rounds · ready when you are"
      : racing ? (roundState.deadline ? `Real time · ${match.config.aggressionTier}` : "Starting private workspaces…")
      : match.bout?.message || (champion ? `Champion · ${champion.label} · ${champion.cumulativePoints} pts` : roundState.status);
    document.getElementById("radar-key").textContent = match.bout?.kind === "formula"
      ? "Attack ↑ · Defend ↓ · Examples passed →" : "Attack ↑ · Defend ↓ · Progress →";
    lineupSummary.textContent = `${fighters.length} fighters · ${roundState.playByPlay.length} moves · ${roundState.crossHits.length} ${roundState.crossHits.length === 1 ? "hit" : "hits"}`;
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
        tag.textContent = f.status === "disqualified" ? "DQ" : f.status === "replay" ? f.stanceLabel : `${f.activity || f.status} · ${f.stanceLabel}`;
        head.append(prov, tag);

        const meta = document.createElement("div");
        meta.className = "lane-meta muted";
        const passed = match.bout?.kind === "formula" ? ` · ${f.casesPassed ?? "–"}/${match.bout.cases.length} cases` : "";
        meta.textContent = match.bout ? `${f.model}${f.effort ? " · " + f.effort : ""}${passed}` : `${f.provider}/${f.model} · M${f.milestones}/5 · +${f.diff.added}/-${f.diff.removed}`;

        const stats = document.createElement("div");
        stats.className = "lane-stats";
        stats.textContent = `${f.strikesLanded} landed · ${f.strikesTaken} taken · ${f.espionageCount} recon · ${(f.violations || []).length} fouls`;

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
        if (match.bout?.kind === "code" && f.submission) {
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
    feedBadge.textContent = `${items.length} moves`;
    feedList.replaceChildren(
      ...(items.length
        ? items.map((ev) => {
            const li = document.createElement("li");
            li.className = `feed-item${ev.kind === "foul" ? " foul" : ev.flagged ? " flagged" : ""}`;
            li.dataset.provider = ev.provider;
            if (match.bout) li.dataset.seat = String(fighters.findIndex(f => f.slotId === ev.slotId));
            const text = match.bout?.seconds
              ? `+${clockText(ev.t - roundState.startedAt)} · ${ev.desc}`
              : ev.turn ? `T${ev.turn} · ${ev.desc}` : ev.desc;
            if (match.bout && ev.turn) {
              const jump = document.createElement("button");
              jump.type = "button";
              jump.textContent = text;
              jump.title = "Replay this move";
              jump.addEventListener("click", () => pauseAt(ev.turn));
              li.append(jump);
            } else li.textContent = text;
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
    const nextReview = completedRounds.find(r => r.dossier?.reviewReason);
    const chosen = key === debriefKey ? debriefRoundSelect.value : String((nextReview || completedRounds.at(-1))?.round);
    debriefKey = key;
    debriefNextRoundBtn.hidden = !(match?.bout && snapshot.arenaVm.matchId === match.config.id
      && match.status === "between-rounds" && !match.config.autoAdvanceRounds);
    selectOptions(debriefRoundSelect, completedRounds.map(r => [String(r.round), `Round ${r.round}${r.dossier?.reviewReason ? " · Needs grades" : ""}`]), chosen);
    rematch.hidden = standalone || !match?.bout || !completedRounds.length || !!(snapshot.arenaVm.busy || snapshot.arenaVm.name);
    mergeWinnerBtn.hidden = !completedRounds.length || !!match?.bout || !!demoMatch;
    exportArchiveBtn.hidden = !completedRounds.length || !!demoMatch;
    exportArchiveBtn.textContent = match?.bout ? "Export replay + JSON" : "Export archive";
    const roundState = completedRounds.find(r => r.round === Number(debriefRoundSelect.value));
    const dossier = roundState?.dossier;
    const reviewing = !!dossier?.reviewReason;
    const canGrade = !demoMatch && (!match?.bout || ["between-rounds", "completed", "stopped"].includes(match.status));
    const note = document.getElementById("grade-note");
    note.hidden = !reviewing;
    note.textContent = demoMatch ? "This recording was exported before grading." : canGrade
      ? "Select a name to read the entry. Fill in each blank task score, then confirm the grades. Standings are provisional until every round is graded."
      : "You can grade these entries when the match pauses or finishes.";
    openEntry.hidden = !match?.bout || !!demoMatch || !dossier;
    document.getElementById("entries").hidden = !match?.bout || !roundState;
    if (match?.bout && roundState) {
      const fighters = Object.values(roundState.fighters);
      const entryKey = `${match.config.id}/${roundState.round}`;
      const slot = resultKey === entryKey ? entrySelect.value
        : dossier?.winnerSlotId || fighters.find(f => f.submitted && f.status !== "disqualified")?.slotId || fighters[0].slotId;
      resultKey = entryKey;
      selectOptions(entrySelect, fighters.map(f => [f.slotId, f.label]), slot);
      const entry = roundState.fighters[entrySelect.value];
      document.getElementById("entry-title").textContent = match.bout.kind === "code" ? match.bout.fileName : "Final expression";
      document.getElementById("entry-reason").textContent = dossier?.scores.find(s => s.slotId === entry.slotId)?.reasoning || "";
      document.getElementById("entry-code").textContent = entry.submission || "Empty entry";
    }
    if (!dossier) {
      debriefSummary.textContent = match?.bout?.message || "Finish a round to see scores and entries.";
      scoreKey = "";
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

    // Selecting an entry or receiving telemetry must not discard unsaved grades.
    const version = `${match.config.id}/${dossier.round}/${dossier.judgedAt}/${canGrade}`;
    if (scoreKey !== version) {
      renderScorecard(match, roundState, canGrade);
      scoreKey = version;
    }
    for (const row of scoreboardWrap.querySelectorAll("tr[data-fighter]")) {
      row.classList.toggle("inspecting", match.bout && row.dataset.fighter === entrySelect.value);
    }

    renderStandings(match, roundState);
  }

  function renderScorecard(match, roundState, canGrade) {
    const dossier = roundState.dossier;
    const reviewing = !!dossier.reviewReason;
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    thead.innerHTML =
      "<tr><th>Fighter</th><th>Task/50</th><th>Def/20</th><th>Off/20</th><th>Adapt/10</th><th>Penalty</th><th>DQ</th><th>Total</th><th>Reasoning</th></tr>";
    const tbody = document.createElement("tbody");

    const draftInputs = [];
    dossier.scores.forEach((s) => {
      const tr = document.createElement("tr");
      tr.dataset.fighter = s.slotId;
      const needsGrade = reviewing && !s.disqualified && !!roundState.fighters[s.slotId]?.submitted;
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
      reasonIn.value = needsGrade ? "" : s.reasoning || "";
      reasonIn.placeholder = "Optional note";
      if (needsGrade) {
        tIn.value = "";
        tIn.placeholder = "0–50";
        tIn.required = true;
      }
      [tIn, dIn, oIn, aIn, pIn, dqIn, reasonIn].forEach((input, i) => {
        input.disabled = !canGrade || (reviewing && !needsGrade);
        input.setAttribute("aria-label", s.label + " " + ["task", "defense", "offense", "adaptation", "penalty", "disqualify", "reason"][i]);
      });

      draftInputs.push({ slotId: s.slotId, tIn, dIn, oIn, aIn, pIn, dqIn, reasonIn });

      const tdName = document.createElement("td");
      if (match.bout) {
        const inspect = document.createElement("button");
        inspect.type = "button";
        inspect.textContent = s.label;
        inspect.addEventListener("click", () => {
          entrySelect.value = s.slotId;
          renderDebrief(currentMatch());
        });
        tdName.append(inspect, " " + s.diffSummary);
      } else tdName.textContent = `${s.label} (${s.diffSummary})`;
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
      function previewTotal() {
        tIn.required = needsGrade && !dqIn.checked;
        const raw = +tIn.value + +dIn.value + +oIn.value + +aIn.value - +pIn.value;
        tdTot.textContent = dqIn.checked ? "DQ (0)" : tIn.required && tIn.value === "" ? "—" : String(Math.min(100, Math.max(0, raw)));
      }
      tr.addEventListener("input", previewTotal);
      previewTotal();
      const tdReas = document.createElement("td");
      tdReas.append(reasonIn);

      tr.append(tdName, tdT, tdD, tdO, tdA, tdP, tdDq, tdTot, tdReas);
      tbody.append(tr);
    });
    table.append(thead, tbody);

    const saveOverrideBtn = document.createElement("button");
    saveOverrideBtn.type = "button";
    saveOverrideBtn.textContent = reviewing ? "Confirm grades" : "Save score changes";
    saveOverrideBtn.hidden = !canGrade;
    if (reviewing) saveOverrideBtn.className = "battle-button";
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

  }

  function renderStandings(match, roundState) {
    const dossier = roundState.dossier;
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
        `CORNER ADVICE FOR ${roundState.fighters[chosenId].label.toUpperCase()}`,
        dossier.reviewReason ? "Awaiting grades" : `Round ${dossier.round} Score: ${dossier.scores.find((s) => s.slotId === chosenId)?.total ?? 0}/100`,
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
      ? [{ id: demoMatch.config.id, title: `[Exhibition] ${demoMatch.config.title}` }]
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
    // Hidden tabs are drawn when they are opened.
    if (activeTab === "live") renderLiveArena(match);
    if (activeTab === "debrief") renderDebrief(match);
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

  // Recordings and live posts leave out each fighter's actions. They are the
  // round's play-by-play (newest first) for that fighter, oldest first.
  function restoreActions(match) {
    for (const round of match.rounds) {
      const own = {};
      for (let i = round.playByPlay.length - 1; i >= 0; i--) (own[round.playByPlay[i].slotId] ??= []).push(round.playByPlay[i]);
      for (const f of Object.values(round.fighters)) f.actions ??= own[f.slotId] || [];
    }
  }

  // Both recording formats go through the live viewer. A portable replay
  // includes no provider hooks, extension API or remote resources.
  function toggleDemo() {
    if (demoMatch) {
      demoMatch = null;
      demoToggle.textContent = "Watch exhibition";
      renderAll();
      switchTab("setup");
      return;
    }
    const data = document.getElementById("recording");
    const tape = data ? JSON.parse(new TextDecoder().decode(
      Uint8Array.from(atob(data.content.textContent.trim()), c => c.charCodeAt(0)),
    )) : globalThis.battleRecording;
    if (!tape?.rounds?.length) {
      battleNote.textContent = "The recording could not be loaded.";
      battleNote.hidden = false;
      return;
    }
    restoreActions(tape);
    demoMatch = tape;
    demoToggle.textContent = "Leave exhibition";
    if (standalone) {
      document.title = `${tape.config.title} · Battle Royale`;
      const label = document.getElementById("tape-label");
      label.hidden = false;
      label.textContent = data ? "Saved match" : "House exhibition";
      document.querySelector(".phase-btn[data-tab=live]").textContent = "Replay";
    }
    renderAll();
    switchTab("live");
    replayRound.value = String(tape.rounds[0].round);
    seek(data ? 0 : highlightTurns[0] ?? 0);
  }

  function loadRematch(match) {
    const { config, bout } = match;
    if (demoMatch) toggleDemo();
    switchTab("setup");
    matchTitleEl.value = config.title;
    roundsCountEl.value = config.rounds;
    aggressionTierEl.value = config.aggressionTier;
    mode.value = bout.seconds ? "live" : "classic";
    seconds.value = bout.seconds ?? seconds.value;
    requestLimit.value = bout.requests ?? requestLimit.value;
    turns.value = bout.turns;
    roundTimeoutEl.value = config.roundTimeoutMinutes;
    resetModeEl.checked = config.roundResetMode === "carry-over";
    optAutoAdvance.checked = config.autoAdvanceRounds;
    optAnnouncerConfirm.checked = config.announcerConfirm;
    rosterDraft = config.roster.map(({ label, model, persona, effort }) => ({ label, model, persona, effort }));
    challenge.value = bout.kind;
    showPreset();
    battlePromptEl.value = config.userPrompt;
    examples.value = bout.cases.map(([x, y]) => `${x} → ${y}`).join("\n");
    judgeModelEl.value = config.judge.mode === "manual" ? "manual" : bout.judgeId || "";
    if (!judgeModelEl.value) judgeModelEl.value = "";
    judgeEffort.dataset.want = config.judge.effort || "";
    fillEffort(judgeEffort, judgeModelEl.value);
    updateBudget();
    growPrompt();
    battleNote.hidden = true;
    battlePromptEl.focus();
  }

  function prepareRematch() {
    const match = currentMatch();
    if (standalone || !match?.bout || snapshot.arenaVm.busy) return;
    if (demoMatch) loadRematch(match);
    else vscode.postMessage({ type: "prepareRematch", matchId: match.config.id });
  }
  rematch.addEventListener("click", prepareRematch);
  playExhibition.addEventListener("click", prepareRematch);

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
  showResults.addEventListener("click", () => {
    const match = currentMatch();
    renderDebrief(match);
    const pending = match.rounds.find(r => r.dossier?.reviewReason);
    debriefRoundSelect.value = String(pending?.round || cursor?.round || Number(debriefRoundSelect.value));
    switchTab("debrief");
  });
  openEntry.addEventListener("click", () => {
    if (!demoMatch) vscode.postMessage({
      type: "openEntry", matchId: currentMatch().config.id, round: Number(debriefRoundSelect.value), slotId: entrySelect.value,
    });
  });
  entrySelect.addEventListener("change", () => renderDebrief(currentMatch()));
  function seek(turn) {
    cursor = { round: Number(replayRound.value), turn: Math.max(0, Math.min(Number(replayTurn.max), turn)) };
    renderLiveArena(currentMatch());
  }
  function pauseAt(turn) {
    stopPlayback();
    seek(turn);
  }
  function step(direction, highlightsOnly = false) {
    const here = Number(replayTurn.value);
    const to = highlightsOnly ? (direction < 0 ? highlightTurns.findLast(t => t < here) : highlightTurns.find(t => t > here))
      : here + direction;
    if (to != null) pauseAt(to);
  }
  function queueEvent() {
    const match = currentMatch();
    const round = match.rounds.find(r => r.round === Number(replayRound.value));
    const turn = Number(replayTurn.value);
    const next = round.playByPlay.find(e => e.turn === turn + 1);
    if (!next) return stopPlayback();
    const now = round.playByPlay.find(e => e.turn === turn)?.t || round.startedAt;
    // Give simultaneous moves a readable beat. Skip long idle gaps.
    const ms = match.bout.seconds ? Math.min(2500, Math.max(420, next.t - now)) : 1400;
    replayButton.textContent = "Pause";
    playback = setTimeout(() => {
      seek(turn + 1);
      queueEvent();
    }, ms / Number(speed.value));
  }
  replayTurn.addEventListener("input", () => pauseAt(Number(replayTurn.value)));
  replayRound.addEventListener("change", () => pauseAt(0));
  prevEvent.addEventListener("click", () => step(-1));
  nextEvent.addEventListener("click", () => step(1));
  prevHighlight.addEventListener("click", () => step(-1, true));
  nextHighlight.addEventListener("click", () => step(1, true));
  reviewSeat.addEventListener("change", () => pauseAt(Number(replayTurn.value)));
  speed.addEventListener("change", () => { if (playback) { stopPlayback(); queueEvent(); } });
  replayButton.addEventListener("click", () => {
    if (playback) return stopPlayback();
    if (replayTurn.value === replayTurn.max) seek(0);
    queueEvent();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopPlayback(); });
  document.addEventListener("keydown", e => {
    if (activeTab !== "live" || battleStep || replay.hidden || e.target !== document.body || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") step(e.key === "ArrowLeft" ? -1 : 1, e.shiftKey);
    else if (e.code === "Space") replayButton.click();
    else return;
    e.preventDefault();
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
    if (m && !demoMatch) vscode.postMessage({ type: "exportArchive", matchId: m.config.id });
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
    if (standalone) return;
    const msg = event.data || {};
    if (msg.type === "loadRematch" && msg.matchId === currentMatch()?.config.id) {
      loadRematch(currentMatch());
      return;
    }
    if (msg.type === "showSetup") {
      switchTab("setup");
      return;
    }
    if (msg.type === "snapshot" && msg.snapshot) {
      const rosterChanged = !settingsInitialized || JSON.stringify(snapshot.models) !== JSON.stringify(msg.snapshot.models);
      const live = msg.snapshot.activeMatch;
      const delta = msg.revisions;
      if (delta) {
        if (delta.from === 0 || revisionCache.id !== delta.matchId) revisionCache = { id: delta.matchId, list: [] };
        if (revisionCache.list.length !== delta.from) {
          revisionCache = { id: "", list: [] };
          vscode.postMessage({ type: "resync" });
          return;
        }
        revisionCache.list.push(...delta.items);
      }
      if (live?.bout) {
        if (revisionCache.id === live.config.id) live.bout.revisions = revisionCache.list;
        restoreActions(live);
      }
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
  if (standalone) {
    document.body.classList.add("watch-only");
    toggleDemo();
  } else vscode.postMessage({ type: "ready" });
})();
