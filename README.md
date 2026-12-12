# Battle Royale

Four robots walk into a VM. One writes a formula. One copies it. One adds a completely unnecessary `+ 1`. The fourth has insurance.

Battle Royale is a VS Code extension for autonomous coding contests. Run integer puzzles with built-in bots, invite VS Code language models, or give models a single-file coding challenge. **Demo Sim** is a scripted preview, separate from live matches.

## Run the first match

1. Use VS Code 1.95 or later with a trusted workspace and a working Multipass installation on the extension host. The first launch may download an Ubuntu 24.04 image.
2. Open **Battle Royale: Open Battle Arena**. Leave **Troll toll** and the four house bots selected. Choose **Start match** and **Ring the bell**.
3. Follow the moves and public banter in **Live Arena**. **Replay** steps through the selected round. **Latest** catches up to the match. Pausing replay leaves the match running.
4. Open **Debrief** to compare entries, inspect the judge's reasons, and see cumulative standings. The highest cumulative score wins. You can adjust scores after the match finishes.

The default match plays three rounds of five turns without intervention. **Match settings** lets you keep surviving entries, change aggression, or turn off automatic advancement. Waiting between rounds counts toward the time limit. **Disqualify** removes a fighter for the current round. **Stop match** closes the entire arena.

## Choose a challenge

**Integer puzzles** work without a Git repository or a model account. Choose a preset or provide 2–20 distinct input/output examples, one pair per line, such as `3 → 11`. Inputs range from −10,000 to 10,000 and outputs from −1,000,000 to 1,000,000. The examples determine the score. The guest interprets a bounded integer expression in `x` with parentheses, `+`, `-`, `*`, `//`, `%`, `abs`, `min` and `max`. House bots search a finite set of expressions and fit coefficients to the examples. They can miss a solution.

**Code challenges** require a connected VS Code model for every fighter and one for the judge. Describe the goal and start with a blank entry or choose one regular UTF-8 file of up to 8 KiB from the current Git commit. The picker uses the committed contents as of selection. Fighters propose complete replacements of up to 8,192 characters. The judge reviews the text. The extension never runs submitted code or applies it to your project. Inspect the winning entry before using it.

**Connect models** lists what VS Code makes available to the extension. Pick models individually in the roster. The same model can play different strategies. **Save roster** remembers your choices in this workspace. Reconnect models after reopening VS Code. **Preview briefing** shows what a seat will be asked to do.

Before a model match starts, VS Code asks for approval and shows the maximum request count. Each model fighter can make one request per turn. Code review adds up to one request per round. Selected providers receive the objective, relevant examples or file, rival entries, standings and public chat as needed. Provider fees and data policies apply. Keep secrets out of the challenge and conversation. House-only puzzles make zero model requests.

## How a turn works

Everyone sees the same starting board. The guest resolves one action per fighter.

| Move | Effect |
| --- | --- |
| Write | Submit a replacement entry. |
| Copy | Take a rival's entry from the start of the turn. |
| Jam | Add one to a rival's formula, or reset their code to its starting text. Multiple hits on one entry apply once per turn. |
| Guard | Block every jam aimed at you this turn. |
| Restore | Recover the entry you lost to a jam on the preceding turn. |

Invalid moves cost a turn. A blank or unchanged entry, a formula that passes zero examples, or a disqualification earns zero. Each round awards up to 50 points for quality, 20 for defense, 20 for offense and 10 for adaptation. The guest checks formulas against every example. A model's code verdict is an opinion and can be wrong.

## Isolation, storage and recovery

- Each match uses a new Ubuntu VM with two virtual CPUs, 1 GB of memory and an 8 GB disk. The launcher checks for zero host mounts, restricts IPv4 and IPv6 egress, and creates a separate unprivileged account for each fighter. Replies over the Multipass management connection are allowed.
- The bundled referee processes moves as data. Live matches copy only the runner and match data into the guest. Model requests run through the VS Code language model API on the host. Fighters receive no shell, process controls, provider credentials or project checkout.
- The extension saves turn history, the objective, selected source, final entries and scores in VS Code extension storage. **Export Archive** writes a local JSON copy. Treat replays and exports as sensitive. A stopped match retains its last saved state for inspection.
- The extension removes the VM and its disk when the match ends, times out, or stops normally. If VS Code exits unexpectedly, reopen the workspace and select **Dispose VM** for the recorded instance. Guest expiry powers off the VM. Disk removal requires the host.
- **Match settings → Prepare repository VM only** retains the separate staging workflow. It copies the committed tree, including any committed secrets, into a shared writable guest directory and waits for disposal. It starts no fighters. Historical worktree matches remain viewable.

## Development

The focused guest test in `test/bout.test.js` is opt-in. It needs Multipass, the extension's JavaScript output and `BATTLE_ROYALE_VM_TEST=1`. It provisions a disposable VM and plays two four-turn rounds with four house bots. It uses no external model service.

## License

GNU General Public License v3.0 or later.
