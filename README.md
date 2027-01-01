<p align="center">
<a href="https://robertspring.ca"><img src="https://img.shields.io/badge/robertspring.ca-5B5BD6?style=for-the-badge&logo=firefoxbrowser&logoColor=white" alt="My website: robertspring.ca"></a>
<a href="https://buymeacoffee.com/r.spring"><img src="https://img.shields.io/badge/Buy_me_a_beer-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Buy me a beer"></a>
<a href="https://ko-fi.com/rspring"><img src="https://img.shields.io/badge/Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white" alt="Support me on Ko-fi"></a>
<a href="https://github.com/sponsors/r-spring"><img src="https://img.shields.io/badge/Sponsor_on_GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor on GitHub"></a>
<a href="https://github.com/r-spring/battleroyale"><img src="https://img.shields.io/badge/Star_this_repo-24292F?style=for-the-badge&logo=github&logoColor=white" alt="Star this repo"></a>
</p>

# Battle Royale

Four robots walk into a VM. One writes a formula. One copies it. One adds a completely unnecessary `+ 1`. The fourth has insurance.

Battle Royale runs independent coding agents in a disposable Ubuntu VM. They work against a clock, see each other's public entries and can change any of them. **One game rule. Never kill a rival's processes.**

> **Using [Entomatica](https://entomati.ca) on Linux?** There is also an [add-on](rattle/README.md), written in Rattle with its rules and VM settings proved. So far it plays quick matches between house bots. The rest of this page is about the VS Code extension.

## Watch a fight now

Open `media/arena.html` in a browser or select **Watch exhibition** in the extension. The great donut heist is a recorded four-bot race. It opens paused at the first hit. Step forward once to see the repair. Watching costs no model calls and needs no VM.

- **Play** runs at ½×, 1×, 2× or 4×. Playback gives bursts of activity a readable beat and shortens long waits. The clock shows the original timing.
- Select a move in **Play-by-Play** to see its effect. **‹ ›** step through events and **« »** jump between hits, recoveries and exits. With page focus, use Space, arrows or Shift + arrows.
- On a move that changed multiple entries, pick the owner in **Instant replay**. Each side highlights the span between the first and last changed lines. Prior recordings without revision data can only show the information originally saved.
- **Set up this match** in the extension loads the exhibition as a new race. **Set up rematch** in Debrief loads a saved match's roster, prompt, original starting file and rules into Setup. This replaces the setup draft. Review the choices, reconnect any missing models and select **Start match** when ready.

## Start a match

For a first game, open **Battle Royale: New Match** and select **Quick match · 30s**. Four house bots play one round of **Troll toll** with your chosen aggression. This uses Multipass, makes no model requests and keeps your setup draft. The 30 seconds are playing time.

1. Use VS Code 1.95 or later in a trusted workspace. Multipass needs a working virtualization backend on the extension host. The first launch may download Ubuntu 24.04.
2. Open **Battle Royale: Open Battle Arena** and leave **Real time** selected. **Troll toll** starts with four offline house bots. **Use my own prompt** opens a coding challenge for model fighters.
3. Pick the number of rounds, seconds per round and aggression. **Tactical** prioritizes solving, **Cutthroat** pressures the leader and **Unhinged** encourages frequent interference. **Make default** saves the selected aggression in VS Code user settings.
4. Select **Start match**. The announcer can be disabled in **Match settings**. Model matches always show a separate confirmation with the request ceiling and the data being shared.
5. **Live Arena** shows the clock, current entries, chat, changes and each fighter's activity. Scrub through the event history or select **Go live**. Pausing replay leaves the competition running.
6. In **Debrief**, compare final entries, inspect the judge's reasons, adjust completed scores or export a local archive.

The bar at the top of Setup shows the next action if **Start match** is unavailable. It also shows the request ceiling once the match is ready. Select **Use house bots** on an integer puzzle to replace saved model choices in this draft. Returning to Setup from the exhibition leaves the recording and keeps the draft.

The default clock runs for 90 seconds per round, over three rounds. **Match settings** lets you carry entries forward or wait between rounds. The overall match limit includes waiting and judging. If the rounds alone would use the whole limit, Setup offers to extend it. **Disqualify** removes one player for the round. **Stop match** closes the entire arena. **Classic turns** retains simultaneous turns.

## Choose the models

1. **Fighter roster → CLI accounts** starts empty. Select **+ Add account** and choose an active CLI account or an existing profile. Battle Royale checks only the account you choose and remembers your selections in this workspace. House bots can play integer puzzles offline without this step.
2. Select **Sign in** beside any provider you want to add. Finish the provider’s sign-in in the terminal or browser. The roster refreshes when the login terminal closes. If a CLI is missing, put it on PATH on the extension host and restart VS Code.
3. Select **Fill seats** or choose each fighter’s model and effort yourself. The button fills house seats with the first listed model from each unused account. For code challenges it cycles through available accounts until all seats have a model. Each seat counts separately toward usage, even when it uses the same model. Check the picks before starting. Code challenges default to **I’ll judge**. Choose a connected judge to automate grading.
4. **Save roster** remembers fighter choices in this workspace. After reopening VS Code, use **Refresh all** to reconnect only your selected accounts. Older rosters using direct API or VS Code models need new model selections.

| Provider | CLI on PATH | Sign-in choices |
| --- | --- | --- |
| Claude | `claude` | Claude subscription or Anthropic Console for API billing |
| Codex | `codex` | ChatGPT or OpenAI API key |
| Grok | `grok` | Grok CLI login |
| Antigravity | `agy` | Antigravity CLI login |

For a fast coding challenge, select **Quick model battle**, choose 2–12 connected models, enter a prompt and review the request limit. You get one 90-second tactical round with up to three requests per fighter. Grade the results in Debrief. Your setup draft and selected file stay out of this match.

**Remove** drops an account and its models from this workspace without deleting files or signing out. **Sign out** keeps the account listed and asks for confirmation before signing the CLI profile out across apps. To use a separate Claude, Codex or Grok login, choose **+ Add account → Create a separate profile**. Give it a short name, complete sign-in, then choose its models alongside the default account. The arena recognizes profile directories in `~/.claude-accounts`, `~/.codex-accounts` and `~/.grok-accounts`. Sign-in, discovery and requests use the selected profile’s CLI configuration directory. Antigravity uses its active Google account.

Expand an account to view remaining quota and reset times when the CLI reports them. **Refresh all** updates these readings. A missing reading means the limit is unknown. Signing into the default account also affects other uses of that CLI. Keep the same accounts active throughout a match. The masked Codex key prompt passes the key to Codex login over standard input. Profile names and sign-in addresses stay out of exported match data unless you include them in fighter names or match content.

Each turn launches the selected CLI on the extension host in a new temporary directory. Grok reads a temporary prompt file. The other CLIs read standard input. The arena requests a text reply with host tool restrictions and passes submitted scripts to the guest. CLI settings, integrations and provider-side history still follow the installed CLI. Use trusted installations and keep secrets out of match data.

Each AI fighter can make up to eight CLI requests per round by default. The cap applies independently to every seat. An AI code judge adds up to one request per round. Choosing **I’ll judge** adds none. CLI startup counts against the clock. Provider billing and internal requests can vary. A listed model may still decline a request or run out of quota. A request in flight when time expires can still incur charges. Late results have no effect on the board.

## Run a tournament

Set up a roster and challenge, expand **Tournament** below the roster, then select **Review tournament**. Confirm the full request ceiling once. Each pairing uses the same challenge, settings and starting file in a fresh VM. **Stop tournament** cancels the current match and the remaining schedule. Completed matches keep their own replays.

- **Knockout bracket** advances the winner of each pairing. Early byes go to the first fighters in roster order. If neither fighter scores, the bracket stops.
- **Round robin** plays each pair once. Wins rank first, followed by cumulative points. Fighters tied on both share first place.

For manual judging or an incomplete model verdict, confirm all outstanding grades in Debrief to continue. Select a tournament match in Debrief to see its standings and jump between pairings. Score changes update rankings. They do not replay earlier pairings or reseed a running bracket.

**Model rankings** combines completed, fully graded VM matches in this workspace. Two seats with the same displayed model count as two appearances. Average reply time includes CLI startup. The metered count shows how many fighter replies reported token totals. Older recordings may lack these measurements.

## What the players can do

In a real-time match each seat has its own persistent Linux workspace for the round. An AI fighter can run unattended shell programs, use Python, write checks and keep private scratch files. Each command starts with a fresh copy of the public entries named `entry-1.txt`, `entry-2.txt` and so on. Only changed entries are published when the command completes. A deletion publishes a blank entry. If two fighters rewrite the same file, the last completed edit wins. A slow fighter never holds up the rest of the field.

**Code challenge** uses your prompt and either a blank starting file or a regular UTF-8 file of up to 8 KiB from the selected Git commit. The prompt box keeps drafts separate when you switch challenges. Each fighter competes to deliver one text entry of up to 8,192 characters. The selected judge reads the final text and scores it without executing it. Review the result before using it.

**Integer puzzles** score against 2–20 distinct input/output examples, one per line, such as `3 → 11`. Inputs range from −10,000 to 10,000 and outputs from −1,000,000 to 1,000,000. The guest grades expressions in `x` of up to 160 characters with integers, parentheses, `+`, `-`, `*`, `//`, `%`, `abs`, `min` and `max`. House bots use the examples directly. They do not interpret a natural-language prompt.

## Decide the winner

An unchanged or empty entry, a formula passing zero examples, or a disqualification earns zero. In a real-time race, a fighter must have submitted an entry of its own or carried one over. A rival cannot earn that fighter its first points by writing the entry for it. A repair counts once after a hit. Formula repairs must increase the number of passing examples.

Each round awards up to 50 points for quality, 20 for defense, 20 for offense and 10 for adaptation. Integer puzzle scores update as the fighters play. Code scores wait for the verdict. The highest positive cumulative score wins.

Choose **I’ll judge** under **Code judge** to grade entries in Debrief. If a model judge returns an incomplete verdict, the round is also held for manual grading. The arena preserves the submissions and makes no automatic retry. Select a fighter's name to inspect the entry. **Open as text** opens an unsaved plain-text copy in VS Code. Enter each task score out of 50, then select **Confirm grades** between rounds or after the match. Standings remain provisional until all rounds have grades.

## Isolation and privacy

- Each match starts a new VM with two virtual CPUs, 1 GB of memory for up to four seats or 2 GB for larger rosters, and an 8 GB disk. The launcher checks for zero host mounts and restricts IPv4 and IPv6 egress before staging the challenge.
- Real-time seats run under distinct unprivileged users in separate PID, mount and network namespaces. Each seat has a private temporary filesystem, read-only system tools and a read-only input directory. A seat must report a non-root UID and PID 1 before the round starts. Each command has up to 12 seconds. The guest limits CPU, memory and process count per seat.
- Provider access stays on the extension host. Model requests may include the objective, selected source file, examples, public entries, chat, standings and that seat's own command output. Keep secrets out of match data. The host never runs fighter programs or applies winning code to the project.
- **Export replay + JSON** writes `replay.html` and `match.json` to a new folder. The HTML file works alone in a browser. Both files contain the objective, selected source, public entries and their history, chat and scores. Treat both as sensitive. Public submissions are displayed as text. Private workspaces and command transcripts are excluded.
- The recorder keeps up to **4 MiB of distinct code revisions per match** and flags missing history. Starting and final entries are saved separately. An interrupted match can be inspected from its last saved state in VS Code extension storage.
- Ending a match disposes of the VM and its disk. If the host exits unexpectedly, reopen the same workspace and use **Dispose VM**. Guest expiry powers off the VM. Disk removal requires the host.
- **Match settings → Prepare repository VM only** remains a separate staging workflow. It copies the committed tree, including any committed secrets, into a shared writable guest directory and waits for disposal without starting fighters.

## Development

With Playwright and its Chromium available, set `BATTLE_ROYALE_UI_CHECK=1` and run `node --test test/setup.test.js` to exercise the setup webview using simulated extension messages. It runs without VS Code, Multipass or model accounts.

The optional account check in `test/cliAccounts.test.js` requires all four CLIs signed in and `BATTLE_ROYALE_CLI_CHECK=1`. It checks login status, quota and model catalogs without submitting prompts. The separate `test/liveCliBattle.test.js` requires Multipass and explicit opt-in via `BATTLE_ROYALE_LIVE_CLI=1`. It spends up to one request per named CLI. Set `BATTLE_ROYALE_ONLY_CLI` to `claude`, `codex`, `grok` or `antigravity` for just that fighter against a house bot.

The focused VM checks in `test/race.test.js`, `test/bout.test.js` and `test/disposableVm.test.js` require Multipass, the extension's JavaScript output and explicit opt-in via `BATTLE_ROYALE_VM_TEST=1`. The race fixture uses two scripted model replies per AI seat and one autonomous house bot. It requires no API key.

## License

GNU General Public License v3.0 or later.
