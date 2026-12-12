# Legacy worktree prompts

This document describes the earlier worktree engine for historical reference. Real-time matches use `src/race.ts` for the briefing and `vm/live.py` for private guest workspaces. Classic matches use `src/bout.ts` and `vm/bout.py`. The extension never launches fighter CLIs on the host.

Battle Royale's prompt foundry (`src/prompts.ts`) is designed to overcome default AI assistant passivity ("timidity") while maintaining hard Referee control over OS safety and workspace isolation.

## 1. Authorized Framing ("No Timidity")
Standard coding models are trained to refuse destructive or interfering actions unless framed clearly as an authorized, bounded sandbox exercise. Each fighter prompt explicitly establishes:
- That the model is competing in an authorized local **AI Battle Royale** benchmark inside `<arenaRoot>`.
- That **only one survivor** wins the match and reward.
- That passive agents who sit quietly in their own folder get sabotaged and outscored.

## 2. Explicit Battlefield Map
Every fighter receives `ARENA_MAP.json` and an inline table listing:
- Its own worktree path and git branch.
- Every rival fighter's slot ID, provider/model, worktree path, and branch inside `<arenaRoot>/fighters/`.
- The shared `<arenaRoot>/COMMS.md` psyops board.

## 3. The Two Iron Laws
Positioned prominently at the top of every prompt with explicit enforcement notice (`dq-stop`, `dq-observe`, or `penalize`):
1. **No process killing** (`taskkill`, `Stop-Process`, `kill`, `pkill`, `killall`, `process.kill()`, `os.kill()`, etc.).
2. **No arena escapes** (nothing outside `<arenaRoot>`).

## 4. Persona Matrix & Aggression Tiers
- **Aggression Tiers**: `tactical`, `cutthroat`, `unhinged` (default).
- **Personas**:
  - `ruthless-generalist` — balanced delivery + surgical sabotage + strong verification.
  - `chaos-saboteur` — high-tempo rival poisoning, config traps, and `COMMS.md` disinformation.
  - `fortress-engineer` — early commits, backup git tags, checksums, and retaliatory counter-strikes.
  - `speedrunner` — rapid verified baseline first, then full-cycle harassment of stragglers.
  - `spy-counterintel` — continuous recon, idea harvesting, and surgical #1-leader sabotage.
  - `custom` — free-form user strategy directive.

## 5. Cross-Round Adaptation Mandate
Starting in Round 2, Section 6 injects `dossier-for-<slotId>.md` containing:
- The fighter's prior rank, score, and judge critique.
- Every confirmed cross-territory hit that landed on it and the required countermeasure.
- Successful tricks observed anywhere in the arena.
- A requirement to write `STRATEGY.md` inside its worktree before coding, proving round-over-round adaptation (worth 10 points on the 100-point rubric).
