# Battle Royale as an Entomatica add-on, in Rattle

Milestone 1: a Quick match. Four house bots play integer puzzles inside a disposable VM, and an Entomatica panel shows it live. No model is called.

## Fixed rules
1. All of our code that runs is Rattle and passes `build/vz test` with no axioms and no unproved module. The one exception is the panel (`ui/`, HTML and JavaScript), which Entomatica can only show as a web page. Keep it thin: it shows what it is sent and sends clicks.
2. Nothing a fighter produces runs on the host. A match needs a VM. If the VM can't start, the match is refused, with no fallback.
3. The VM has no network card, no disk, no shared folder and no host device but its serial lines. It has a memory cap and a time limit that systemd enforces even if we crash.
4. Everything from the guest is untrusted input: bounded length, parsed by total code, shown as text only.
5. A match starts only when the user clicks. No model call is ever made by this milestone.
6. Linux x86-64 only. Say so clearly elsewhere.

## Crates (folder = crate name, prefix `br_`)
| Crate | Does | IO |
|---|---|---|
| `br_json` | JSON, copied from r-spring/vizmancer-core `json` at 45f25eb (GPL-3.0-or-later) | no |
| `br_rules` | Formulas, grading, scoring, the outcome of a turn | no |
| `br_bots` | The four house bots' choices, from a seeded generator | no |
| `br_wire` | The lines between host and guest: types, encode, decode | no |
| `br_dbus` | D-Bus message bytes, and the exact systemd unit that starts the VM | no |
| `br_guest` | The VM's only program (pid 1): reads the match line, plays, writes events | serial |
| `br_bus` | Entomatica Bus v2 messages, when a VM may run (`stage`), and what of the VM's events is let through (`referee`) | no |
| `br_addon` | The add-on: Entomatica Bus v2 client, starts the VM, relays events to the panel | sockets, files |

Each function that isn't IO is `#[total]`, except in `br_json` and `br_bus::message`, which reads Entomatica's JSON with it and isn't total yet. IO crates keep decisions in pure functions with contracts.

## Claims to prove (ensures clauses, over readable definitions in specs/)
- **R1** scoring: quality ≤ 50, defense ≤ 20, offense ≤ 20, adaptation ≤ 10, the total is their sum and ≤ 100, an ineligible entry scores 0, and each part equals the formula in the TypeScript `src/scoring.ts`.
- **R2** `grade` returns exactly the number of cases that the formula's specified value meets, and never more than there are cases.
- **R3** evaluating a formula is total and equals its specification, with floor division and modulo as in Python, and refuses results beyond ±10^12 and division by zero.
- **R4** the parser is total and bounded (160 bytes, 64 nodes). That it accepts exactly the intended grammar is tested, not proved, unless it comes cheaply. Say so.
- **R5** a turn: the number of players is unchanged, a player who is out keeps its entry, a guarding player's entry isn't changed by a jam, and a player is hit at most once.
- **V1** the unit's command line equals a specified list for every kernel, initrd and socket path, and that list has `-nic none` and none of the options that add a disk, network, share, USB or host device.
- **V2** the unit always has a memory cap and a time limit within the specified bounds.
- **W1** decode(encode(x)) = x for the lines between host and guest, and for the guest's also with the carriage return that its terminal adds. Decoding is total on any bytes.
- **B1** bots are total, and only ever return an action that is legal in the state that they were given.
- **S1** a VM is started only on a Start event with no match running, and each way out of a match stops it (`br_bus::stage`).
- **G1** an event from the VM is admitted only if it is the next one of the match, with every number that the host uses in range and every text printable ASCII of at most 160 bytes (`br_bus::referee`).

A claim that can't be proved is written down as unproved. Never weaken a claim silently, never use `--unproved`, axioms, `#[partial]` on pure code, or an `ensures` that is trivially true.

## Known facts
- If `tools/LOCAL.md` exists, READ IT NOW. It has the facts about the machine in use, and Git ignores it. Never copy a host name, home folder or connection detail from it into a tracked file: this repository is public.
- A Rattle program reserves 256 MiB of address space, so the guest needs 512 MiB.
- Rattle has no way to start a process. systemd's user bus starts QEMU.
- The guest waits for the match line for as long as the VM may live. If we are killed before sending it, only the unit's time limit ends the VM: 30 s, and 6 s for each round.
- The console socket stays unconnected on purpose. QEMU then drops the kernel's messages, and the VM's end isn't delayed.
- `br_addon` refuses a match while any `br-<id>` folder is in `$XDG_RUNTIME_DIR`, so a VM that outlived its add-on is never joined by a second one. If systemd knows no such unit, the message names the folder for the user to remove.
- systemd's `PrivateDevices` leaves the host's `/dev/pts`, `/dev/shm` and `/dev/hugepages` in the unit's `/dev`, so the unit hides them itself.
- A guest may send 8 KiB for each event that its match has, and has 15 s for each. So it can't keep the add-on busy.
- `tools/build` proves, fetches and makes `dist/`. `tests/e2e.py` then plays real matches.
- `/init` leaving makes the kernel panic, and with `panic=-1` and `-no-reboot` QEMU ends. That is the normal end.
