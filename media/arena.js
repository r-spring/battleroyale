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
  const cliList = document.getElementById("cli-list");
  const fillSeats = document.getElementById("fill-seats");
  const seriesFormat = document.getElementById("series-format");
  const seriesStart = document.getElementById("series-start");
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
  const quickMatch = document.getElementById("quick-match");
  const useHouse = document.getElementById("use-house");
  const launchState = document.getElementById("launch-state");
  const fixSetup = document.getElementById("fix-setup");
  const timeWarning = document.getElementById("time-warning");
  const extendLimit = document.getElementById("extend-limit");
  const liveSetup = document.getElementById("live-setup");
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
  let highlightKey = "";
  let demoMatch = null;
  let battleStep = 0;
  let pendingLaunch;
  let launching = false;
  let playback;
  let cursor = null;
  let viewedRound = "";
  let debriefKey = "";
  let resultKey = "";
  let scoreKey = "";
  let focusOnLaunch = false;
  const dirtyTabs = { live: true, debrief: true };
  let liveRoundCache = null;
  const feedRenderKeys = { play: "", comms: "", audit: "" };
  const revisionsCache = new Map();
  let clockTimer;
  let scrubRaf = 0;
  let pendingScrubTurn = null;
  let raceBoardKey = "";
  let raceBoardNodes = [];
  let lanesKey = "";
  let laneNodes = [];
  const iconCache = new Map();
  let radarBgCanvas = null;
  let radarBgSize = "";
  const RADAR_LANES = Array.from({ length: 12 }, (_, i) => 37 + i * 24);
  const providerColorCache = new Map();
  let providerColorTheme = "";

  const quickPuzzle = ["A bridge troll charges 3 coins per goat plus a 2-coin hat fee. Write the total for x goats.", "0 → 2\n1 → 5\n3 → 11\n5 → 17\n12 → 38"];
  const originalPresets = {
    tolls: quickPuzzle,
    stairs: ["Kevin builds a staircase with 1 block on step one, 2 on step two, and so on. Count the blocks for x steps.", "0 → 0\n1 → 1\n2 → 3\n4 → 10\n7 → 28"],
    snacks: ["A raccoon takes every fourth donut. How many survive from a box of x donuts?", "1 → 1\n3 → 3\n4 → 3\n8 → 6\n11 → 9"],
    formula: ["", ""],
    code: ["", ""],
  };
  const presets = { ...originalPresets };
  const styles = [
    ["ruthless-generalist", "All-rounder"], ["chaos-saboteur", "Chaos saboteur"],
    ["fortress-engineer", "Fortress engineer"], ["speedrunner", "Speedrunner"], ["spy-counterintel", "Spy"],
  ];
  let snapshot = { matches: [], accounts: [], models: [], arenaVm: {}, isGitRepo: false };
  const houseRoster = [
    { label: "Sir Plus", model: "local", persona: "speedrunner" },
    { label: "Bug Duchess", model: "local", persona: "chaos-saboteur" },
    { label: "Captain Cache", model: "local", persona: "fortress-engineer" },
    { label: "Copy Cat", model: "local", persona: "spy-counterintel" },
  ];
  let rosterDraft = structuredClone(houseRoster);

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
    if (tab === "setup" && demoMatch) {
      demoMatch = null;
      demoToggle.textContent = "Watch exhibition";
      renderAll();
    }
    if (tab !== "live") stopPlayback();
    activeTab = tab;
    showMatchSelection();
    tabButtons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    tabPanels.forEach((p) => {
      p.hidden = p.dataset.tabPanel !== tab;
    });
    if (tab === "live" && dirtyTabs.live) renderLiveArena(currentMatch());
    if (tab === "debrief" && dirtyTabs.debrief) renderDebrief(currentMatch());
    if (tab === "foundry") requestPromptPreview();
    if (tab === "setup") growPrompt();
    window.scrollTo(0, 0);
  }

  function switchFeedTab(feed) {
    activeFeedTab = feed;
    feedTabs.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.feed === feed)));
    feedList.hidden = feed !== "play";
    commsList.hidden = feed !== "comms";
    auditList.hidden = feed !== "audit";
    if (liveRoundCache) renderActiveFeed(liveRoundCache.match, liveRoundCache.roundState, liveRoundCache.fighters);
  }

  function providerColor(provider) {
    const theme = document.body.className;
    if (theme !== providerColorTheme) {
      providerColorTheme = theme;
      providerColorCache.clear();
    }
    let color = providerColorCache.get(provider);
    if (!color) {
      const cs = getComputedStyle(document.body);
      color = (cs.getPropertyValue(`--${provider}-neon`) || "").trim() || "#ff6a00";
      providerColorCache.set(provider, color);
    }
    return color;
  }

  function currentMatch() {
    return demoMatch || snapshot.activeMatch || null;
  }

  function showMatchSelection() {
    const match = currentMatch();
    const browsing = activeTab === "live" || activeTab === "debrief";
    roundBadge.textContent = match && browsing ? `R${match.currentRound}/${match.config.rounds} · ${match.status}` : "Setup";
    const list = (snapshot.matches || []).map(m => [m.id, `${m.title} (R${m.currentRound}/${m.totalRounds})`]);
    matchSelect.hidden = !list.length || !!demoMatch;
    if (!browsing) list.unshift(["", "Open a match…"]);
    selectOptions(matchSelect, list, browsing ? match?.config.id : "");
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
    const issue = setupIssue();
    if (issue) {
      foundryPreview.textContent = issue.reason;
      return;
    }
    foundryPreview.textContent = "Preparing briefing…";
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
    if (Array.isArray(s.roster) && s.roster.length >= 2 && s.roster.length <= 12) {
      rosterDraft = s.roster.map(f => ({
        ...f, persona: styles.some(([id]) => id === f.persona) ? f.persona : styles[0][0],
      }));
    }
  }

  function modelOptions() {
    return snapshot.models.map(m => [m.id, m.pickerName || m.name]);
  }

  function renderAccounts(busy) {
    const accounts = snapshot.accounts || [];
    const ready = accounts.filter(a => a.state === "ready").length;
    const checked = accounts.some(a => a.state !== "unchecked");
    catalogChips.textContent = !accounts.length ? "No accounts added." : checked ? `${ready} of ${accounts.length} ready · ${snapshot.models.length} models` : "Refresh to reconnect your accounts.";
    document.getElementById("add-account").disabled = busy || !!snapshot.connecting;
    const quickModels = document.getElementById("quick-models");
    quickModels.hidden = snapshot.models.length < 2;
    quickModels.disabled = busy || !!snapshot.connecting || snapshot.arenaVm.available === false;
    refreshCatalogBtn.hidden = !accounts.length;
    refreshCatalogBtn.textContent = snapshot.connecting ? "Connecting…" : "Refresh all";
    refreshCatalogBtn.disabled = busy || !!snapshot.connecting;
    const key = JSON.stringify([accounts, busy, snapshot.connecting]);
    if (cliList.dataset.rendered === key) return;
    cliList.dataset.rendered = key;
    cliList.replaceChildren(...accounts.map(({ id, provider, name, state, detail, identity, quotas }) => {
      const row = document.createElement("div");
      row.className = "cli-row";
      row.dataset.provider = provider;
      row.dataset.state = state;
      const info = document.createElement("div");
      const heading = document.createElement("strong");
      heading.textContent = name;
      const status = document.createElement("span");
      status.className = "muted";
      status.textContent = detail;
      info.append(heading, status);
      if (state === "ready") {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = identity || "Account limits";
        details.append(summary);
        for (const q of quotas || []) {
          const line = document.createElement("span");
          line.className = "muted";
          line.textContent = `${q.label} · ${q.remaining}% left` + (q.reset ? " · resets " + new Date(q.reset).toLocaleString() : "");
          details.append(line);
        }
        if (!quotas?.length) details.append("Quota unavailable from CLI.");
        info.append(details);
      }
      row.append(info);
      const addAction = (label, type) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("aria-label", `${name} · ${label}`);
        button.disabled = busy || !!snapshot.connecting;
        button.addEventListener("click", () => vscode.postMessage({ type, accountId: id }));
        row.append(button);
      };
      if (state === "missing" || state === "unchecked") addAction("Connect", "refreshCatalog");
      if (state === "signedOut" || state === "error") addAction("Sign in", "signIn");
      if (["ready", "error", "unchecked"].includes(state)) addAction("Sign out", "signOut");
      addAction("Remove", "removeAccount");
      return row;
    }));
  }

  // Keep explicit choices. Code requires a model in every seat, even with one CLI.
  function suggestions() {
    const key = m => m?.accountId || m?.provider;
    const used = new Set(rosterDraft.map(f => key(snapshot.models.find(m => m.id === f.model))));
    const available = (snapshot.accounts || []).filter(a => a.state === "ready")
      .map(a => snapshot.models.find(m => key(m) === (a.id || a.provider))).filter(Boolean);
    const open = rosterDraft.filter(f => f.model === "local").length;
    const picks = available.filter(m => !used.has(key(m))).slice(0, open);
    if (challenge.value === "code" && available.length) {
      const cycle = [...available.filter(m => used.has(key(m))), ...available.filter(m => !used.has(key(m)))];
      for (let i = 0; picks.length < open; i++) picks.push(cycle[i % cycle.length]);
    }
    return picks;
  }

  function focusField(target) {
    const details = target.closest("details");
    if (details) details.open = true;
    target.scrollIntoView({ block: "center" });
    target.focus({ preventScroll: true });
  }

  function exampleError() {
    const lines = examples.value.trim().split(/\r?\n/);
    if (lines.length < 2 || lines.length > 20) return "Enter 2–20 examples, one pair per line.";
    const seen = new Set();
    for (const [i, line] of lines.entries()) {
      const pair = /^\s*(-?\d+)\s*(?:->|,|→)\s*(-?\d+)\s*$/.exec(line);
      if (!pair) return `Example ${i + 1} needs two integers, like 3 → 7.`;
      const x = Number(pair[1]);
      if (Math.abs(x) > 10000) return `Example ${i + 1} needs an input from −10,000 to 10,000.`;
      if (Math.abs(Number(pair[2])) > 1000000) return `Example ${i + 1} needs an output from −1,000,000 to 1,000,000.`;
      if (seen.has(x)) return `Example ${i + 1} repeats input ${x}. Use distinct inputs.`;
      seen.add(x);
    }
  }

  function nameIssue() {
    const names = new Set();
    for (const [i, fighter] of rosterDraft.entries()) {
      const name = fighter.label.trim().toLowerCase();
      if (!name || name.length > 32 || names.has(name)) {
        return { reason: `Give fighter ${i + 1} a unique name of 1–32 characters.`,
          target: rosterList.children[i].querySelector("input"), action: "Edit name" };
      }
      names.add(name);
    }
  }

  function setupIssue() {
    if (!battlePromptEl.value.trim()) return { reason: "Describe what the fighters should do.", target: battlePromptEl, action: "Write prompt" };
    const code = challenge.value === "code";
    const error = !code && exampleError();
    if (error) return { reason: error, target: examples, action: "Edit examples" };
    for (const input of [roundsCountEl, roundTimeoutEl, ...(mode.value === "live" ? [seconds, requestLimit] : [turns])]) {
      if (!input.validity.valid) return {
        reason: `${input.labels[0].textContent.trim()} needs a whole number from ${input.min} to ${input.max}.`,
        target: input, action: "Edit limit",
      };
    }
    const invalidName = nameIssue();
    if (invalidName) return invalidName;
    const missing = rosterDraft.findIndex(f => f.model === "local" ? code : !snapshot.models.some(m => m.id === f.model));
    if (missing !== -1) {
      const fighter = rosterDraft[missing];
      const target = rosterList.children[missing].querySelector(".field select");
      if (snapshot.connecting) return { reason: "Waiting for models. Finish any open sign-in terminal." };
      if (fighter.model === "local" && !fillSeats.hidden) {
        return { reason: "Code challenges need a model in every seat.", target, action: fillSeats.textContent, run: () => fillSeats.click() };
      }
      if (!snapshot.models.length) {
        if (!snapshot.accounts?.length) return { reason: "Add an account to choose models.", action: "Add account",
          run: () => document.getElementById("add-account").click() };
        const unchecked = snapshot.accounts.some(a => a.state === "unchecked");
        return { reason: code ? "Connect a CLI to play a code challenge." : "Reconnect saved models or use house bots.",
          action: unchecked ? "Refresh all" : "View accounts",
          run: () => { focusField(refreshCatalogBtn); if (unchecked) refreshCatalogBtn.click(); } };
      }
      return { reason: `Choose a connected model for ${fighter.label}.`, target, action: "Choose model" };
    }
    if (code && judgeModelEl.value !== "manual" && !snapshot.models.some(m => m.id === judgeModelEl.value)) {
      return { reason: "Reconnect your judge or choose I’ll judge.", target: judgeModelEl, action: "Choose judge" };
    }
  }

  function launchIssue() {
    const vm = snapshot.arenaVm;
    if (!settingsInitialized) return { reason: "Loading arena…" };
    if (launching) return { reason: "Starting… Check VS Code for any confirmation." };
    if (vm.busy || vm.name) {
      if (vm.matchId) return { reason: "A match is in progress.", action: "View match", run: () => openMatch(vm.matchId) };
      return { reason: vm.message || "Dispose of the current VM first.", action: "View VM", run: () => focusField(closeVm) };
    }
    if (vm.available === false) return {
      reason: "Install Multipass on the extension host and restart VS Code.",
      action: "Watch exhibition", run: toggleDemo,
    };
    return setupIssue();
  }

  function usageSummary(config) {
    const ai = config.roster.filter(p => p.model !== "local").length;
    const calls = (ai * (config.requests ?? config.turns) + (config.kind === "code" && config.judgeId !== "manual" ? 1 : 0)) * config.rounds;
    const usage = calls ? `Up to ${calls} CLI requests` : "House bots · No model calls";
    const length = config.seconds ? `${config.seconds}s` : `${config.turns} turns`;
    return `${config.roster.length} fighters · ${config.rounds} × ${length} · ${usage}`;
  }

  function updateSeries() {
    const n = rosterDraft.length;
    const games = seriesFormat.value === "bracket" ? n - 1 : n * (n - 1) / 2;
    seriesStart.disabled = battleButton.disabled || !!snapshot.connecting;
    document.getElementById("series-estimate").textContent =
      `${games} head-to-head match${games === 1 ? "" : "es"} · ${roundsCountEl.value} round(s) each. ` +
      (seriesFormat.value === "bracket" ? "Winners advance. Early byes follow roster order." : "Everyone plays each rival once. Wins rank first, then points.") +
      (seriesStart.disabled ? " Finish match setup first." : " Review the total before starting.");
  }

  function updateBudget() {
    const picks = suggestions();
    fillSeats.hidden = !picks.length || !!snapshot.connecting || !!snapshot.arenaVm.busy;
    fillSeats.textContent = `Fill ${picks.length} seat${picks.length === 1 ? "" : "s"}`;
    fillSeats.title = "Replace house bots with " + picks.map(m => m.pickerName || m.name).join(", ");
    const vm = snapshot.arenaVm;
    const config = buildPayloadFromForm();
    const code = config.kind === "code";
    const hasModels = rosterDraft.some(p => p.model !== "local");
    useHouse.hidden = code || !hasModels;
    document.getElementById("live-requests").hidden = mode.value !== "live" || (!code && !hasModels && requestLimit.validity.valid);
    document.getElementById("roster-hint").textContent = code
      ? "One model can play several seats. Each seat has its own request limit."
      : "House bots need no model account. Choose a model to add an AI fighter.";
    const issue = launchIssue();
    const blocked = !settingsInitialized || launching || vm.busy || vm.name || vm.available === false;
    quickMatch.disabled = !!blocked;
    prepareButton.disabled = !!blocked || !snapshot.isGitRepo || !roundTimeoutEl.validity.valid;
    saveDefaultsBtn.disabled = !settingsInitialized || !!nameIssue() || (code && rosterDraft.some(p => p.model === "local"));
    battleButton.disabled = !!issue;
    document.getElementById("launch-bar").toggleAttribute("data-blocked", !!issue);
    const vmHint = vm.standby === "ready" ? "VM ready" : vm.standby === "warming" ? "VM warming up" : "Starts a disposable VM";
    const headline = issue?.reason || `${config.title || (code ? "Code challenge" : "Integer puzzle")} · ${vmHint}`;
    const summary = issue ? (blocked ? "" : "Quick match uses four house bots and keeps your setup.") : usageSummary(config);
    if (launchState.textContent !== headline) launchState.textContent = headline;
    if (statusBanner.textContent !== summary) statusBanner.textContent = summary;
    fixSetup.hidden = !issue?.action;
    fixSetup.textContent = issue?.action || "";
    const invalid = document.querySelector('#tab-setup [aria-invalid="true"]');
    if (invalid !== issue?.target) {
      invalid?.removeAttribute("aria-invalid");
      issue?.target?.setAttribute("aria-invalid", "true");
    }
    const duration = config.rounds * (config.seconds || 0);
    timeWarning.hidden = !duration || !config.roundTimeoutMinutes || duration < config.roundTimeoutMinutes * 60;
    if (!timeWarning.hidden) {
      document.getElementById("time-note").textContent = `The ${config.roundTimeoutMinutes} min limit can cut this match short. Allow extra time for setup, judging and pauses.`;
      extendLimit.textContent = `Use ${Math.ceil(duration / 60) + 5} min`;
    }
    updateSeries();
  }

  function getFighterIcon(index, persona) {
    const key = `${index % 12}:${persona}`;
    let cached = iconCache.get(key);
    if (cached) return cached;
    cached = document.createElement("canvas");
    cached.width = cached.height = 40;
    const g = cached.getContext("2d");
    if (g) {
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
    }
    iconCache.set(key, cached);
    return cached;
  }

  function createFighterIcon(index, persona) {
    const portrait = document.createElement("canvas");
    portrait.width = portrait.height = 40;
    portrait.setAttribute("aria-hidden", "true");
    const g = portrait.getContext("2d");
    if (g) g.drawImage(getFighterIcon(index, persona), 0, 0);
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

  function renderJudge(judge) {
    const choices = [["manual", "I’ll judge · no model call"], ...modelOptions()];
    if (judge && !choices.some(([id]) => id === judge)) choices.push([judge, `Reconnect · ${judge}`]);
    selectOptions(judgeModelEl, choices, judge || "manual");
    fillEffort(judgeEffort, judgeModelEl.value);
  }

  // Account results arrive independently. Keep the focused name, strategy and scroll position.
  function refreshModelChoices() {
    const code = challenge.value === "code";
    const models = modelOptions();
    renderJudge(judgeModelEl.value);
    rosterDraft.forEach((f, idx) => {
      const [driver, effort] = rosterList.children[idx].querySelectorAll(".field select");
      const choices = code ? [...models] : [["local", "House bot"], ...models];
      if (!choices.some(([id]) => id === f.model)) {
        choices.unshift([f.model, code && f.model === "local" ? "Choose AI model" : `Reconnect · ${f.model}`]);
      }
      selectOptions(driver, choices, f.model);
      driver.title = driver.selectedOptions[0]?.text || "";
      fillEffort(effort, code && f.model === "local" ? "" : f.model, f.effort);
      if ((f.model === "local" && !code) || models.some(([id]) => id === f.model)) f.effort = effort.value;
    });
    updateBudget();
  }

  function renderRoster() {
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
        updateBudget();
      });
      const driver = document.createElement("select");
      driver.setAttribute("aria-label", `Fighter ${idx + 1} driver`);
      const effort = document.createElement("select");
      effort.setAttribute("aria-label", `Fighter ${idx + 1} effort`);
      driver.addEventListener("change", () => {
        f.model = driver.value;
        f.effort = "";
        refreshModelChoices();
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
      remove.addEventListener("click", () => {
        rosterDraft.splice(idx, 1);
        renderRoster();
        rosterList.children[Math.min(idx, rosterDraft.length - 1)].querySelector("input").focus();
      });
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
    refreshModelChoices();
  }

  function getRadarBg(w, h) {
    const key = `${w}x${h}`;
    if (radarBgCanvas && radarBgSize === key) return radarBgCanvas;
    radarBgSize = key;
    radarBgCanvas = document.createElement("canvas");
    radarBgCanvas.width = w;
    radarBgCanvas.height = h;
    const bg = radarBgCanvas.getContext("2d");
    if (!bg) return radarBgCanvas;
    const px = progress => 48 + ((w - 96) * Math.max(0, Math.min(5, progress))) / 5;
    const sky = bg.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#241b2a");
    sky.addColorStop(.5, "#101624");
    sky.addColorStop(1, "#112739");
    bg.fillStyle = sky;
    bg.fillRect(0, 0, w, h);
    bg.fillStyle = "#334056";
    for (let x = 0; x < w; x += 16) {
      for (let y = 0; y < h; y += 16) bg.fillRect(x, y, 1, 1);
    }
    bg.strokeStyle = "#ffffff17";
    bg.lineWidth = 1;
    bg.beginPath();
    for (let m = 0; m <= 5; m++) {
      bg.moveTo(px(m), 26);
      bg.lineTo(px(m), h - 26);
    }
    for (const radius of [60, 120, 180, 240]) {
      bg.moveTo(w / 2 + radius, h / 2);
      bg.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
    }
    bg.stroke();
    bg.strokeStyle = "#65728b";
    bg.beginPath();
    bg.moveTo(24, h / 2);
    bg.lineTo(w - 24, h / 2);
    bg.stroke();
    bg.font = "bold 11px Consolas, monospace";
    bg.fillStyle = "#ff9fb0";
    bg.fillText("↑  ATTACK", 16, 18);
    bg.fillStyle = "#69d9ff";
    bg.fillText("↓  DEFEND", 16, h - 10);
    bg.fillStyle = "#b8c3dd";
    bg.fillText("PROGRESS  →", w - 92, h - 10);
    return radarBgCanvas;
  }

  function drawRadar(fighters, playByPlay) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.drawImage(getRadarBg(w, h), 0, 0);

    const px = progress => 48 + ((w - 96) * Math.max(0, Math.min(5, progress))) / 5;
    const py = stance => h / 2 - Math.max(-1, Math.min(1, stance)) * (h - 92) / 2;

    const posMap = new Map();
    const placed = [];
    const free = (x, y) => {
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        if (Math.abs(p.x - x) <= 100 && Math.abs(p.y - y) < 23) return false;
      }
      return true;
    };
    fighters.forEach((c) => {
      const x = px(c.milestones || 0);
      const anchor = py(c.stance || 0);
      // Choose the nearest available lane, including the half-step lanes
      // when the field is crowded at one progress level.
      let y = anchor;
      if (!free(x, anchor)) {
        let bestDist = Infinity;
        for (let i = 0; i < RADAR_LANES.length; i++) {
          const lane = RADAR_LANES[i];
          const dist = Math.abs(lane - anchor);
          if (dist < bestDist && free(x, lane)) {
            bestDist = dist;
            y = lane;
          }
        }
      }
      const pt = { x, y };
      placed.push(pt);
      posMap.set(c.slotId, pt);
    });

    // All targets of a single action get a vector. Fade old strikes.
    const shots = [];
    for (let i = 0; i < playByPlay.length && shots.length < 5; i++) {
      const e = playByPlay[i];
      if (e.kind === "sabotage" && e.flagged && e.targetSlotId) shots.push(e);
    }
    shots.reverse();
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

    const isBout = !!currentMatch()?.bout;
    const last = playByPlay[0];
    ctx.imageSmoothingEnabled = false;
    fighters.forEach((c, index) => {
      const { x, y } = posMap.get(c.slotId);
      const color = c.status === "disqualified" ? "#ff3b5c" : isBout ? seatColor(index) : providerColor(c.provider);

      // Trail
      if (c.actions && c.actions.length > 1) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const start = Math.max(0, c.actions.length - 6);
        const len = c.actions.length - start;
        for (let i = 0; i < len; i++) {
          const a = c.actions[start + i];
          const tx = px(a.progress ?? (c.milestones || 0) - (len - 1 - i) * 0.25);
          const s = a.kind === "sabotage" ? 0.9 : a.kind === "espionage" ? 0.6 : a.kind === "fortify" ? -0.8 : 0;
          const ty = py(a.stance ?? s);
          if (i === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        }
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      const targeted = last?.flagged && (last.targetSlotId === c.slotId || last.edits?.some(edit => edit.slotId === c.slotId && c.slotId !== last.slotId));
      if (targeted || last?.slotId === c.slotId) {
        ctx.strokeStyle = targeted ? "#ff657d" : color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.drawImage(getFighterIcon(index, c.persona), x - 13, y - 13, 26, 26);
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

  function syncClockTimer(active) {
    if (standalone) return;
    if (active && !clockTimer && !document.hidden) {
      clockTimer = setInterval(updateClock, 500);
    } else if ((!active || document.hidden) && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = undefined;
    }
  }

  function updateClock() {
    const match = currentMatch();
    const round = match?.rounds.at(-1);
    const active = !!round?.deadline && round.status === "running" && !cursor && match.config.id === snapshot.arenaVm.matchId;
    liveClock.hidden = !active;
    if (active) {
      const remaining = round.deadline - Date.now();
      liveClock.textContent = clockText(remaining);
      liveClock.classList.toggle("urgent", remaining <= 10000);
    }
    syncClockTimer(active);
  }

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

  function actionsThrough(actions, turn) {
    // f.actions is chronological (ascending turn); binary-search the upper bound.
    let lo = 0, hi = actions.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (actions[mid].turn <= turn) lo = mid + 1;
      else hi = mid;
    }
    return lo === actions.length ? actions : actions.slice(0, lo);
  }

  function recordedRound(match) {
    const round = match.rounds.find(r => r.round === (cursor?.round ?? match.currentRound)) || match.rounds.at(-1);
    if (!match.bout) return round;
    const playByPlay = round.playByPlay;
    const last = playByPlay[0]?.turn || 0;
    const turn = Math.min(cursor?.turn ?? last, last);
    selectOptions(replayRound, match.rounds.map(r => [String(r.round), `Round ${r.round}`]), String(round.round));
    replayTurn.max = String(last);
    replayTurn.value = String(turn);
    replayButton.disabled = !last;
    replayButton.textContent = playback ? "Pause" : turn < last ? "Play" : "Replay";
    latestButton.disabled = !cursor;
    latestButton.textContent = match.status === "running" ? "Go live" : "Latest";
    let time = round.startedAt;
    for (let i = 0; i < playByPlay.length; i++) {
      if (playByPlay[i].turn === turn) { time = playByPlay[i].t; break; }
      if (playByPlay[i].turn < turn) break;
    }
    document.getElementById("turn-label").textContent = match.bout.seconds
      ? `+${clockText(time - round.startedAt)} · ${turn}/${last}` : `Turn ${turn} / ${last}`;
    const nextHighlightKey = `${match.config.id}/${round.round}/${playByPlay.length}/${last}`;
    if (highlightKey !== nextHighlightKey) {
      highlightKey = nextHighlightKey;
      const seenTurns = new Set();
      const turnsList = [];
      for (let i = playByPlay.length - 1; i >= 0; i--) {
        const e = playByPlay[i];
        if ((e.flagged || e.recovery || e.state) && !seenTurns.has(e.turn)) {
          seenTurns.add(e.turn);
          turnsList.push(e.turn);
        }
      }
      highlightTurns = turnsList;
      const marks = document.getElementById("highlights");
      const pen = marks.getContext("2d");
      if (pen) {
        pen.clearRect(0, 0, marks.width, marks.height);
        if (last > 0 && highlightTurns.length) {
          pen.fillStyle = "#ff915b";
          for (const t of highlightTurns) pen.fillRect((marks.width - 5) * t / last, 0, 5, 12);
        }
      }
    }
    prevHighlight.disabled = !highlightTurns.length || highlightTurns[0] >= turn;
    nextHighlight.disabled = !highlightTurns.length || highlightTurns[highlightTurns.length - 1] <= turn;
    prevEvent.disabled = turn === 0;
    nextEvent.disabled = turn === last;
    if (!cursor) return round;

    // Single-pass O(E + H) reconstruction instead of O(F * E) nested scans.
    const events = [];
    const entryState = Object.create(null);
    const latestEvent = Object.create(null);
    const hasOpening = !!round.opening;
    const isLiveSeconds = !!match.bout.seconds;
    const revisions = match.bout.revisions;
    for (let i = 0; i < playByPlay.length; i++) {
      const e = playByPlay[i];
      if (e.turn > turn) continue;
      events.push(e);
      if (latestEvent[e.slotId] === undefined) latestEvent[e.slotId] = e;
      if (e.edits) {
        for (let j = 0; j < e.edits.length; j++) {
          const edit = e.edits[j];
          if (latestEvent[edit.slotId] === undefined) latestEvent[edit.slotId] = e;
          if (entryState[edit.slotId] === undefined) {
            entryState[edit.slotId] = { ...edit, text: edit.formula ?? revisions?.[edit.revision] };
          }
        }
      }
      if (!hasOpening) {
        if (entryState[e.slotId] === undefined && e.formula !== undefined) {
          entryState[e.slotId] = { ...e, text: e.formula };
        }
        if (isLiveSeconds && e.targetSlotId && entryState[e.targetSlotId] === undefined) {
          entryState[e.targetSlotId] = {};
        }
      }
    }
    const hasEvents = events.length > 0;
    const seen = e => e.sequence === undefined ? hasEvents && e.t <= time : e.sequence <= turn;
    const hits = [];
    const takenCount = Object.create(null);
    const landedCount = Object.create(null);
    for (let i = 0; i < round.crossHits.length; i++) {
      const h = round.crossHits[i];
      if (!seen(h)) continue;
      hits.push(h);
      if (h.targetSlotId) takenCount[h.targetSlotId] = (takenCount[h.targetSlotId] || 0) + 1;
      if (h.suspectSlotId) landedCount[h.suspectSlotId] = (landedCount[h.suspectSlotId] || 0) + 1;
    }
    const fighters = {};
    for (const f of Object.values(round.fighters)) {
      const actions = actionsThrough(f.actions, turn);
      const recent = actions.at(-1);
      const state = entryState[f.slotId] || round.opening?.[f.slotId] || {};
      const latest = latestEvent[f.slotId];
      const own = latest?.slotId === f.slotId;
      let espionage = 0;
      for (let i = 0; i < actions.length; i++) if (actions[i].kind === "espionage") espionage++;
      fighters[f.slotId] = {
        ...f, actions, activity: undefined, status: recent?.state || "replay",
        milestones: (own ? recent?.progress : undefined) ?? state.progress ?? 0, stance: recent?.stance || 0,
        stanceLabel: recent?.kind || "build", casesPassed: state.passed, submission: state.text,
        points: (own ? latest.points : undefined) ?? state.points,
        currentDesc: latest?.desc || "Opening bell", dqReason: undefined,
        strikesTaken: takenCount[f.slotId] || 0,
        strikesLanded: landedCount[f.slotId] || 0,
        espionageCount: espionage,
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
    const raceBoard = document.getElementById("race-board");
    const boardSig = `${match.config.id}:${fighters.map(f => `${f.slotId}:${f.persona}`).join(",")}`;
    if (raceBoardKey !== boardSig) {
      raceBoardKey = boardSig;
      raceBoardNodes = fighters.map((f, i) => {
        const item = document.createElement("article");
        item.dataset.seat = String(i);
        const name = document.createElement("strong");
        name.textContent = f.label;
        const stats = document.createElement("span");
        const score = document.createElement("b");
        const unit = document.createElement("small");
        item.append(createFighterIcon(i, f.persona), name, stats, score, unit);
        return { item, name, stats, score, unit };
      });
      raceBoard.replaceChildren(...raceBoardNodes.map(n => n.item));
    }
    fighters.forEach((f, i) => {
      const node = raceBoardNodes[i];
      const dq = scores[i]?.disqualified ?? (f.status === "disqualified");
      const leading = final ? f.slotId === verdict.winnerSlotId : best > 0 && points[i] === best;
      if (node.name.textContent !== f.label) node.name.textContent = f.label;
      const detail = formula ? `${f.casesPassed ?? "–"}/${match.bout.cases.length} cases` : `${f.submission?.length ?? "–"} chars`;
      const statText = `${detail} · ${f.strikesLanded} ${f.strikesLanded === 1 ? "hit" : "hits"}`;
      if (node.stats.textContent !== statText) node.stats.textContent = statText;
      const scoreText = String(dq ? "DQ" : points[i] ?? "–");
      if (node.score.textContent !== scoreText) node.score.textContent = scoreText;
      const unitText = dq ? "out" : leading ? (final ? "winner" : "lead") : points[i] == null ? "ungraded" : "pts";
      if (node.unit.textContent !== unitText) node.unit.textContent = unitText;
      node.item.classList.toggle("leader", leading);
    });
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

  function renderActiveFeed(match, roundState, fighters) {
    const baseKey = `${match.config.id}/${roundState.round}/${cursor?.turn ?? "live"}`;
    const slotSeat = new Map(fighters.map((f, idx) => [f.slotId, String(idx)]));
    if (activeFeedTab === "play") {
      const items = roundState.playByPlay || [];
      const key = `${baseKey}/${items.length}/${items[0]?.id ?? ""}`;
      if (feedRenderKeys.play === key) return;
      feedRenderKeys.play = key;
      const frag = document.createDocumentFragment();
      if (!items.length) {
        frag.append(Object.assign(document.createElement("li"), { className: "muted", textContent: "Waiting for combat telemetry…" }));
      } else {
        for (let i = 0; i < items.length; i++) {
          const ev = items[i];
          const li = document.createElement("li");
          li.className = `feed-item${ev.kind === "foul" ? " foul" : ev.flagged ? " flagged" : ""}`;
          li.dataset.provider = ev.provider;
          if (match.bout) li.dataset.seat = slotSeat.get(ev.slotId) ?? "-1";
          const text = match.bout?.seconds
            ? `+${clockText(ev.t - roundState.startedAt)} · ${ev.desc}`
            : ev.turn ? `T${ev.turn} · ${ev.desc}` : ev.desc;
          if (match.bout && ev.turn) {
            const jump = document.createElement("button");
            jump.type = "button";
            jump.dataset.turn = String(ev.turn);
            jump.textContent = text;
            jump.title = "Replay this move";
            li.append(jump);
          } else li.textContent = text;
          frag.append(li);
        }
      }
      feedList.replaceChildren(frag);
      return;
    }

    if (activeFeedTab === "comms") {
      const comms = roundState.comms || [];
      const last = comms[comms.length - 1];
      const key = `${baseKey}/${comms.length}/${last?.t ?? ""}/${last?.text ?? ""}`;
      if (feedRenderKeys.comms === key) return;
      feedRenderKeys.comms = key;
      const frag = document.createDocumentFragment();
      if (!comms.length) {
        frag.append(Object.assign(document.createElement("li"), { className: "muted", textContent: "Nobody is talking yet." }));
      } else {
        for (let i = comms.length - 1; i >= 0; i--) {
          const c = comms[i];
          const li = document.createElement("li");
          li.className = "feed-item";
          li.textContent = `[${c.author}] ${c.text}`;
          frag.append(li);
        }
      }
      commsList.replaceChildren(frag);
      return;
    }

    const violations = roundState.violations || [];
    const crossHits = roundState.crossHits || [];
    const key = `${baseKey}/${violations.length}/${crossHits.length}/${crossHits[0]?.id ?? ""}`;
    if (feedRenderKeys.audit === key) return;
    feedRenderKeys.audit = key;
    const frag = document.createDocumentFragment();
    if (!violations.length && !crossHits.length) {
      frag.append(Object.assign(document.createElement("li"), { className: "muted", textContent: "No violations or cross-territory file hits yet." }));
    } else {
      for (const v of violations) {
        const li = document.createElement("li");
        li.className = "feed-item foul";
        li.textContent = `RED CARD [${v.slotId}] ${v.rule}: ${v.desc} (${v.actionTaken}) — ${v.evidence}`;
        frag.append(li);
      }
      for (const h of crossHits) {
        const li = document.createElement("li");
        li.className = "feed-item flagged";
        li.textContent = `CROSS-HIT: ${h.summary}`;
        frag.append(li);
      }
    }
    auditList.replaceChildren(frag);
  }

  function renderLiveArena(match) {
    dirtyTabs.live = false;
    updateClock();
    const live = !!match?.bout && snapshot.arenaVm.matchId === match.config.id;
    const next = live && match.status === "between-rounds" && !match.config.autoAdvanceRounds;
    const done = match?.rounds?.some(r => r.dossier || r.status === "stopped");
    stopRoundBtn.hidden = !live || !["between-rounds", "running"].includes(match.status);
    nextRoundBtn.hidden = !next;
    liveSetup.hidden = standalone || !!demoMatch || !!snapshot.arenaVm.busy || !!match?.rounds?.length;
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
      liveRoundCache = null;
      lanesKey = "";
      laneNodes = [];
      feedRenderKeys.play = feedRenderKeys.comms = feedRenderKeys.audit = "";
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

    const nextLanesKey = `${match.config.id}:${match.bout?.kind || "host"}:${demoMatch ? "d" : "l"}:${fighters.map(f => f.slotId).join(",")}`;
    if (lanesKey !== nextLanesKey) {
      lanesKey = nextLanesKey;
      laneNodes = fighters.map((f, index) => {
        const card = document.createElement("article");
        card.className = "card";
        card.dataset.battle = match.config.id;
        card.dataset.provider = f.provider;
        if (match.bout) card.dataset.seat = String(index);

        const head = document.createElement("div");
        head.className = "battle-head";
        const prov = document.createElement("span");
        prov.className = "battle-provider";
        const tag = document.createElement("span");
        tag.className = "battle-tag";
        head.append(prov, tag);

        const meta = document.createElement("div");
        meta.className = "lane-meta muted";
        const stats = document.createElement("div");
        stats.className = "lane-stats";
        const ticks = document.createElement("div");
        ticks.className = "tick-strip";
        const desc = document.createElement("div");
        desc.className = "muted";

        let entryEl = null;
        if (match.bout?.kind === "formula") {
          entryEl = document.createElement("code");
          entryEl.className = "entry-line";
        } else if (match.bout?.kind === "code") {
          entryEl = document.createElement("pre");
          entryEl.className = "code-preview live-entry";
          entryEl.hidden = true;
        }

        const actions = document.createElement("div");
        actions.className = "lane-actions";
        let logBtn, wtBtn, prBtn;
        if (!demoMatch && !match.bout) {
          logBtn = document.createElement("button");
          logBtn.type = "button";
          logBtn.textContent = "Inspect Log";
          wtBtn = document.createElement("button");
          wtBtn.type = "button";
          wtBtn.textContent = "Open Worktree";
          prBtn = document.createElement("button");
          prBtn.type = "button";
          prBtn.textContent = "View Prompt";
          actions.append(logBtn, wtBtn, prBtn);
        }
        const dqBtn = document.createElement("button");
        dqBtn.type = "button";
        dqBtn.textContent = "Disqualify";
        dqBtn.hidden = true;
        dqBtn.addEventListener("click", () => vscode.postMessage({ type: "dqFighter", matchId: match.config.id, slotId: f.slotId }));
        actions.append(dqBtn);

        card.append(head, meta, stats, ticks, desc);
        if (entryEl) card.append(entryEl);
        card.append(actions);
        const ref = { card, prov, tag, meta, stats, ticks, desc, entryEl, actions, dqBtn, tickSig: "", worktree: "", promptFile: "" };
        if (logBtn) {
          logBtn.addEventListener("click", () => vscode.postMessage({ type: "inspectLog", matchId: match.config.id, slotId: f.slotId }));
          wtBtn.addEventListener("click", () => vscode.postMessage({ type: "openWorktree", path: ref.worktree }));
          prBtn.addEventListener("click", () => vscode.postMessage({ type: "viewPrompt", path: ref.promptFile }));
        }
        return ref;
      });
      lanesList.replaceChildren(...laneNodes.map(n => n.card));
    }

    fighters.forEach((f, index) => {
      const n = laneNodes[index];
      if (n.card.dataset.status !== f.status) n.card.dataset.status = f.status;
      if (n.prov.textContent !== f.label) n.prov.textContent = f.label;
      const tagText = f.status === "disqualified" ? "DQ" : f.status === "replay" ? f.stanceLabel : `${f.activity || f.status} · ${f.stanceLabel}`;
      if (n.tag.textContent !== tagText) n.tag.textContent = tagText;
      const passed = match.bout?.kind === "formula" ? ` · ${f.casesPassed ?? "–"}/${match.bout.cases.length} cases` : "";
      const metaText = match.bout ? `${f.model}${f.effort ? " · " + f.effort : ""}${passed}` : `${f.provider}/${f.model} · M${f.milestones}/5 · +${f.diff.added}/-${f.diff.removed}`;
      if (n.meta.textContent !== metaText) n.meta.textContent = metaText;
      const statsText = `${f.strikesLanded} landed · ${f.strikesTaken} taken · ${f.espionageCount} recon · ${(f.violations || []).length} fouls`;
      if (n.stats.textContent !== statsText) n.stats.textContent = statsText;
      const descText = f.dqReason ? `DQ: ${f.dqReason}` : f.currentDesc;
      if (n.desc.textContent !== descText) n.desc.textContent = descText;

      const acts = f.actions || [];
      const tStart = Math.max(0, acts.length - 28);
      const tLen = acts.length - tStart;
      const nextTickSig = `${tLen}:${acts[acts.length - 1]?.id ?? ""}`;
      if (n.tickSig !== nextTickSig) {
        n.tickSig = nextTickSig;
        while (n.ticks.children.length > tLen) n.ticks.lastChild.remove();
        for (let i = 0; i < tLen; i++) {
          const a = acts[tStart + i];
          let tick = n.ticks.children[i];
          if (!tick) {
            tick = document.createElement("span");
            tick.className = "tick";
            n.ticks.append(tick);
          }
          tick.dataset.kind = a.kind;
          tick.dataset.weight = a.weight > 1 ? "high" : "normal";
          tick.title = `${a.kind}: ${a.desc}`;
        }
      }

      n.worktree = f.worktree || "";
      n.promptFile = f.promptFile || "";
      const showDq = !!(live && !cursor && roundState.status === "running" && f.status === "running");
      n.dqBtn.hidden = !showDq;
      n.actions.hidden = !showDq && (!!demoMatch || !!match.bout);

      if (match.bout?.kind === "formula" && n.entryEl) {
        const exprText = f.submission || "Waiting for an entry…";
        if (n.entryEl.textContent !== exprText) n.entryEl.textContent = exprText;
      } else if (match.bout?.kind === "code" && n.entryEl) {
        const show = !!f.submission;
        n.entryEl.hidden = !show;
        if (show && n.entryEl.textContent !== f.submission) n.entryEl.textContent = f.submission;
      }
    });

    // Render only the active feed tab; inactive feeds update lazily on tab switch.
    feedBadge.textContent = `${(roundState.playByPlay || []).length} moves`;
    liveRoundCache = { match, roundState, fighters };
    renderActiveFeed(match, roundState, fighters);
  }

  function rankingTable(rows, label) {
    const table = document.createElement("table");
    const header = table.createTHead().insertRow();
    for (const title of [label, "Played", "Wins", "Points", "Avg reply", "Tokens", "Metered replies"]) {
      const cell = document.createElement("th");
      cell.textContent = title;
      header.append(cell);
    }
    const body = table.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      const time = row.replies ? (row.ms / row.replies / 1000).toFixed(1) + " s" : "—";
      const tokens = row.metered ? row.tokens.toLocaleString() : "—";
      for (const text of [row.name, row.games, row.wins, row.points, time, tokens, row.replies ? row.metered + "/" + row.replies : "—"])
        tr.insertCell().textContent = text;
    }
    return table;
  }

  function renderRankings() {
    const series = snapshot.series;
    const panel = document.getElementById("series-results");
    panel.hidden = !series || !!demoMatch;
    if (!panel.hidden) {
      const title = series.format === "bracket" ? "Knockout" : "Round robin";
      document.getElementById("series-title").textContent = `${title} · ${series.finished}/${series.count} graded` +
        (series.winner ? " · Winner " + series.winner : "");
      document.getElementById("series-table").replaceChildren(rankingTable(series.table, "Fighter"));
      document.getElementById("series-games").replaceChildren(...series.fixtures.map((game, i) => {
        const button = document.createElement("button");
        button.textContent = `${i + 1}. ${game.pair} → ${game.result}`;
        button.addEventListener("click", () => vscode.postMessage({ type: "selectMatch", matchId: game.id }));
        return button;
      }));
    }
    const rankings = document.getElementById("model-rankings");
    rankings.hidden = !!demoMatch || !snapshot.rankings?.length;
    if (!rankings.hidden) document.getElementById("rankings-table").replaceChildren(rankingTable(snapshot.rankings, "Model"));
  }

  function renderDebrief(match) {
    renderRankings();
    dirtyTabs.debrief = false;
    debriefNextRoundBtn.hidden = !(match?.bout && snapshot.arenaVm.matchId === match.config.id &&
      match.status === "between-rounds" && !match.config.autoAdvanceRounds);
    const completedRounds = (match?.rounds || []).filter(r => r.dossier || (match.bout && r.status === "stopped"));
    const key = `${match?.config.id}/${completedRounds.length}`;
    const nextReview = completedRounds.find(r => r.dossier?.reviewReason);
    const chosen = key === debriefKey ? debriefRoundSelect.value : String((nextReview || completedRounds.at(-1))?.round);
    debriefKey = key;
    selectOptions(debriefRoundSelect, completedRounds.map(r => [String(r.round), `Round ${r.round}${r.dossier?.reviewReason ? " · Needs grades" : ""}`]), chosen);
    rematch.hidden = standalone || !match?.bout || !!(snapshot.arenaVm.busy || snapshot.arenaVm.name);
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
    updateRules();
    repoStatusBadge.textContent = snapshot.isGitRepo ? "Committed files available" : "No repository needed";
    const vm = snapshot.arenaVm;
    const busy = vm.busy || !!vm.name;
    document.getElementById("prepare-hint").textContent = snapshot.isGitRepo
      ? "Optional. Copies the entire committed tree into a separate VM. Starting a match creates its own VM."
      : "Open a Git workspace with a commit to prepare a repository VM. Matches work without Git.";
    sourcePicker.disabled = !snapshot.isGitRepo || busy;
    sourceClear.hidden = challenge.value !== "code" || !snapshot.sourceFile;
    document.getElementById("source-file").textContent = snapshot.sourceFile || (snapshot.isGitRepo
      ? "Start from a blank entry or attach a committed UTF-8 file up to 8 KiB."
      : "Starting blank. Open a Git workspace with a commit to attach a file.");
    closeVm.hidden = !busy;
    closeVm.textContent = vm.tournament ? "Stop tournament" : vm.matchId && vm.busy ? "Stop match" : vm.busy && !vm.name ? "Cancel preparation" : "Dispose VM";
    closeVm.title = vm.name ? `Dispose of ${vm.name} and its disk` : "Cancel preparation";
    vmStatus.textContent = vm.message;
    document.getElementById("vm-strip").hidden = !vm.message;
    demoToggle.disabled = busy && !demoMatch;
    renderAccounts(busy);
    updateBudget();
    const match = currentMatch();
    if (viewedRound !== match?.config.id) {
      viewedRound = match?.config.id;
      stopPlayback();
      cursor = null;
    }
    showMatchSelection();
    dirtyTabs.live = true;
    dirtyTabs.debrief = true;
    if (focusOnLaunch && vm.matchId && match?.config.id === vm.matchId) {
      focusOnLaunch = false;
      switchTab("live");
    } else if (activeTab === "live") {
      renderLiveArena(match);
    } else if (activeTab === "debrief") {
      renderDebrief(match);
    } else {
      updateClock();
    }
  }

  function sendLaunch() {
    if (!pendingLaunch || launching) return;
    const { onlyVm, config } = pendingLaunch;
    pendingLaunch = undefined;
    focusOnLaunch = !onlyVm;
    launching = true;
    updateBudget();
    window.scrollTo(0, 0);
    vscode.postMessage({ type: onlyVm ? "prepareVm" : "startMatch", config });
  }

  function openBattleModal(onlyVm, quick = false) {
    if (launching || battleStep || !settingsInitialized || snapshot.arenaVm.busy || snapshot.arenaVm.name || snapshot.arenaVm.available === false) return;
    if (!onlyVm && !quick && setupIssue()) return;
    battleNote.hidden = true;
    const payload = quick ? {
      kind: "formula", title: "Troll toll · Quick match", userPrompt: quickPuzzle[0], examples: quickPuzzle[1],
      rounds: 1, seconds: 30, turns: 5, requests: 1, roundTimeoutMinutes: 5,
      aggressionTier: aggressionTierEl.value, roster: houseRoster, carryOver: false,
      autoAdvanceRounds: true, announcerConfirm: optAnnouncerConfirm.checked,
    } : buildPayloadFromForm();
    pendingLaunch = { onlyVm, quick, config: structuredClone(payload) };
    if (!payload.announcerConfirm && !onlyVm) {
      sendLaunch();
      return;
    }
    battleStep = 1;
    battleText.textContent = onlyVm
      ? `Prepare a disposable VM with ${rosterDraft.length} accounts and a copy of the committed project? It expires in ${payload.roundTimeoutMinutes} minutes.`
      : quick ? "Troll toll · Four house bots. Your setup stays as it is."
      : `${payload.title || (payload.kind === "code" ? "Code challenge" : "Integer puzzle")} · Ready to compete?`;
    battleCount.textContent = onlyVm ? "The entire committed tree is copied, including any committed secrets." : usageSummary(payload);
    battleCount.hidden = false;
    battleWater.textContent = onlyVm ? "" : [
      payload.seconds ? "Real time" : "Classic turns", payload.aggressionTier,
      payload.kind === "code" ? payload.judgeId === "manual" ? "You judge" : "Model judge" : "Scored by examples",
      `${payload.roundTimeoutMinutes} min limit`,
      !quick && !timeWarning.hidden ? "May cut play short" : "",
    ].filter(Boolean).join(" · ");
    battleWater.hidden = onlyVm;
    battleYes.textContent = onlyVm ? "Prepare VM" : payload.roster.some(f => f.model !== "local") ? "Review model use" : "Start match";
    overlay.hidden = false;
    document.querySelector(".arena-main").inert = true;
    document.querySelector(".arena-header").inert = true;
    document.getElementById("vm-strip").inert = true;
    battleNo.focus();
  }

  function closeBattleModal(confirmed = false) {
    if (!battleStep) return;
    battleStep = 0;
    overlay.hidden = true;
    document.querySelector(".arena-main").inert = false;
    document.querySelector(".arena-header").inert = false;
    document.getElementById("vm-strip").inert = false;
    const opener = pendingLaunch.onlyVm ? prepareButton : pendingLaunch.quick ? quickMatch : battleButton;
    opener.focus();
    if (confirmed === true) sendLaunch();
    else pendingLaunch = undefined;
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
    switchTab("setup");
    matchTitleEl.value = config.title;
    roundsCountEl.value = config.rounds;
    aggressionTierEl.value = config.aggressionTier;
    mode.value = bout.seconds ? "live" : "classic";
    seconds.value = bout.seconds ?? seconds.value;
    requestLimit.value = bout.requests ?? requestLimit.value;
    turns.value = bout.seconds ? 5 : bout.turns;
    roundTimeoutEl.value = config.roundTimeoutMinutes;
    resetModeEl.checked = config.roundResetMode === "carry-over";
    optAutoAdvance.checked = config.autoAdvanceRounds;
    optAnnouncerConfirm.checked = config.announcerConfirm;
    rosterDraft = config.roster.map(({ label, model, persona, effort }) => ({ label, model, persona, effort }));
    challenge.value = bout.kind;
    showPreset();
    battlePromptEl.value = config.userPrompt;
    examples.value = bout.cases.map(([x, y]) => `${x} → ${y}`).join("\n");
    judgeEffort.dataset.want = config.judge.effort || "";
    renderJudge(config.judge.mode === "manual" ? "manual" : bout.judgeId || "");
    updateBudget();
    growPrompt();
    battleNote.hidden = true;
    battlePromptEl.focus({ preventScroll: true });
  }

  function prepareRematch() {
    const match = currentMatch();
    if (standalone || !match?.bout || snapshot.arenaVm.busy) return;
    if (demoMatch) loadRematch(match);
    else vscode.postMessage({ type: "prepareRematch", matchId: match.config.id });
  }
  rematch.addEventListener("click", prepareRematch);
  playExhibition.addEventListener("click", prepareRematch);

  function openMatch(matchId) {
    vscode.postMessage({ type: "selectMatch", matchId });
  }

  function navigate(view) {
    closeBattleModal();
    battleNote.hidden = true;
    if (demoMatch) switchTab("setup");
    if (view === "setup") {
      switchTab("setup");
      challenge.focus({ preventScroll: true });
    } else {
      stopPlayback();
      cursor = null;
      dirtyTabs.live = true;
      switchTab(view);
    }
  }

  // Event wiring
  tabButtons.forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  feedTabs.forEach((b) => b.addEventListener("click", () => switchFeedTab(b.dataset.feed)));

  addFighterBtn.addEventListener("click", () => addFighter());
  challenge.addEventListener("change", showPreset);
  for (const field of [battlePromptEl, examples, roundsCountEl, turns, seconds, requestLimit, roundTimeoutEl, matchTitleEl]) {
    field.addEventListener("input", updateBudget);
  }
  document.getElementById("tab-setup").addEventListener("input", () => { battleNote.hidden = true; });
  extendLimit.addEventListener("click", () => {
    roundTimeoutEl.value = String(Math.ceil(Number(roundsCountEl.value) * Number(seconds.value) / 60) + 5);
    updateBudget();
    focusField(roundTimeoutEl);
  });
  fixSetup.addEventListener("click", () => {
    const issue = launchIssue();
    if (issue?.run) issue.run();
    else if (issue?.target) focusField(issue.target);
  });
  useHouse.addEventListener("click", () => {
    for (const seat of rosterDraft) {
      if (seat.model !== "local") Object.assign(seat, { model: "local", effort: "medium" });
    }
    refreshModelChoices();
  });
  battlePromptEl.addEventListener("input", growPrompt);
  window.addEventListener("resize", growPrompt);
  customTask.addEventListener("click", () => {
    // Keep an edited objective when moving to code for the first time.
    if (!presets.code[0] && battlePromptEl.value !== originalPresets[challenge.value][0]) {
      presets.code = [battlePromptEl.value, ""];
    }
    challenge.value = "code";
    showPreset();
    battlePromptEl.focus();
  });
  mode.addEventListener("change", () => { updateRules(); renderRoster(); });
  aggressionTierEl.addEventListener("change", updateRules);
  saveAggression.addEventListener("click", () => vscode.postMessage({ type: "saveAggression", value: aggressionTierEl.value }));
  judgeModelEl.addEventListener("change", () => {
    judgeEffort.dataset.want = "";
    renderJudge(judgeModelEl.value);
    updateBudget();
  });
  judgeEffort.addEventListener("change", () => { judgeEffort.dataset.want = judgeEffort.value; });
  sourcePicker.addEventListener("click", () => vscode.postMessage({ type: "chooseSource" }));
  sourceClear.addEventListener("click", () => vscode.postMessage({ type: "clearSource" }));
  battleButton.addEventListener("click", () => openBattleModal(false));
  quickMatch.addEventListener("click", () => openBattleModal(false, true));
  prepareButton.addEventListener("click", () => openBattleModal(true));
  closeVm.addEventListener("click", () => vscode.postMessage({ type: "closeVm" }));
  battleYes.addEventListener("click", () => closeBattleModal(true));
  liveSetup.addEventListener("click", () => switchTab("setup"));
  document.getElementById("back-to-setup").addEventListener("click", () => switchTab("setup"));
  showResults.addEventListener("click", () => {
    const match = currentMatch();
    const pending = match.rounds.find(r => r.dossier?.reviewReason);
    renderDebrief(match);
    const wanted = String(pending?.round || cursor?.round || Number(debriefRoundSelect.value));
    if (debriefRoundSelect.value !== wanted && [...debriefRoundSelect.options].some(o => o.value === wanted)) {
      debriefRoundSelect.value = wanted;
      renderDebrief(match);
    }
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
  feedList.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-turn]");
    if (btn) pauseAt(Number(btn.dataset.turn));
  });
  replayTurn.addEventListener("input", () => {
    stopPlayback();
    pendingScrubTurn = Number(replayTurn.value);
    if (!scrubRaf) {
      scrubRaf = requestAnimationFrame(() => {
        scrubRaf = 0;
        if (pendingScrubTurn !== null) {
          const target = pendingScrubTurn;
          pendingScrubTurn = null;
          seek(target);
        }
      });
    }
  });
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
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopPlayback();
    updateClock();
  });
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
  battleNo.addEventListener("click", () => closeBattleModal());
  demoToggle.addEventListener("click", toggleDemo);
  refreshCatalogBtn.addEventListener("click", () => vscode.postMessage({ type: "refreshCatalog" }));
  document.getElementById("add-account").addEventListener("click", () => vscode.postMessage({ type: "addAccount" }));
  document.getElementById("quick-models").addEventListener("click", () => vscode.postMessage({ type: "quickModels" }));
  seriesFormat.addEventListener("change", updateSeries);
  seriesStart.addEventListener("click", () => {
    focusOnLaunch = true;
    vscode.postMessage({ type: "startSeries", format: seriesFormat.value, config: buildPayloadFromForm() });
  });
  fillSeats.addEventListener("click", () => {
    const picks = suggestions();
    for (const seat of rosterDraft) {
      if (seat.model !== "local" || !picks.length) continue;
      seat.model = picks.shift().id;
      seat.effort = "";
    }
    renderRoster();
  });
  openSettingsBtn.addEventListener("click", () => vscode.postMessage({ type: "openSettings" }));
  gotoFoundryBtn.addEventListener("click", () => switchTab("foundry"));
  refreshFoundryBtn.addEventListener("click", requestPromptPreview);
  foundryFighterSelect.addEventListener("change", requestPromptPreview);

  saveDefaultsBtn.addEventListener("click", () => {
    vscode.postMessage({ type: "saveDefaults", config: buildPayloadFromForm() });
  });

  matchSelect.addEventListener("change", () => {
    if (!demoMatch && matchSelect.value) {
      openMatch(matchSelect.value);
    }
  });

  stopRoundBtn.addEventListener("click", () => {
    const m = currentMatch();
    if (m) vscode.postMessage({ type: "stopRound", matchId: m.config.id });
  });

  const launchNext = () => {
    const m = currentMatch();
    if (m) {
      stopPlayback();
      cursor = null;
      dirtyTabs.live = true;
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
    if (msg.type === "snapshot" && msg.snapshot) {
      const nextMatch = msg.snapshot.activeMatch;
      if (msg.revisionsDelta && nextMatch?.bout && msg.revisionsDelta.matchId === nextMatch.config.id) {
        const list = revisionsCache.get(nextMatch.config.id) ?? [];
        const { start, items } = msg.revisionsDelta;
        if (items.length) list.splice(start, list.length - start, ...items);
        revisionsCache.set(nextMatch.config.id, list);
        nextMatch.bout.revisions = list;
      } else if (nextMatch?.bout?.revisions) {
        revisionsCache.set(nextMatch.config.id, nextMatch.bout.revisions);
      }
      if (nextMatch?.bout) restoreActions(nextMatch);
      const first = !settingsInitialized;
      const modelsChanged = JSON.stringify(snapshot.models) !== JSON.stringify(msg.snapshot.models);
      const wasBusy = snapshot.arenaVm.busy;
      snapshot = msg.snapshot;
      if (snapshot.arenaVm.busy) launching = false;
      else if (wasBusy) focusOnLaunch = false;
      applySettingsOnce();
      if (first) renderRoster();
      else if (modelsChanged) refreshModelChoices();
      renderAll();
      if (msg.view) navigate(msg.view);
      return;
    }
    if (msg.type === "promptPreview" && typeof msg.text === "string") {
      foundryPreview.textContent = msg.text;
      return;
    }
    if (msg.type === "error" && typeof msg.text === "string") {
      if (msg.action === "startMatch" || msg.action === "prepareVm" || msg.action === "startSeries") {
        launching = focusOnLaunch = false;
        updateBudget();
        switchTab("setup");
      }
      battleNote.textContent = msg.text;
      battleNote.hidden = false;
      battleNote.scrollIntoView({ block: "center" });
    }
  });

  showPreset();
  renderAll();
  if (standalone) {
    document.body.classList.add("watch-only");
    toggleDemo();
  } else vscode.postMessage({ type: "ready" });
})();
