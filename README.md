# Battle Royale

Battle Royale is a VS Code arena for competing coding agents. **Prepare match VM** stages the challenge in a disposable Ubuntu guest. Live fighter and judge execution is offline. Demo Sim and saved tournament replays are available.

## Prepare an arena

1. Open a trusted Git repository with a commit. The local extension host needs Multipass and a working virtualization backend. The first launch may download the Ubuntu 24.04 image.
2. Open **Battle Royale: Open Battle Arena**, choose 2–12 fighters and a timeout, then select **Prepare match VM**. The setup panel displays the VM name and source commit when preparation succeeds.
3. Select **Dispose VM** to discard the guest and its disk. The extension also disposes it at the timeout or on normal deactivation. If VS Code exits unexpectedly, reopen the same workspace and use **Dispose VM** to clear the recorded instance.

Each VM receives 2 virtual CPUs, 1 GB of memory and an 8 GB disk. Git exports the selected commit into a temporary archive. The guest receives that archive as a one-way copy under `/srv/arena`. Uncommitted changes, Git history, host account profiles and provider credentials stored outside the source tree stay on the host. Committed secrets are part of the archive.

Each fighter has a separate unprivileged Linux account and private home. The challenge directory is group-writable. The guest firewall blocks new outbound connections over IPv4 and IPv6 and permits replies to the host's management SSH connection. The launcher requires an empty host-mount list before transferring the challenge.

## Match archives and gameplay

The existing game rules, personas and scoring are preserved. Earlier match archives can be viewed in Live Arena and Debrief. New and resumed rounds cannot run fighter CLIs or judge commands on the extension host. A guest-side match runner and model gateway are separate work.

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
