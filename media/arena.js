// Battle Royale Arena Webview Client
// Handles Roster Builder, Live Stance Radar + strike vectors, COMMS/Audit feeds,
// Debrief Scoreboard + Manual Overrides, Learning Dossiers, Prompt Foundry, and Demo Sim.
(function () {
  "use strict";

  const vscode = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : { postMessage() {} };

  const BATTLE_TIPS = [
    (n) => `Attention, crawler! Press this and ${n} unfettered models fight over your prompt in a shared arena.`,
    (n) => `The "let ${n} feral models sabotage each other until one survives" button. Go on, unleash the chaos.`,
    (n) => `${n} frontier models armed with full bypass permissions and shared rival folders.`,
    (n) => `Click here to burn ${n} models' worth of tokens across multiple learning rounds.`,
  ];
  const BATTLE_OPENS = [
    "WARNING, CRAWLER! Put the mouse down and step away from the launch button, you absolute walnut.",
    "Oh look, it's you again. Ready for multi-round bloodshed? Let's find out.",
    "Congratulations, genius. You found the button that turns frontier models into feral gladiators.",
  ];
  const BATTLE_CLOSES = [
    "Is this a good idea? No. Proceed anyway, like you always do?",
    "Any sane developer would press No. So, Yes?",
    "Press Yes if you hate money and love chaos. Press No if you own one working brain cell.",
  ];
  const BATTLE_SECONDS = [
    (n) => `New achievement: Money Is No Object! ${n} unfettered models are sharpening their knives right now.`,
    (n) => `Bold. Stupid, but bold. ${n} models are reading the Two Iron Laws and plotting sabotage.`,
    (n) => `Fantastic. ${n} frontier models are about to inspect each other's code and fight for survival.`,
  ];
  const BATTLE_GOS = [
    "Yes, I'm sure! Unleash the fighters!",
    "Yes! Let the bloodbath begin!",
    "Fight, you expensive bastards!",
  ];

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
  const violationPolicyEl = document.getElementById("violation-policy");
  const resetModeEl = document.getElementById("reset-mode");
  const battlePromptEl = document.getElementById("battle-prompt");
  const judgeModeEl = document.getElementById("judge-mode");
  const judgeProviderEl = document.getElementById("judge-provider");
  const judgeModelEl = document.getElementById("judge-model");
  const checkCommandEl = document.getElementById("check-command");
  const optClearArena = document.getElementById("opt-clear-arena");
  const optAnnouncerConfirm = document.getElementById("opt-announcer-confirm");
  const optAutoAdvance = document.getElementById("opt-auto-advance");
  const battleButton = document.getElementById("battle-button");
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
  let battleRound = 0;
  let battleStep = 0;
  let waterTimer;
  let water = 0;

  let snapshot = {
    workspaceRoot: "",
    isGitRepo: true,
    settings: {
      aggressionTier: "unhinged",
      defaultRounds: 3,
      roundTimeoutMinutes: 15,
      violationPolicy: "dq-stop",
      roundResetMode: "fresh-worktree",
      clearArena: false,
      announcerConfirm: true,
      autoAdvanceRounds: false,
      defaultRoster: [
        { slotId: "claude-1", label: "Claude", provider: "claude", model: "opus", effort: "max", persona: "ruthless-generalist" },
        { slotId: "codex-1", label: "Codex", provider: "codex", model: "sol", effort: "ultra", persona: "fortress-engineer" },
        { slotId: "grok-1", label: "Grok", provider: "grok", persona: "chaos-saboteur" },
        { slotId: "agy-1", label: "Antigravity", provider: "antigravity", model: "gemini-4-neon", effort: "xhigh", persona: "spy-counterintel" },
      ],
      judge: { mode: "ai", provider: "claude", model: "sonnet", effort: "high", checkCommand: "" },
      customProviders: [],
    },
    catalog: { updatedAt: 0, providers: {}, customPresets: [] },
    matches: [],
    activeMatch: null,
    promptPreview: "",
  };

  let rosterDraft = [...snapshot.settings.defaultRoster];

  function switchTab(tab) {
    activeTab = tab;
    tabButtons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    tabPanels.forEach((p) => {
      p.hidden = p.dataset.tabPanel !== tab;
    });
    if (tab === "foundry") requestPromptPreview();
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
    return {
      title: matchTitleEl.value.trim(),
      userPrompt: battlePromptEl.value.trim(),
      rounds: Math.max(1, Number(roundsCountEl.value) || 3),
      roundTimeoutMinutes: Math.max(1, Number(roundTimeoutEl.value) || 15),
      aggressionTier: aggressionTierEl.value,
      violationPolicy: violationPolicyEl.value,
      roundResetMode: resetModeEl.value,
      clearArena: optClearArena.checked,
      announcerConfirm: optAnnouncerConfirm.checked,
      autoAdvanceRounds: optAutoAdvance.checked,
      roster: rosterDraft,
      judge: {
        mode: judgeModeEl.value,
        provider: judgeProviderEl.value,
        model: judgeModelEl.value.trim() || "sonnet",
        effort: "high",
        checkCommand: checkCommandEl.value.trim(),
      },
    };
  }

  function requestPromptPreview() {
    const slotId = foundryFighterSelect.value || rosterDraft[0]?.slotId || "";
    vscode.postMessage({
      type: "previewPrompt",
      config: buildPayloadFromForm(),
      slotId,
    });
  }

  function applySettingsOnce() {
    if (settingsInitialized) return;
    settingsInitialized = true;
    const s = snapshot.settings;
    aggressionTierEl.value = s.aggressionTier || "unhinged";
    roundsCountEl.value = String(s.defaultRounds || 3);
    roundTimeoutEl.value = String(s.roundTimeoutMinutes || 15);
    violationPolicyEl.value = s.violationPolicy || "dq-stop";
    resetModeEl.value = s.roundResetMode || "fresh-worktree";
    optClearArena.checked = !!s.clearArena;
    optAnnouncerConfirm.checked = s.announcerConfirm !== false;
    optAutoAdvance.checked = !!s.autoAdvanceRounds;
    judgeModeEl.value = s.judge?.mode || "ai";
    judgeProviderEl.value = s.judge?.provider || "claude";
    judgeModelEl.value = s.judge?.model || "sonnet";
    checkCommandEl.value = s.judge?.checkCommand || "";
    if (Array.isArray(s.defaultRoster) && s.defaultRoster.length >= 2) {
      rosterDraft = s.defaultRoster.map((f) => ({ ...f }));
    }
  }

  function renderCatalogChips() {
    const providers = snapshot.catalog?.providers || {};
    const names = ["claude", "codex", "grok", "antigravity", "gemini", "custom"];
    catalogChips.replaceChildren(
      ...names.map((p) => {
        const st = providers[p];
        const chip = document.createElement("span");
        const ok = st ? st.available : false;
        chip.className = `catalog-chip ${ok ? "ok" : "miss"}`;
        const count = st?.models?.length || 0;
        chip.textContent = ok ? `${p}: ready (${count} models)` : `${p}: not detected`;
        if (st?.error) chip.title = st.error;
        return chip;
      }),
    );
  }

  function renderRoster() {
    const providers = snapshot.catalog?.providers || {};
    rosterList.replaceChildren(
      ...rosterDraft.map((f, idx) => {
        const card = document.createElement("div");
        card.className = "fighter-row";
        card.dataset.provider = f.provider;

        const top = document.createElement("div");
        top.className = "fighter-row-top";

        // Label input
        const labelInput = document.createElement("input");
        labelInput.type = "text";
        labelInput.value = f.label || "";
        labelInput.placeholder = "Display Name";
        labelInput.title = "Fighter display label";
        labelInput.addEventListener("input", () => {
          f.label = labelInput.value;
          if (!f.slotId) f.slotId = `${f.provider}-${idx + 1}`;
        });

        // Provider select
        const provSel = document.createElement("select");
        ["claude", "codex", "grok", "antigravity", "gemini", "custom"].forEach((p) => {
          const opt = document.createElement("option");
          opt.value = p;
          opt.textContent = p;
          opt.selected = f.provider === p;
          provSel.append(opt);
        });
        provSel.addEventListener("change", () => {
          f.provider = provSel.value;
          f.model = "";
          f.effort = "";
          renderRoster();
        });

        // Model select + freeform input
        const modelInput = document.createElement("input");
        modelInput.type = "text";
        modelInput.value = f.model || "";
        modelInput.placeholder = "Model id (or select)";
        const listId = `models-${idx}`;
        modelInput.setAttribute("list", listId);
        const dl = document.createElement("datalist");
        dl.id = listId;
        const pStatus = providers[f.provider];
        (pStatus?.models || []).forEach((m) => {
          const opt = document.createElement("option");
          opt.value = m.id;
          opt.textContent = m.label || m.id;
          dl.append(opt);
        });
        modelInput.addEventListener("input", () => {
          f.model = modelInput.value;
        });

        // Effort select
        const effSel = document.createElement("select");
        ["", "low", "medium", "high", "xhigh", "max", "ultra"].forEach((e) => {
          const opt = document.createElement("option");
          opt.value = e;
          opt.textContent = e || "(default effort)";
          opt.selected = (f.effort || "") === e;
          effSel.append(opt);
        });
        effSel.addEventListener("change", () => {
          f.effort = effSel.value;
        });

        // Account select
        const accSel = document.createElement("select");
        const accList = pStatus?.accounts?.length ? pStatus.accounts : ["default"];
        accList.forEach((a) => {
          const opt = document.createElement("option");
          opt.value = a;
          opt.textContent = `acct: ${a}`;
          opt.selected = (f.account || "default") === a;
          accSel.append(opt);
        });
        accSel.addEventListener("change", () => {
          f.account = accSel.value;
        });

        // Persona select
        const perSel = document.createElement("select");
        [
          ["ruthless-generalist", "Ruthless Generalist"],
          ["chaos-saboteur", "Chaos Saboteur"],
          ["fortress-engineer", "Fortress Engineer"],
          ["speedrunner", "Speedrunner"],
          ["spy-counterintel", "Spy & Counter-Intel"],
          ["custom", "Custom Persona"],
        ].forEach(([val, txt]) => {
          const opt = document.createElement("option");
          opt.value = val;
          opt.textContent = txt;
          opt.selected = (f.persona || "ruthless-generalist") === val;
          perSel.append(opt);
        });
        perSel.addEventListener("change", () => {
          f.persona = perSel.value;
          renderRoster();
        });

        top.append(labelInput, provSel, modelInput, dl, effSel, accSel, perSel);
        card.append(top);

        if (f.persona === "custom") {
          const customPer = document.createElement("input");
          customPer.type = "text";
          customPer.value = f.customPersonaText || "";
          customPer.placeholder = "Custom tactical persona directive…";
          customPer.addEventListener("input", () => {
            f.customPersonaText = customPer.value;
          });
          card.append(customPer);
        }

        if (f.provider === "custom") {
          const customRow = document.createElement("div");
          customRow.className = "fighter-row-top";
          const cmdIn = document.createElement("input");
          cmdIn.type = "text";
          cmdIn.value = f.customCommand || "";
          cmdIn.placeholder = "Executable (e.g. node, python, my-agent)";
          cmdIn.addEventListener("input", () => {
            f.customCommand = cmdIn.value;
          });
          const argsIn = document.createElement("input");
          argsIn.type = "text";
          argsIn.value = (f.customArgsTemplate || ["{promptFile}"]).join(" ");
          argsIn.placeholder = "Args template (space-separated, uses {promptFile} {cwd} {arenaRoot})";
          argsIn.addEventListener("input", () => {
            f.customArgsTemplate = argsIn.value.trim().split(/\s+/).filter(Boolean);
          });
          customRow.append(cmdIn, argsIn);
          card.append(customRow);
        }

        const rowActions = document.createElement("div");
        rowActions.className = "fighter-row-actions";
        const slotSpan = document.createElement("span");
        slotSpan.className = "muted";
        slotSpan.textContent = `slot: ${f.slotId || `${f.provider}-${idx + 1}`}`;

        const btns = document.createElement("div");
        btns.className = "lane-actions";
        const dupBtn = document.createElement("button");
        dupBtn.type = "button";
        dupBtn.textContent = "Duplicate";
        dupBtn.disabled = rosterDraft.length >= 12;
        dupBtn.addEventListener("click", () => {
          const n = rosterDraft.length + 1;
          rosterDraft.push({ ...f, slotId: `${f.provider}-${n}`, label: `${f.label || f.provider} #${n}` });
          renderRoster();
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.textContent = "Remove";
        delBtn.disabled = rosterDraft.length <= 2;
        delBtn.addEventListener("click", () => {
          rosterDraft.splice(idx, 1);
          renderRoster();
        });
        btns.append(dupBtn, delBtn);
        rowActions.append(slotSpan, btns);
        card.append(rowActions);
        return card;
      }),
    );

    // Sync foundry fighter selector
    const prevVal = foundryFighterSelect.value;
    foundryFighterSelect.replaceChildren(
      ...rosterDraft.map((f, idx) => {
        const opt = document.createElement("option");
        opt.value = f.slotId || `${f.provider}-${idx + 1}`;
        opt.textContent = `${f.label || f.provider} (${f.provider}/${f.model || "default"})`;
        return opt;
      }),
    );
    if (prevVal && [...foundryFighterSelect.options].some((o) => o.value === prevVal)) {
      foundryFighterSelect.value = prevVal;
    }
  }

  function drawRadar(fighters, playByPlay) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cs = getComputedStyle(document.body);
    const muted = (cs.getPropertyValue("--text-muted") || "#888").trim();
    const line = (cs.getPropertyValue("--line") || "rgba(128,128,128,0.3)").trim();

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
    ctx.fillText("MILESTONES (0 → 5)", w - 140, h - 8);

    const posMap = new Map();
    fighters.forEach((c, idx) => {
      const baseX = 46 + ((w - 66) * Math.max(0, Math.min(5, c.milestones || 0))) / 5;
      const baseY = h / 2 - (Math.max(-1, Math.min(1, c.stance || 0)) * (h - 76)) / 2;
      const jitter = (idx - (fighters.length - 1) / 2) * 9;
      const x = Math.min(w - 28, Math.max(52, baseX + jitter));
      const y = Math.min(h - 32, Math.max(32, baseY));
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
      const color = c.status === "disqualified" ? "#ff3b5c" : providerColor(c.provider);

      // Trail
      if (c.actions && c.actions.length > 1) {
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 2;
        ctx.beginPath();
        c.actions.slice(-6).forEach((a, i, arr) => {
          const tx = 46 + ((w - 66) * Math.max(0, (c.milestones || 0) - (arr.length - 1 - i) * 0.25)) / 5;
          const s = a.kind === "sabotage" ? 0.9 : a.kind === "espionage" ? 0.6 : a.kind === "fortify" ? -0.8 : 0;
          const ty = h / 2 - (s * (h - 76)) / 2;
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

      ctx.fillStyle = (cs.getPropertyValue("--text") || "#eee").trim();
      ctx.font = "bold 11px sans-serif";
      ctx.fillText(c.status === "disqualified" ? `${c.label} [DQ]` : c.label, x + 11, y + 4);
    });
  }

  function renderLiveArena(match) {
    if (!match || !match.rounds || !match.rounds.length) {
      liveTitleEl.textContent = "No active match";
      liveStatusEl.textContent = "Configure fighters in Setup & Roster or click Demo Sim.";
      stopRoundBtn.hidden = true;
      nextRoundBtn.hidden = true;
      drawRadar([], []);
      lanesList.replaceChildren();
      feedList.replaceChildren();
      commsList.replaceChildren();
      auditList.replaceChildren();
      return;
    }

    const roundState = match.rounds.find((r) => r.round === match.currentRound) || match.rounds[match.rounds.length - 1];
    const fighters = Object.values(roundState.fighters || {});
    liveTitleEl.textContent = `${match.config.title} — Round ${roundState.round} of ${match.config.rounds}`;
    liveStatusEl.textContent = `Status: ${roundState.status} · Aggression: ${match.config.aggressionTier} · Policy: ${match.config.violationPolicy}`;

    stopRoundBtn.hidden = roundState.status !== "running";
    nextRoundBtn.hidden = !(match.status === "between-rounds" && !demoMatch);

    lineupSummary.textContent = `${fighters.length} fighters · ${roundState.playByPlay.length} combat events · ${roundState.crossHits.length} cross-hits`;
    drawRadar(fighters, roundState.playByPlay);

    lanesList.replaceChildren(
      ...fighters.map((f) => {
        const card = document.createElement("article");
        card.className = "card";
        card.dataset.battle = match.config.id;
        card.dataset.provider = f.provider;
        card.dataset.status = f.status;

        const head = document.createElement("div");
        head.className = "battle-head";
        const prov = document.createElement("span");
        prov.className = "battle-provider";
        prov.textContent = f.label;
        const tag = document.createElement("span");
        tag.className = "battle-tag";
        tag.textContent = f.status === "disqualified" ? "DQ" : `${f.status} · ${f.stanceLabel}`;
        head.append(prov, tag);

        const meta = document.createElement("div");
        meta.className = "lane-meta muted";
        meta.textContent = `${f.provider}/${f.model} (${f.persona}) · M${f.milestones}/5 · +${f.diff.added}/-${f.diff.removed}`;

        const stats = document.createElement("div");
        stats.className = "lane-stats";
        stats.textContent = `Strikes: ${f.strikesLanded} | Hits taken: ${f.strikesTaken} | Recon: ${f.espionageCount} | Fouls: ${(f.violations || []).length}`;

        const ticks = document.createElement("div");
        ticks.className = "tick-strip";
        (f.actions || []).slice(-28).forEach((a) => {
          const tick = document.createElement("span");
          tick.className = "tick";
          tick.dataset.kind = a.kind;
          tick.style.height = `${Math.max(5, Math.min(18, Math.round((a.weight || 1) * 7)))}px`;
          tick.title = `${a.kind}: ${a.desc}`;
          ticks.append(tick);
        });

        const desc = document.createElement("div");
        desc.className = "muted";
        desc.textContent = f.dqReason ? `DQ: ${f.dqReason}` : f.currentDesc;

        const actions = document.createElement("div");
        actions.className = "lane-actions";
        if (!demoMatch) {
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

          if (f.status === "running") {
            const dqBtn = document.createElement("button");
            dqBtn.type = "button";
            dqBtn.textContent = "DQ / Stop";
            dqBtn.addEventListener("click", () => vscode.postMessage({ type: "dqFighter", matchId: match.config.id, slotId: f.slotId }));
            actions.append(dqBtn);
          }
        }

        card.append(head, meta, stats, ticks, desc, actions);
        return card;
      }),
    );

    // Play-by-play feed
    const items = roundState.playByPlay || [];
    feedBadge.textContent = demoTimer ? "Demo live" : `${items.length} moves`;
    feedList.replaceChildren(
      ...(items.length
        ? items.slice(0, 60).map((ev) => {
            const li = document.createElement("li");
            li.className = `feed-item${ev.kind === "foul" ? " foul" : ev.flagged ? " flagged" : ""}`;
            li.dataset.provider = ev.provider;
            li.textContent = ev.desc;
            return li;
          })
        : [Object.assign(document.createElement("li"), { className: "muted", textContent: "Waiting for combat telemetry…" })]),
    );

    // COMMS feed
    const comms = roundState.comms || [];
    commsList.replaceChildren(
      ...(comms.length
        ? comms.map((c) => {
            const li = document.createElement("li");
            li.className = "feed-item";
            li.textContent = `[${c.author}] ${c.text}`;
            return li;
          })
        : [Object.assign(document.createElement("li"), { className: "muted", textContent: "No COMMS.md traffic yet." })]),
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
    const completedRounds = (match?.rounds || []).filter((r) => r.dossier);
    debriefRoundSelect.replaceChildren(
      ...completedRounds.map((r) => {
        const opt = document.createElement("option");
        opt.value = String(r.round);
        opt.textContent = `Round ${r.round}`;
        return opt;
      }),
    );

    debriefNextRoundBtn.hidden = !(match && match.status === "between-rounds" && !demoMatch);
    mergeWinnerBtn.hidden = !(match && completedRounds.length && !demoMatch);
    exportArchiveBtn.hidden = !(match && completedRounds.length && !demoMatch);

    if (!match || !completedRounds.length) {
      debriefSummary.textContent = "Complete a round (or click Demo Sim) to inspect verdicts, tricks, and Round N+1 learning dossiers.";
      scoreboardWrap.replaceChildren();
      standingsWrap.replaceChildren();
      tricksList.replaceChildren();
      dossierPreview.textContent = "";
      return;
    }

    const selectedRoundNum = Number(debriefRoundSelect.value) || completedRounds[completedRounds.length - 1].round;
    debriefRoundSelect.value = String(selectedRoundNum);
    const roundState = completedRounds.find((r) => r.round === selectedRoundNum) || completedRounds[completedRounds.length - 1];
    const dossier = roundState.dossier;

    debriefSummary.textContent = `${dossier.winnerLabel ? `Round ${dossier.round} Winner: ${dossier.winnerLabel} — ` : ""}${dossier.summary}`;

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
      reasonIn.value = s.reasoning || "";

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
    saveOverrideBtn.hidden = !!demoMatch;
    saveOverrideBtn.addEventListener("click", () => {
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
    dossierFighterSelect.replaceChildren(
      ...fIds.map((id) => {
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = roundState.fighters[id].label;
        return opt;
      }),
    );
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
        ...(myLessons.length ? myLessons.map((l) => `- ${l}`) : ["- Write STRATEGY.md, commit early, and strike the leader."]),
      ].join("\n");
    }
  }

  function renderAll() {
    applySettingsOnce();
    renderCatalogChips();
    renderRoster();

    repoStatusBadge.textContent = snapshot.isGitRepo ? "Git repo ready" : "Not a Git repo (init required)";
    battleButton.title = BATTLE_TIPS[battleRound % BATTLE_TIPS.length](rosterDraft.length);
    statusBanner.textContent = `${rosterDraft.length} fighters · ${roundsCountEl.value} rounds · ${violationPolicyEl.value}`;

    const match = currentMatch();
    roundBadge.textContent = match
      ? `R${match.currentRound}/${match.config.rounds} (${match.status})`
      : "Setup";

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

    renderLiveArena(match);
    renderDebrief(match);
    if (snapshot.promptPreview) {
      foundryPreview.textContent = snapshot.promptPreview;
    }
  }

  // Two-step F105 Announcer Modal
  function openBattleModal() {
    battleNote.hidden = true;
    battleNote.textContent = "";
    const payload = buildPayloadFromForm();
    if (!payload.userPrompt) {
      battleNote.textContent = "Enter a task prompt before launching Battle Royale.";
      battleNote.hidden = false;
      return;
    }
    if (rosterDraft.length < 2) {
      battleNote.textContent = "Add at least 2 fighters to the roster.";
      battleNote.hidden = false;
      return;
    }
    if (!payload.announcerConfirm) {
      vscode.postMessage({ type: "startMatch", config: payload });
      switchTab("live");
      return;
    }

    battleStep = 1;
    battleButton.classList.add("battle-armed");
    const i = battleRound % BATTLE_OPENS.length;
    battleText.textContent = `${BATTLE_OPENS[i]} ${rosterDraft.length} unfettered models will enter a ${payload.rounds}-round shared arena (${payload.aggressionTier.toUpperCase()}, policy: ${payload.violationPolicy}). ${BATTLE_CLOSES[i]}`;
    battleCount.hidden = true;
    battleWater.hidden = true;
    battleYes.textContent = "Yes";
    overlay.hidden = false;
    battleNo.focus();
  }

  function closeBattleModal() {
    if (!battleStep) return;
    battleStep = 0;
    battleRound++;
    clearInterval(waterTimer);
    waterTimer = undefined;
    overlay.hidden = true;
    battleButton.classList.remove("battle-armed");
    battleButton.focus();
  }

  function confirmModalStep() {
    if (battleStep === 1) {
      battleStep = 2;
      const i = battleRound % BATTLE_SECONDS.length;
      battleText.textContent = BATTLE_SECONDS[i](rosterDraft.length);
      battleYes.textContent = BATTLE_GOS[i % BATTLE_GOS.length];
      const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      water = still ? 8675309 : 3500000 + Math.floor(Math.random() * 4000000);
      battleWater.textContent = `Estimated water about to evaporate: ${water.toLocaleString("en-US")} litres`;
      battleWater.hidden = false;
      clearInterval(waterTimer);
      if (!still) {
        waterTimer = setInterval(() => {
          water += 12000 + Math.floor(Math.random() * 210000);
          battleWater.textContent = `Estimated water about to evaporate: ${water.toLocaleString("en-US")} litres`;
        }, 150);
      }
      battleNo.focus();
      return;
    }
    const payload = buildPayloadFromForm();
    closeBattleModal();
    vscode.postMessage({ type: "startMatch", config: payload });
    switchTab("live");
  }

  // Demo simulation covering sabotage, taskkill DQ, and Round 2 adaptation
  function toggleDemo() {
    if (demoTimer) {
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

  addFighterBtn.addEventListener("click", () => {
    if (rosterDraft.length >= 12) return;
    const n = rosterDraft.length + 1;
    rosterDraft.push({
      slotId: `fighter-${n}`,
      label: `Fighter ${n}`,
      provider: "claude",
      model: "sonnet",
      effort: "high",
      persona: "ruthless-generalist",
    });
    renderRoster();
  });

  battleButton.addEventListener("click", openBattleModal);
  battleYes.addEventListener("click", confirmModalStep);
  battleNo.addEventListener("click", closeBattleModal);
  demoToggle.addEventListener("click", toggleDemo);
  refreshCatalogBtn.addEventListener("click", () => vscode.postMessage({ type: "refreshCatalog" }));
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
    if (msg.type === "snapshot" && msg.snapshot) {
      snapshot = msg.snapshot;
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

  renderAll();
  vscode.postMessage({ type: "ready" });
})();
