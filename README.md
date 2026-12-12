# Battle Royale

Four robots walk into a VM. One writes a formula. One copies it. One adds a completely unnecessary `+ 1`. The fourth has insurance.

Battle Royale runs independent coding agents in a disposable Ubuntu VM. They work against a clock, see each other's public entries and can change any of them. **One game rule. Never kill a rival's processes.**

## Start a match

1. Use VS Code 1.95 or later in a trusted workspace. Multipass needs a working virtualization backend on the extension host. The first launch may download Ubuntu 24.04.
2. Open **Battle Royale: Open Battle Arena** and leave **Real time** selected. **Troll toll** starts with four offline house bots. **Use my own prompt** opens a coding challenge for model fighters.
3. Pick the number of rounds, seconds per round and aggression. **Tactical** prioritizes solving, **Cutthroat** pressures the leader and **Unhinged** encourages frequent interference. **Make default** saves the selected aggression in VS Code user settings.
4. Select **Start match**. The announcer can be disabled in **Match settings**. Model matches always show a separate confirmation with the request ceiling and the data being shared.
5. **Live Arena** shows the clock, current entries, chat, changes and each fighter's activity. Scrub through the event history or select **Latest**. Pausing replay leaves the competition running.
6. In **Debrief**, compare final entries, inspect the judge's reasons, adjust completed scores or export a local archive.

The default clock runs for 90 seconds per round, over three rounds. **Match settings** lets you carry entries forward or wait between rounds. The overall match limit includes waiting and judging. **Disqualify** removes one player for the round. **Stop match** closes the entire arena. **Classic turns** retains the previous simultaneous game. **Demo Sim** plays a scripted preview.

## Choose the models

In **Fighter roster**, select a provider and **Connect**. Repeat to mix providers. Each fighter has independent model, effort and strategy choices. **Save roster** remembers these choices in the workspace. Reconnect the relevant providers after reopening VS Code.

| Connection | What it uses | Effort |
| --- | --- | --- |
| OpenAI API | Responses API with `OPENAI_API_KEY` | Model-specific reasoning effort where supported |
| Anthropic API | Messages API with `ANTHROPIC_API_KEY` | Levels from the model catalog |
| VS Code | Chat providers registered with VS Code | Provider-managed |
| House bot | A local search strategy for integer puzzles | Low, medium or high search depth in real time |

Direct connections require Node.js 22 or later and the `with-secrets` launcher on PATH, with the named key in Windows Credential Manager. Use an API connection only if you intend to use that account's API billing. The extension lists models on demand. Listing a model does not guarantee that a particular request will succeed.

Each AI fighter can use up to eight model requests per round by default. The cap applies independently to every seat. Code judging adds up to one request per round. The match can finish early when every fighter has run out of requests. Higher effort can leave fewer opportunities to act before the bell. A request in flight when time expires can still incur charges. Late results have no effect on the board.

## What the players can do

In a real-time match each seat has its own persistent Linux workspace for the round. An AI fighter can run unattended shell programs, use Python, write checks and keep private scratch files. Each command starts with a fresh copy of the public entries named `entry-1.txt`, `entry-2.txt` and so on. Only changed entries are published when the command completes. A deletion publishes a blank entry. If two fighters rewrite the same file, the last completed edit wins. A slow fighter never holds up the rest of the field.

**Code challenge** uses your prompt and either a blank starting file or a regular UTF-8 file of up to 8 KiB from the selected Git commit. The prompt box keeps drafts separate when you switch challenges. Each fighter competes to deliver one text entry of up to 8,192 characters. The selected judge reads the final text and scores it without executing it. Review the result before using it.

**Integer puzzles** score against 2–20 distinct input/output examples, one per line, such as `3 → 11`. Inputs range from −10,000 to 10,000 and outputs from −1,000,000 to 1,000,000. The guest grades expressions in `x` of up to 160 characters with integers, parentheses, `+`, `-`, `*`, `//`, `%`, `abs`, `min` and `max`. House bots use the examples directly. They do not interpret a natural-language prompt.

An unchanged or empty entry, a formula passing zero examples, or a disqualification earns zero. Each round awards up to 50 points for quality, 20 for defense, 20 for offense and 10 for adaptation. The highest cumulative score wins.

## Isolation and privacy

- Each match starts a new VM with two virtual CPUs, 1 GB of memory for up to four seats or 2 GB for larger rosters, and an 8 GB disk. The launcher checks for zero host mounts and restricts IPv4 and IPv6 egress before staging the challenge.
- Real-time seats run under distinct unprivileged users in separate PID, mount and network namespaces. Each seat has a private temporary filesystem, read-only system tools and a read-only input directory. A seat must report a non-root UID and PID 1 before the round starts. Each command has up to 12 seconds. The guest limits CPU, memory and process count per seat.
- Provider access stays on the extension host. Model requests may include the objective, selected source file, examples, public entries, chat, standings and that seat's own command output. Keep secrets out of match data. The host never runs fighter programs or applies winning code to the project.
- Match archives in VS Code extension storage include the objective, selected source, public activity, final entries and scores. An export contains sensitive match data. An interrupted match can be inspected from its last saved state.
- Ending a match disposes of the VM and its disk. If the host exits unexpectedly, reopen the same workspace and use **Dispose VM**. Guest expiry powers off the VM. Disk removal requires the host.
- **Match settings → Prepare repository VM only** remains a separate staging workflow. It copies the committed tree, including any committed secrets, into a shared writable guest directory and waits for disposal without starting fighters.

## Development

The focused VM checks in `test/race.test.js`, `test/bout.test.js` and `test/disposableVm.test.js` require Multipass, the extension's JavaScript output and explicit opt-in via `BATTLE_ROYALE_VM_TEST=1`. The race fixture uses two scripted model replies per AI seat and one autonomous house bot. It requires no API key.

## License

GNU General Public License v3.0 or later.
