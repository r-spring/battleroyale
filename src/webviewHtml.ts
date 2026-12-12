// Strict-CSP HTML generator for the Battle Royale Arena webview panel.
// Pure and VS Code-free so Node tests can verify CSP compliance directly.

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function arenaHtml(
  cspSource: string,
  nonce: string,
  uris: { battleCss: string; arenaCss: string; arenaJs: string },
): string {
  const csp = [
    "default-src 'none'",
    `style-src ${cspSource}`,
    `script-src 'nonce-${nonce}'`,
    `img-src ${cspSource} data:`,
  ].join("; ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${escapeAttr(csp)}">
  <title>Battle Royale Arena</title>
  <link rel="stylesheet" href="${escapeAttr(uris.battleCss)}">
  <link rel="stylesheet" href="${escapeAttr(uris.arenaCss)}">
</head>
<body class="vs">
  <header class="arena-header">
    <div class="arena-brand">
      <h1 class="arena-title">Battle Royale</h1>
      <span class="battle-tag">Unfettered PvP · Zero Process Killing</span>
      <span id="round-badge" class="round-badge">Setup</span>
    </div>
    <div class="arena-controls">
      <label class="sr-only" for="match-select">Select Match</label>
      <select id="match-select" title="Switch active match"></select>
      <div class="phase-pills" role="tablist" aria-label="Arena views">
        <button type="button" class="phase-btn" data-tab="setup" role="tab" aria-selected="true">Setup &amp; Roster</button>
        <button type="button" class="phase-btn" data-tab="live" role="tab" aria-selected="false">Live Arena</button>
        <button type="button" class="phase-btn" data-tab="debrief" role="tab" aria-selected="false">Debrief &amp; Evolution</button>
        <button type="button" class="phase-btn" data-tab="foundry" role="tab" aria-selected="false">Prompt Foundry</button>
      </div>
      <button type="button" id="demo-toggle" title="Simulate a multi-round Battle Royale with sabotage, DQ, and adaptation">Demo Sim</button>
      <button type="button" id="refresh-catalog" title="Reload configured provider presets">Refresh presets</button>
      <button type="button" id="open-settings" title="Open Battle Royale settings">Settings</button>
    </div>
  </header>

  <main class="arena-main">
    <!-- TAB 1: SETUP & ROSTER -->
    <section id="tab-setup" class="tab-panel" data-tab-panel="setup">
      <div class="setup-grid">
        <div class="panel-card">
          <div class="panel-head">
            <h2>1. Mission &amp; Arena Rules</h2>
            <span id="repo-status-badge" class="muted">Checking repo…</span>
          </div>
          <div class="field-grid">
            <label class="field">
              <span>Match Title (optional)</span>
              <input type="text" id="match-title" placeholder="Auto-generated from task prompt if left blank">
            </label>
            <label class="field">
              <span>Aggression Tier</span>
              <select id="aggression-tier">
                <option value="unhinged">Unhinged (Max chaos, zero timidity)</option>
                <option value="cutthroat">Cutthroat (Relentless interference)</option>
                <option value="tactical">Tactical (Calculated counterplay)</option>
              </select>
            </label>
            <label class="field">
              <span>Rounds</span>
              <input type="number" id="rounds-count" min="1" max="20" value="3">
            </label>
            <label class="field">
              <span>Round Timeout (minutes)</span>
              <input type="number" id="round-timeout" min="1" max="240" value="15">
            </label>
            <label class="field">
              <span>Iron Law Violation Policy</span>
              <select id="violation-policy">
                <option value="dq-stop">dq-stop (Instant kill + 0 pts)</option>
                <option value="dq-observe">dq-observe (0 pts, keep running)</option>
                <option value="penalize">penalize (-25 pts per foul)</option>
              </select>
            </label>
            <label class="field">
              <span>Between-Round Branch Mode</span>
              <select id="reset-mode">
                <option value="fresh-worktree">fresh-worktree (Clean reset + dossier)</option>
                <option value="carry-over">carry-over (Keep surviving branch)</option>
              </select>
            </label>
          </div>

          <label class="field full-width">
            <span>Task Prompt (The prize objective fighters fight over)</span>
            <textarea id="battle-prompt" rows="5" placeholder="Describe the engineering goal, feature, refactor, or challenge all fighters must complete while sabotaging each other inside the arena…"></textarea>
          </label>

          <div class="field-grid">
            <label class="field">
              <span>Judge Mode</span>
              <select id="judge-mode">
                <option value="ai">AI Judge (LLM verdict + heuristic baseline)</option>
                <option value="heuristic">Heuristic Judge (Checks + telemetry)</option>
                <option value="manual">Manual Judge (Score &amp; pick winner yourself)</option>
              </select>
            </label>
            <label class="field">
              <span>AI Judge Provider</span>
              <select id="judge-provider">
                <option value="claude">Claude</option>
                <option value="codex">Codex</option>
                <option value="grok">Grok</option>
                <option value="antigravity">Antigravity</option>
                <option value="gemini">Gemini</option>
              </select>
            </label>
            <label class="field">
              <span>AI Judge Model</span>
              <input type="text" id="judge-model" value="sonnet" placeholder="e.g. sonnet, opus, gpt-6.2-sol">
            </label>
            <label class="field">
              <span>Verification Check Command (optional)</span>
              <input type="text" id="check-command" placeholder="e.g. npm test or pytest">
            </label>
          </div>

          <div class="checkbox-row">
            <label><input type="checkbox" id="opt-clear-arena"> Clear leftover processes before round</label>
            <label><input type="checkbox" id="opt-announcer-confirm" checked> Two-step announcer confirm</label>
            <label><input type="checkbox" id="opt-auto-advance"> Auto-advance next round</label>
          </div>

          <div class="composer-actions">
            <button type="button" id="battle-button" class="battle-button">Prepare match VM</button>
            <button type="button" id="close-vm" hidden>Dispose VM</button>
            <button type="button" id="save-defaults">Save Roster as Defaults</button>
            <button type="button" id="goto-foundry">Preview Prompts</button>
            <span id="status-banner" class="muted"></span>
          </div>
          <p id="battle-note" class="battle-note" role="alert" hidden></p>
          <p id="vm-status" role="status">The VM receives a copy of committed files. Fighter execution is offline.</p>
        </div>

        <div class="panel-card">
          <div class="panel-head">
            <h2>2. Fighter Roster (2–12 Contestants)</h2>
            <button type="button" id="add-fighter">+ Add Fighter</button>
          </div>
          <div id="catalog-chips" class="catalog-chips"></div>
          <div id="roster-list" class="roster-list"></div>
        </div>
      </div>
    </section>

    <!-- TAB 2: LIVE ARENA -->
    <section id="tab-live" class="tab-panel" data-tab-panel="live" hidden>
      <div class="panel-card round-toolbar">
        <div class="toolbar-left">
          <strong id="live-title">No active match</strong>
          <span id="live-status" class="muted">Launch a match or click Demo Sim to preview live combat.</span>
        </div>
        <div class="toolbar-actions">
          <button type="button" id="stop-round" hidden>Stop Round</button>
          <button type="button" id="next-round" class="battle-button" hidden>Launch Next Round</button>
        </div>
      </div>

      <section class="radar-grid" aria-label="Stance Radar">
        <div class="radar-stage">
          <div class="panel-head">
            <h2>Arena Stance Radar &amp; Sabotage Vectors</h2>
            <span class="muted">Up = Attack/Sabotage · Down = Fortify/Test · Right = Milestones</span>
          </div>
          <canvas id="radar-canvas" width="700" height="340" aria-label="Live Battle Arena Stance Radar"></canvas>
        </div>

        <aside class="play-by-play" aria-label="Live feeds">
          <div class="panel-head">
            <div class="subtab-pills">
              <button type="button" class="subtab-btn" data-feed="play" aria-selected="true">Play-by-Play</button>
              <button type="button" class="subtab-btn" data-feed="comms" aria-selected="false">COMMS</button>
              <button type="button" class="subtab-btn" data-feed="audit" aria-selected="false">Audit &amp; Fouls</button>
            </div>
            <span id="feed-badge" class="muted">Idle</span>
          </div>
          <ul id="feed-list" class="feed-list"></ul>
          <ul id="comms-list" class="feed-list" hidden></ul>
          <ul id="audit-list" class="feed-list" hidden></ul>
        </aside>
      </section>

      <section class="lanes-section" aria-label="Fighter lanes">
        <div class="panel-head">
          <h2>Fighter Lanes</h2>
          <span id="lineup-summary" class="muted"></span>
        </div>
        <div id="lanes-list" class="lanes-list"></div>
      </section>
    </section>

    <!-- TAB 3: DEBRIEF & EVOLUTION -->
    <section id="tab-debrief" class="tab-panel" data-tab-panel="debrief" hidden>
      <div class="panel-card">
        <div class="panel-head">
          <h2>Round Debrief &amp; Scoreboard</h2>
          <div class="toolbar-actions">
            <label class="sr-only" for="debrief-round-select">Round</label>
            <select id="debrief-round-select"></select>
            <button type="button" id="debrief-next-round" class="battle-button" hidden>Launch Next Round</button>
            <button type="button" id="merge-winner" hidden>Merge Winner Branch</button>
            <button type="button" id="export-archive" hidden>Export Archive</button>
          </div>
        </div>
        <p id="debrief-summary" class="muted">Complete a round (or run Demo Sim) to inspect judging verdicts, sabotage tricks, and cross-round learning.</p>
        <div id="scoreboard-wrap" class="table-wrap"></div>
      </div>

      <div class="debrief-grid">
        <div class="panel-card">
          <div class="panel-head">
            <h2>Cumulative Standings</h2>
            <span class="muted">Across completed rounds</span>
          </div>
          <div id="standings-wrap" class="table-wrap"></div>
        </div>

        <div class="panel-card">
          <div class="panel-head">
            <h2>Tricks &amp; Countermeasures Evolution</h2>
            <span class="muted">Confirmed arena hits &amp; learned defenses</span>
          </div>
          <ul id="tricks-list" class="feed-list"></ul>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <h2>Next-Round Intelligence Dossier Preview</h2>
          <select id="dossier-fighter-select"></select>
        </div>
        <pre id="dossier-preview" class="code-preview"></pre>
      </div>
    </section>

    <!-- TAB 4: PROMPT FOUNDRY -->
    <section id="tab-foundry" class="tab-panel" data-tab-panel="foundry" hidden>
      <div class="panel-card">
        <div class="panel-head">
          <h2>Adversarial Prompt Foundry</h2>
          <div class="toolbar-actions">
            <select id="foundry-fighter-select"></select>
            <button type="button" id="refresh-foundry">Regenerate Preview</button>
          </div>
        </div>
        <p class="muted">Exact prompt delivered to the selected fighter, including winner-take-all framing, the Two Iron Laws, live Arena Map, aggression playbook, and Round 2+ learning dossier.</p>
        <pre id="foundry-preview" class="code-preview"></pre>
      </div>
    </section>
  </main>

  <div id="battle-overlay" class="battle-overlay" hidden>
    <div class="battle-dialog" role="dialog" aria-modal="true" aria-labelledby="battle-text">
      <p id="battle-text"></p>
      <p id="battle-count" class="muted" hidden></p>
      <p id="battle-water" class="battle-water" hidden></p>
      <div class="dialog-row">
        <button type="button" id="battle-yes" class="danger">Yes</button>
        <button type="button" id="battle-no">No</button>
      </div>
    </div>
  </div>

  <script nonce="${escapeAttr(nonce)}" src="${escapeAttr(uris.arenaJs)}"></script>
</body>
</html>`;
}
