# Battle Royale for Entomatica

Four house bots solve an integer puzzle and sabotage each other, live in a panel of [Entomatica](https://entomati.ca). They play inside a virtual machine that is thrown away after the match. No AI model is called.

The add-on is written in [Rattle](https://github.com/anthropics/rattle), a language like Rust whose programs come with proofs that a computer checks. Only the panel (`ui/`) is a plain web page.

**It runs on Linux x86-64 only.** There is no version for Windows, macOS or ARM.

## What you need

- systemd 257 or newer, and a normal login session. Debian 13 has it, Ubuntu 24.04 doesn't. Check with `systemctl --version`.
- QEMU at `/usr/bin/qemu-system-x86_64`. On Debian: `sudo apt install qemu-system-x86`.
- KVM: your account may open `/dev/kvm`. If it can't, turn on virtualization in the firmware settings. Some systems also want your account in the group `kvm`.
- A Linux kernel in `/boot` that your account can read. Debian's can be read. If yours can't, an administrator can allow it with `sudo chmod a+r /boot/vmlinuz-*`. A new kernel may need that again.
- About 800 MB of free memory during a match.

If something is missing, the panel says what, and no match is played. Nothing of a match ever runs on your computer itself instead.

## Install and play

Download `battle-royale-addon-<version>-linux-x64.tar.gz` and `SHA256SUMS` from the [releases](https://github.com/r-spring/battleroyale/releases), or build the folder `dist/` yourself and install that instead.

```sh
sha256sum -c SHA256SUMS
tar xzf battle-royale-addon-*-linux-x64.tar.gz
entomatica addons install "$PWD/battle-royale-addon"
entomatica addons enable spring.battle-royale --grant ui.panel --grant ui.slots
entomatica addons start spring.battle-royale
```

`ui.panel` is the arena. `ui.slots` is optional: a small label in Entomatica's bar while a match runs.

Open the **Battle Royale** panel in Entomatica, pick the aggression and the number of rounds, and select **Start match**. A round takes about 7 seconds. **Stop match** ends the virtual machine at once.

## Build

```sh
tools/build
```

This proves and tests every crate, copies the proved programs here, checks their sha256 and makes `dist/`. It needs Docker and a volume `rattle-prover` with [vizmancer-core](https://github.com/r-spring/vizmancer-core) in `/work/core`, where its `build/vz` has the compiler and the proved standard library. To use Docker on this computer, run `BR_REMOTE="bash -c" tools/build`. It may take 14 GB of memory.

- `tools/prove CRATE..` proves only some crates, in seconds.
- `tests/e2e.py` plays real matches through a real Entomatica in a home folder of its own, and checks that nothing is left behind. It needs `dist/`, `entomatica` and `bwrap`, and takes about two minutes.

## What is proved, and what isn't

"Proved" means that the computer checked it for every possible input. The statements are in each crate's `specs/` and in the `ensures` lines of its code. No crate uses an axiom or an unproved module.

| | Claim | Where |
|---|---|---|
| **Proved** | The virtual machine is started with exactly the listed options: no network card, disk, shared folder or device of yours, only two serial lines. | `br_dbus` |
| **Proved** | The request to systemd always has a memory limit (768 MiB) and a time limit (1 second to 15 minutes). | `br_dbus` |
| **Proved** | The decision to start a virtual machine only follows a click on Start, and leaving a match always decides to stop it. | `br_bus`, `stage` |
| **Proved** | An event from the virtual machine is let through only if it is the next one of the match, every number of it that the panel shows is in range, and its texts are short and printable. | `br_bus`, `referee` |
| **Proved** | Reading a message gives back what was written, also with the line ending that the virtual machine's terminal adds. Reading any bytes at all never crashes or hangs. | `br_wire` |
| **Proved** | Formulas, grades, points and the main rules of a turn are as specified. | `br_rules` |
| **Proved** | A bot only makes moves that are allowed. | `br_bots` |
| **Proved** | The three parts that do input and output (`br_addon`, `br_guest` and JSON reading) have no memory errors. Nothing more is proved of them. | |
| **Tested** | Real matches from click to result, Stop, a stopped or killed Entomatica, a killed add-on, a silent guest, a lying guest, guests that send too much, and refusals without a kernel, KVM, QEMU or the user bus. After each, no process, unit, socket or folder is left. | `tests/e2e.py` |
| **Tested** | If the add-on is killed with `kill -9`, the virtual machine ends by itself: 6 seconds later for a match of one round, and 36 seconds after the start for a guest that never ends. The limit grows by 6 seconds for each round. | `tests/e2e.py` |
| **Tested** | If a guest broke out of QEMU, it would find none of your terminals, shared memory, environment variables or files in your home folder. | `tests/e2e.py` |
| **Tested** | The counting of blocks, hits, repairs and copies during a match, which the proved points are made from, and the words and totals in the panel. | `br_bots`, `br_bus` |
| **Tested** | The formula reader accepts the intended grammar, and a bot's formula is always valid. | `br_rules`, `br_bots` |
| **Trusted** | QEMU, KVM, the Linux kernel, systemd and the processor keep the virtual machine inside, and the options mean what their manuals say. A flaw there could let a guest out. | |
| **Trusted** | Rattle's own trusted base: its proof checker, its model of the processor and its model of Linux. Its [threat model](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md) lists known holes. | |
| **Trusted** | The specifications say what we mean. People have to read them. | `specs/` |
| **Not proved** | The sending between both sides: cutting what arrives into lines is proved, but not the serial line or the programs at its ends. | `br_addon`, `br_guest` |
| **Not proved** | That `br_addon` carries out what the proved parts decide, in every order of events. It is a short program to read. | `br_addon` |
| **Not proved** | That reading and writing JSON always ends without a crash. | `br_json`, `br_bus` |
| **Not proved** | The panel, which is HTML and JavaScript, and Entomatica itself. | `ui/` |

Known limits:

- Only Debian 13 with systemd 257 and QEMU 10.0 was tried.
- The add-on checks that the kernel really holds the memory limit before it sends a match, and refuses if it doesn't.
- If the add-on is killed, its virtual machine stays until it ends by itself. Until then a new match is refused.
- A guest that broke out of QEMU could still read the programs in `/usr`, and any folder in `/` that isn't a standard one, such as `/data`.
- With the panel open in two windows, closing one stops the other's updates until you click into it.

## License

GPL-3.0, see `LICENSE`. The programs contain Rattle's standard library (Apache-2.0), whose license and notice are in `licenses/` in the built folder.
