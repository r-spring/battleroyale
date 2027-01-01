// Shows the state that the add-on sends, and sends clicks. Everything from a match is put in as text, never as HTML.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const addon = window.entomaticaAddon;
  const list = (v) => (Array.isArray(v) ? v : []);
  const points = (f) => (Number(f.total) || 0) + (Number(f.score) || 0);
  let wasBusy = false;
  let lines = [];

  const el = (tag, text, name) => {
    const it = document.createElement(tag);
    it.textContent = String(text ?? '');
    if (name) it.className = name;
    return it;
  };

  const clock = (s) => {
    const round = `Round ${s.round} of ${s.rounds}`;
    return {
      idle: 'Ready',
      starting: 'Starting the virtual machine…',
      playing: `${round} · Turn ${s.turn} of ${s.turns}`,
      over: 'Match over',
      failed: 'No result',
    }[s.phase] || '';
  };

  function board(s) {
    $('board').replaceChildren(...list(s.fighters).map((f) => {
      const it = el('article', '', f.out ? 'out' : '');
      it.append(
        el('strong', f.name), el('b', f.score),
        el('small', f.style), el('small', `${f.passed} of ${s.cases} cases`),
        el('span', f.out ? 'Out of the match' : f.doing, 'doing'),
      );
      it.querySelector('b').setAttribute('aria-label', `${f.score} points`);
      return it;
    }));
  }

  function standings(s) {
    const rows = list(s.fighters).slice().sort((a, b) => points(b) - points(a));
    $('standings').replaceChildren(...rows.map((f) => {
      const row = document.createElement('tr');
      // Equal points share a place.
      row.append(el('td', rows.findIndex((r) => points(r) === points(f)) + 1), el('td', f.name), el('td', f.score), el('td', points(f)));
      return row;
    }));
  }

  // Only adds what is new, so a screen reader doesn't read the whole log again. Old lines fall off the front.
  function plays(next) {
    const log = $('log');
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 30;
    let gone = 0;
    while (!lines.slice(gone).every((line, i) => line === next[i])) gone += 1;
    for (let i = 0; i < gone; i += 1) log.firstElementChild.remove();
    log.append(...next.slice(lines.length - gone).map((line) => el('li', line)));
    lines = next;
    if (atEnd) log.scrollTop = log.scrollHeight;
  }

  function show(s) {
    const busy = s.phase === 'starting' || s.phase === 'playing';
    const failed = s.phase === 'failed';
    $('clock').textContent = clock(s);
    $('start').disabled = busy;
    $('start').hidden = busy;
    $('stop').hidden = !busy;
    $('aggression').disabled = $('rounds').disabled = busy;
    // The button that had the focus is gone. Not to Start, or pressing Enter on Stop just too late would start a match.
    if (busy !== wasBusy && document.activeElement === document.body) $(busy ? 'stop' : 'clock').focus();
    wasBusy = busy;
    $('notice').hidden = !failed;
    if (failed) {
      $('notice-title').textContent = s.round ? 'The virtual machine stopped before the match ended.' : 'The virtual machine could not start, so no match was played.';
      $('notice-why').textContent = `${s.why || ''} Matches only run inside a virtual machine. Nothing ran on your computer itself.`.trim();
    }
    const fighters = list(s.fighters).length > 0;
    $('intro').hidden = fighters;
    $('board').hidden = $('results').hidden = !fighters;
    board(s);
    standings(s);
    plays(list(s.log).map(String));
  }

  if (!addon) {
    $('clock').textContent = 'Open this page from Entomatica.';
    return;
  }
  const late = setTimeout(() => {
    $('clock').textContent = 'Battle Royale isn’t running. Start it in Entomatica under Settings → Add-ons.';
  }, 4000);
  addon.onMessage((m) => {
    if (!m || m.v !== 1 || m.type !== 'state') return;
    clearTimeout(late);
    show(m);
  });
  $('setup').addEventListener('submit', (e) => {
    e.preventDefault();
    addon.post('start', { aggression: $('aggression').value, rounds: Number($('rounds').value) });
  });
  $('stop').addEventListener('click', () => addon.post('stop', {}));
  // A key that is held down is one click.
  document.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); });
  // Also asks again when the add-on was restarted behind an open panel.
  window.addEventListener('focus', () => addon.post('ready', {}));
  addon.post('ready', {});
})();
