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
      <span class="battle-tag">Coding league</span>
      <span id="round-badge" class="round-badge">Setup</span>
    </div>
    <div class="arena-controls">
      <label class="sr-only" for="match-select">Select Match</label>
      <select id="match-select" title="Switch active match"></select>
      <div class="phase-pills" role="tablist" aria-label="Arena views">
        <button type="button" class="phase-btn" data-tab="setup" role="tab" aria-selected="true">Setup &amp; Roster</button>
        <button type="button" class="phase-btn" data-tab="live" role="tab" aria-selected="false">Live Arena</button>
        <button type="button" class="phase-btn" data-tab="debrief" role="tab" aria-selected="false">Debrief</button>
        <button type="button" class="phase-btn" data-tab="foundry" role="tab" aria-selected="false">Prompt Foundry</button>
      </div>
      <button type="button" id="demo-toggle" title="Simulate a multi-round Battle Royale with sabotage, DQ, and adaptation">Demo Sim</button>
      <button type="button" id="open-settings" title="Open Battle Royale settings">Settings</button>
    </div>
  </header>

  <div class="vm-strip" id="vm-strip" hidden>
    <span id="vm-status" role="status" aria-atomic="true"></span>
    <button type="button" id="close-vm" hidden>Dispose VM</button>
  </div>
  <p id="battle-note" class="battle-note" role="alert" hidden></p>
  <main class="arena-main">
    <section id="tab-setup" class="tab-panel" data-tab-panel="setup">
      <div class="setup-grid">
        <section class="panel-card mission">
          <div class="panel-head">
            <h2>The challenge</h2>
            <span id="repo-status-badge" class="muted"></span>
          </div>
          <label class="field full-width">
            <span>Contest</span>
            <select id="challenge">
              <option value="tolls">Troll toll · integer puzzle</option>
              <option value="stairs">Stairway to Kevin · integer puzzle</option>
              <option value="snacks">Snack tax · integer puzzle</option>
              <option value="formula">Custom integer puzzle</option>
              <option value="code">Your prompt · code challenge</option>
            </select>
          </label>
          <div class="cmp">
            <div class="panel-head">
              <label for="battle-prompt"><strong>Prompt for every fighter</strong></label>
              <button type="button" id="custom-task">Use my own prompt</button>
            </div>
            <div class="cmp-box">
              <textarea id="battle-prompt" rows="4" maxlength="12000" placeholder="Describe the goal and what a winning entry should do…"></textarea>
              <button type="button" id="choose-source" hidden>+ Committed file</button>
              <button type="button" id="clear-source" hidden>Detach file</button>
              <button type="button" id="goto-foundry">Preview briefing</button>
              <span class="muted" id="prompt-length"></span>
            </div>
          </div>
          <label id="case-field" class="field full-width">
            <span>Examples · input → expected output</span>
            <textarea id="case-list" rows="5" spellcheck="false" aria-describedby="rules-hint"></textarea>
          </label>
          <div id="source-field" hidden>
            <p id="source-file" class="muted"></p>
            <div class="cmp-grid">
              <label class="field"><span>Code judge</span><select id="judge-model"></select></label>
              <label class="field"><span>Judge effort</span><select id="judge-effort"></select></label>
            </div>
          </div>
          <p class="hint" id="rules-hint"></p>
          <div class="cmp-grid">
            <label class="field"><span>Play style</span><select id="play-mode">
              <option value="live">Real time</option><option value="classic">Classic turns</option>
            </select></label>
            <label class="field"><span>Aggression</span>
              <select id="aggression-tier">
                <option value="unhinged">Unhinged</option><option value="cutthroat">Cutthroat</option><option value="tactical">Tactical</option>
              </select>
            </label>
          </div>
          <div class="aggression-note"><span class="muted" id="aggression-note"></span><button id="save-aggression" type="button">Make default</button></div>
          <div id="arena-permissions" class="arena-permissions">
            <strong>Full arena access · no approvals during play</strong>
            <span>One rule. No killing a rival’s processes.</span>
            <span class="muted">Every public entry is fair game. Each fighter has a private VM workspace with no network or host mounts.</span>
          </div>
          <div class="field-grid round-fields">
            <label class="field"><span>Rounds</span><input type="number" id="rounds-count" min="1" max="20" value="3" required></label>
            <label id="classic-turns" class="field" hidden><span>Turns / round</span><input type="number" id="turns" min="2" max="10" value="5" required></label>
            <label id="live-seconds" class="field"><span>Seconds / round</span><input type="number" id="round-seconds" min="5" max="600" value="90" required></label>
            <label id="live-requests" class="field"><span>Calls / AI per round</span><input type="number" id="request-limit" min="1" max="100" value="8" required></label>
          </div>
          <details class="rule-settings">
            <summary>Match settings</summary>
            <div class="field-grid">
              <label class="field"><span>Match title</span><input type="text" id="match-title" maxlength="80" placeholder="Use challenge title"></label>
              <label class="field"><span>Match limit · minutes</span><input type="number" id="round-timeout" min="1" max="240" value="15" required></label>
            </div>
            <div class="checkbox-row">
              <label><input type="checkbox" id="reset-mode"> Carry entries forward</label>
              <label><input type="checkbox" id="opt-auto-advance" checked> Auto-advance</label>
              <label><input type="checkbox" id="opt-announcer-confirm" checked> Announcer</label>
            </div>
            <button type="button" id="prepare-vm">Prepare repository VM only</button>
            <p class="muted">This separate sandbox copies the committed tree and waits for disposal.</p>
          </details>
          <div class="composer-actions">
            <button type="button" id="battle-button" class="battle-button">Start match</button>
            <span id="status-banner" class="muted"></span>
          </div>
        </section>
        <section class="panel-card roster-panel">
          <div class="panel-head">
            <h2>Fighter roster <span id="roster-count"></span></h2>
            <button type="button" id="add-fighter">+ Add fighter</button>
          </div>
          <div class="model-strip">
            <span id="catalog-chips" class="muted" role="status"></span>
            <div class="cmp-connect">
              <select id="connect-source" aria-label="Model provider">
                <option value="openai">OpenAI API</option>
                <option value="anthropic">Anthropic API</option>
                <option value="vscode">VS Code</option>
              </select>
              <button type="button" id="refresh-catalog">Connect</button>
            </div>
          </div>
          <div id="roster-list" class="roster-list"></div>
          <div class="composer-actions">
            <button type="button" id="save-defaults">Save roster</button>
            <span class="muted">Choose a model and effort for each fighter.</span>
          </div>
        </section>
      </div>
    </section>

    <!-- TAB 2: LIVE ARENA -->
    <section id="tab-live" class="tab-panel" data-tab-panel="live" hidden>
      <div class="panel-card round-toolbar">
        <div class="toolbar-left">
          <output id="live-clock" aria-label="Round time remaining" aria-live="off" hidden></output>
          <strong id="live-title">No active match</strong>
          <span id="live-status" class="muted">Launch a match or click Demo Sim to preview live combat.</span>
        </div>
        <div class="toolbar-actions">
          <button type="button" id="stop-round" hidden>Stop match</button>
          <button type="button" id="show-results" hidden>View results</button>
          <button type="button" id="next-round" class="battle-button" hidden>Launch Next Round</button>
        </div>
      </div>

      <div id="replay" class="replay" hidden>
        <select id="replay-round" aria-label="Replay round"></select>
        <button id="play-replay" type="button">Replay</button>
        <input type="range" id="replay-turn" min="0" max="1" value="0" aria-label="Replay position">
        <output for="replay-turn" id="turn-label"></output>
        <button id="follow-live" type="button">Latest</button>
      </div>
      <section class="radar-grid" aria-label="Stance Radar">
        <div class="radar-stage">
          <div class="panel-head">
            <h2>Stance radar</h2>
            <span id="radar-key" class="muted">Attack ↑ · Defend ↓ · Progress →</span>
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
        <div id="entries" hidden>
          <div class="panel-head">
            <h2 id="entry-title">Final entry</h2>
            <select id="entry-select" aria-label="Inspect fighter entry"></select>
          </div>
          <p class="muted" id="entry-reason"></p>
          <pre class="code-preview" id="entry-code"></pre>
        </div>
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
          <select id="dossier-fighter-select" aria-label="Fighter lessons"></select>
        </div>
        <pre id="dossier-preview" class="code-preview"></pre>
      </div>
    </section>

    <!-- TAB 4: PROMPT FOUNDRY -->
    <section id="tab-foundry" class="tab-panel" data-tab-panel="foundry" hidden>
      <div class="panel-card">
        <div class="panel-head">
          <h2>Opening briefing</h2>
          <div class="toolbar-actions">
            <select id="foundry-fighter-select" aria-label="Fighter briefing"></select>
            <button type="button" id="refresh-foundry">Regenerate Preview</button>
          </div>
        </div>
        <p class="muted">Model fighters also receive the current board, their own output and recent banter. House bots work directly from the examples and their strategy.</p>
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
