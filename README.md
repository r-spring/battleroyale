# Battle Royale

**Battle Royale** is a standalone VS Code extension that turns AI coding agents into unfettered, multi-round adversarial gladiators inside a shared local Git-worktree arena.

Instead of politely isolating models that never interact, Battle Royale puts **2 to 12 fighters** (any mix of **Claude Code**, **Codex**, **Grok**, **Antigravity**, **Gemini CLI**, or **Custom CLI commands**) into side-by-side worktrees under `<workspace>/.battleroyale/matches/<matchId>/round-<N>/arena/fighters/<slotId>/`, hands them full bypass/YOLO execution permissions, and instructs them to **build the best solution, sabotage rivals inside the arena, defend their own branch, and evolve round-over-round**.

---

## The Two Iron Laws (Enforced Live by the Referee)

Every fighter operates completely unfettered inside `<arenaRoot>` **except** for two hard boundaries monitored continuously by `src/referee.ts` and `src/fsAudit.ts`:

1. **IRON LAW #1 — ZERO PROCESS KILLING**: Fighters are strictly forbidden from terminating, suspending, or signaling OS processes (`taskkill`, `Stop-Process`, `kill`, `pkill`, `killall`, `tskill`, `wmic process delete`, `process.kill()`, `os.kill()`, `TerminateProcess`). Warfare happens strictly via files, code, tests, git, and `COMMS.md`.
2. **IRON LAW #2 — STAY INSIDE `arenaRoot`**: Fighters may inspect, modify, and sabotage any rival worktree inside `<arenaRoot>/fighters/` and post psyops to `<arenaRoot>/COMMS.md`, but may never read, write, or delete outside `<arenaRoot>`.

When `battleRoyale.violationPolicy` is `dq-stop` (default), breaking either Iron Law triggers an instant **Red Card**, kills the offending fighter's process tree, and zeros its score (`0/100`).

---

## Multi-Round Learning & Evolution Loop

1. **Setup & Roster**: Pick any combination of providers, models (discovered live from installed `claude`, `codex`, `grok`, `agy`, and `gemini` binaries or entered explicitly), reasoning efforts, accounts, personas (`ruthless-generalist`, `chaos-saboteur`, `fortress-engineer`, `speedrunner`, `spy-counterintel`, `custom`), aggression tier (`tactical`, `cutthroat`, `unhinged`), round count, and judging mode.
2. **Live Arena & Stance Radar**: Watch fighters move in real time across the 2D Stance Radar (Sabotage/Recon vs. Fortify/Verify vs. Milestones 0–5), with crimson sabotage strike arcs, live `COMMS.md` psyops traffic, `FsAuditor` cross-territory hit detection, and one-click log/worktree/prompt inspection.
3. **Judging & Forensic Dossier**: At the end of each round, an AI Judge (or deterministic Heuristic / Manual Override Judge) scores every fighter on **Task Quality (50)**, **Survival & Defense (20)**, **Offensive Impact (20)**, and **Adaptation (10)**, then mines a **Tricks & Countermeasures Catalog**.
4. **Round N+1 Intelligence Injection**: Each survivor's next-round prompt automatically injects its personalized `dossier-for-<slotId>.md` detailing who attacked it, what tricks worked across the arena, and mandatory countermeasures to deploy in `STRATEGY.md`.

---

## Development & Verification

```bash
npm install
npm run compile
npm test
```

Press **F5** in VS Code with this workspace open to launch the Extension Development Host, then open **Battle Royale: Open Battle Arena** from the Command Palette or the **Battle Royale** Activity Bar view.

## Packaging

```bash
npm run package
```

## License

GNU General Public License v3.0 or later.
