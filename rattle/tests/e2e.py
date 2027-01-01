#!/usr/bin/env python3
"""Plays real matches through a real Entomatica, in a home folder of its own, and looks for anything left behind.

Usage: tests/e2e.py [PART..]     after tools/build. Parts: see the functions named part_*. Without one it runs them all.
It needs `entomatica` on the PATH (or its path in $ENTOMATICA), and bwrap for `part_refused`.
It doesn't use or change your own ~/.entomatica. Don't play a match yourself meanwhile: it would count as left behind."""
import glob
import json
import os
import pty
import shutil
import signal
import socket
import struct
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENTOMATICA = os.environ.get("ENTOMATICA") or shutil.which("entomatica") or os.path.expanduser("~/.cargo/bin/entomatica")
RUNTIME = os.environ["XDG_RUNTIME_DIR"]
ID = "spring.battle-royale"


def leftovers():
    """Every trace of a VM: its process, its unit, and its folder with the sockets."""
    found = glob.glob(RUNTIME + "/br-*")
    for file in glob.glob("/proc/[0-9]*/cmdline"):
        try:
            words = open(file, "rb").read().split(b"\0")
        except OSError:
            continue
        if b"qemu" in words[0] and any(b"/br-" in it for it in words):
            found.append("process " + file.split("/")[2])
    units = subprocess.run(["systemctl", "--user", "list-units", "--all", "--plain", "--no-legend", "br-*"],
                           capture_output=True, text=True, check=True).stdout
    return found + units.splitlines()


def until_clean(limit):
    """Seconds until nothing is left."""
    start = time.monotonic()
    while left := leftovers():
        assert time.monotonic() - start < limit, f"left behind after {limit} s: {left}"
        time.sleep(0.05)
    return time.monotonic() - start


class Engine:
    """Entomatica with the add-on, and the editor's part in it: a host of panels on the add-on bus."""

    def __init__(self, guest=None, inside=()):
        assert not leftovers(), leftovers()
        # Not in /tmp, where some systems allow no programs.
        os.makedirs(HERE + "/out", exist_ok=True)
        self.top = tempfile.mkdtemp(prefix="e2e-", dir=HERE + "/out")
        self.bus = self.socket = None
        try:
            self.open(guest, inside)
        except BaseException:
            self.close()
            raise

    def open(self, guest, inside):
        self.bundle = self.top + "/bundle"
        shutil.copytree(HERE + "/dist", self.bundle)
        if guest:
            with open(self.top + "/guest", "wb") as file:
                file.write(guest)
            subprocess.run([HERE + "/tools/image", self.top + "/guest", self.bundle + "/guest.cpio"], check=True)
        os.mkdir(self.top + "/home", 0o700)
        self.env = {**os.environ, "ENTOMATICA_HOME": self.top + "/home"}
        self.run("install", self.bundle)
        self.run("enable", ID, "--grant", "ui.panel", "--grant", "ui.slots")
        self.bus = subprocess.Popen([*inside, ENTOMATICA, "addons", "bus"], env=self.env,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        file = self.top + "/home/addons/bus.json"
        wait_for(lambda: os.path.exists(file))
        info = json.load(open(file))
        self.socket = socket.socket(socket.AF_UNIX)
        self.socket.connect(info["endpoint"])
        self.held = b""
        self.states = []
        self.pills = []
        self.send("hello", {"protocol": 2, "token": info["token"], "addon_id": "entomatica.ui_host", "version": "1",
                            "mode": "companion", "nonce": "e2e"})
        self.launch()

    def launch(self):
        """Starts the add-on, and opens its panel."""
        # Not by `addons start`, which would start it outside `inside` if the bus is slow to answer.
        self.send("control.start_addon", {"addon_id": ID})
        self.click("panel_opened")
        self.states = []
        # The add-on may not have connected yet, so the page's own `ready` is repeated, as its focus event does.
        deadline = time.monotonic() + 10
        while not any(s["phase"] == "idle" for s in self.states):
            assert time.monotonic() < deadline, "the add-on never answered: " + self.errors()
            self.click("ready")
            self.listen(0.3)

    def run(self, *words):
        done = subprocess.run([ENTOMATICA, "addons", *words], env=self.env, capture_output=True, text=True)
        assert done.returncode == 0, done.stdout + done.stderr

    def send(self, method, params):
        self.socket.sendall(json.dumps({"id": "e2e", "method": method, "params": params}).encode() + b"\n")

    def click(self, event, payload=None):
        self.send("ui.host_event", {"addon_id": ID, "source": "panel", "panel_id": "arena", "event": event,
                                    "payload": payload or {}})

    def start(self, rounds=1, aggression="cutthroat"):
        self.states, self.pills = [], []
        self.click("start", {"aggression": aggression, "rounds": rounds})

    def listen(self, seconds):
        self.socket.settimeout(seconds)
        try:
            more = self.socket.recv(1 << 20)
        except TimeoutError:
            return
        assert more, "the bus closed"
        *lines, self.held = (self.held + more).split(b"\n")
        for line in lines:
            params = json.loads(line).get("params") or {}
            if params.get("addon_id") == ID and "message" in params:
                self.states.append(params["message"])
            if params.get("op") == "ui.slot.update":
                self.pills.append((params.get("descriptor") or {}).get("text"))

    def until(self, test, limit):
        """The first state that fits."""
        deadline = time.monotonic() + limit
        while True:
            for state in self.states:
                if test(state):
                    return state
            assert time.monotonic() < deadline, f"no such state in {limit} s: {self.states[-1:]} {self.errors()}"
            self.listen(0.2)

    def pid(self):
        return json.load(open(f"{self.top}/home/addons/runtime/{ID}.json"))["pid"]

    def errors(self):
        try:
            return open(f"{self.top}/home/addons/runtime/{ID}.stderr.log").read()
        except OSError:
            return ""

    def close(self):
        if self.bus and self.bus.poll() is None:
            subprocess.run([ENTOMATICA, "addons", "stop", ID], env=self.env, capture_output=True)
            self.bus.terminate()
        if self.bus:
            self.bus.wait(10)
        if self.socket:
            self.socket.close()
        shutil.rmtree(self.top)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()


def wait_for(test, limit=10):
    deadline = time.monotonic() + limit
    while not test():
        assert time.monotonic() < deadline, "timed out"
        time.sleep(0.05)


def say(text):
    print("  " + text, flush=True)


def phase(name):
    return lambda state: state["phase"] == name


def program(line):
    """A Linux program for the VM that writes `line` to the match line, and then sleeps for ever."""
    path = b"/dev/ttyS1\0"
    code = (b"\xb8\x02\x00\x00\x00" b"\x48\x8d\x3d\x25\x00\x00\x00" b"\xbe\x01\x00\x00\x00" b"\x0f\x05"  # open(path, O_WRONLY)
            b"\x89\xc7" b"\xb8\x01\x00\x00\x00" b"\x48\x8d\x35\x1b\x00\x00\x00" b"\xba" + struct.pack("<I", len(line)) + b"\x0f\x05"  # write(it, line)
            b"\xb8\x22\x00\x00\x00" b"\x0f\x05" b"\xeb\xf7")  # pause(), again and again
    assert len(code) == 49 and len(path) == 11  # which the two addresses above rely on
    size, base = 120 + len(code + path + line), 0x400000
    return (b"\x7fELF\x02\x01\x01" + bytes(9) + struct.pack("<HHIQQQIHHHHHH", 2, 62, 1, base + 120, 64, 0, 0, 64, 56, 1, 0, 0, 0)
            + struct.pack("<IIQQQQQQ", 1, 5, 0, base, base, size, size, 4096) + code + path + line)


def part_matches():
    """Two matches, one after the other, seen to their ends."""
    with Engine() as it:
        for rounds, aggression in ((1, "cutthroat"), (2, "unhinged")):
            begun = time.monotonic()
            it.start(rounds, aggression)
            it.until(phase("playing"), 10)
            up = time.monotonic() - begun
            units = [line for line in leftovers() if ".service" in line]
            assert len(units) == 1, units
            last = it.until(lambda s: s["phase"] in ("over", "failed"), 60)
            took = time.monotonic() - begun
            assert last["phase"] == "over", last["why"]
            seen = []
            for state in it.states:
                if state["phase"] == "playing" and state["turn"] and (state["round"], state["turn"]) not in seen:
                    seen.append((state["round"], state["turn"]))
            assert seen == [(r, t) for r in range(1, rounds + 1) for t in range(1, 6)], seen
            assert len(last["fighters"]) == 4 and all(0 <= f["score"] <= 100 for f in last["fighters"])
            it.listen(1)
            assert it.pills[0] == "Battle Royale: starting" and it.pills[-1] is None, it.pills
            say(f"{rounds} round(s): the VM answered after {up:.2f} s, over after {took:.1f} s, "
                f"nothing left {until_clean(3):.2f} s later")
            say("  " + ", ".join(f"{f['name']} {f['total'] + f['score']}" for f in last["fighters"]))


def part_stop():
    """The user clicks Stop while it starts, and in the middle."""
    with Engine() as it:
        it.start()
        it.click("stop")
        it.until(phase("idle"), 5)
        say(f"Stop at once: nothing left after {until_clean(3):.2f} s")
        it.start()
        it.until(lambda s: s["turn"] == 2, 15)
        it.click("stop")
        it.until(phase("idle"), 5)
        say(f"Stop in turn 2: nothing left after {until_clean(3):.2f} s")
        it.start()
        it.until(lambda s: s["turn"] == 1, 15)
        say("and the next match starts")


def part_closed():
    """Entomatica stops the add-on, or dies, in the middle."""
    with Engine() as it:
        it.start()
        it.until(lambda s: s["turn"] == 1, 15)
        # The command itself may take seconds longer, while Entomatica saves its files.
        stopping = subprocess.Popen([ENTOMATICA, "addons", "stop", ID], env=it.env, stdout=subprocess.DEVNULL)
        say(f"`addons stop`: nothing left after {until_clean(3):.2f} s")
        assert stopping.wait(20) == 0
    with Engine() as it:
        it.start()
        it.until(lambda s: s["turn"] == 1, 15)
        it.bus.kill()
        say(f"the bus was killed: nothing left after {until_clean(3):.2f} s")


def part_killed():
    """The add-on gets SIGKILL in the middle, so only systemd and the guest itself can end the VM."""
    for name, guest, limit in (("the house bots in turn 1", None, 20), ("a guest that never ends", program(b"1 \n"), 50)):
        with Engine(guest) as it:
            it.start()
            begun = time.monotonic()
            it.until(phase("playing") if guest else lambda s: s["turn"] == 1, 15)
            os.kill(it.pid(), signal.SIGKILL)
            killed = time.monotonic()
            time.sleep(0.3)
            assert leftovers(), "the VM should still run"
            it.launch()
            it.start()
            assert "earlier match" in it.until(phase("failed"), 5)["why"]
            until_clean(limit)
            say(f"kill -9 with {name}: the VM was gone {time.monotonic() - killed:.1f} s later, {time.monotonic() - begun:.1f} s after the start")


def part_hidden():
    """What QEMU could see of this computer if a guest broke out of it."""
    terminal, _ = pty.openpty()
    with Engine() as it, tempfile.NamedTemporaryFile(dir="/dev/shm", prefix="e2e-"):
        it.start()
        it.until(lambda s: s["turn"] == 1, 15)
        qemu = "/proc/" + [line for line in leftovers() if line.startswith("process ")][0].split()[1]
        for folder in ("/sys", "/dev/pts", "/dev/shm", "/dev/hugepages", os.path.expanduser("~"), "/etc", "/tmp"):
            try:
                seen = os.listdir(qemu + "/root" + folder)
            except (PermissionError, FileNotFoundError):
                seen = []
            # Only the way to guest.cpio is there.
            assert not seen or folder == os.path.expanduser("~") and len(seen) == 1, (folder, seen)
        names = {it.split(b"=")[0] for it in open(qemu + "/environ", "rb").read().split(b"\0") if it}
        assert not names, names
        say("no terminal, shared memory, home folder or environment variable")
    os.close(terminal)


def part_guests():
    """Guests that are silent, that lie, or that send too much."""
    for name, guest, why in (("silent", program(b""), "silent"), ("a liar", program(b"1 \n4 \n"), "can't be right"),
                             ("an endless line", program(b"1 \n" + b" " * 100000), "too much"),
                             ("endless lines", program(b"1 \n" + b"x\n" * 50000), "too much")):
        with Engine(guest) as it:
            it.start()
            begun = time.monotonic()
            last = it.until(phase("failed"), 30)
            assert why in last["why"], last["why"]
            say(f"{name}: refused after {time.monotonic() - begun:.1f} s, nothing left {until_clean(3):.2f} s later: {last['why']}")


def part_folder():
    """A folder that looks like a match's is in the way, and nothing deletes it."""
    with Engine() as it:
        folder = RUNTIME + "/br-0123456789abcdef"
        os.mkdir(folder)
        try:
            it.start()
            why = it.until(phase("failed"), 10)["why"]
        finally:
            os.rmdir(folder)
        assert folder in why, why
        say(why)


def part_refused():
    """Something is missing. No VM may start, and nothing may run instead."""
    hide = ["bwrap", "--die-with-parent", "--dev-bind", "/", "/"]
    for name, inside, why in (
            ("no readable kernel", ["--tmpfs", "/boot"], "kernel"),
            ("no KVM", ["--dev", "/dev"], "KVM"),
            ("no QEMU", ["--tmpfs", "/usr/bin"], "QEMU"),
            ("no user bus", ["--ro-bind", "/dev/null", RUNTIME + "/bus"], "user bus")):
        with Engine(inside=[*hide, *inside, "--"]) as it:
            it.start()
            last = it.until(phase("failed"), 10)
            assert why in last["why"] and not last["fighters"] and last["round"] == 0, last
            assert not any(s["phase"] == "playing" for s in it.states)
            assert not leftovers(), leftovers()
            say(f"{name}: {last['why']}")


def main():
    parts = {name[5:]: it for name, it in globals().items() if name.startswith("part_")}
    for name in sys.argv[1:] or parts:
        print(name + ": " + parts[name].__doc__.splitlines()[0], flush=True)
        parts[name]()
    assert not leftovers(), leftovers()
    print("all passed, and no QEMU process, unit, socket or folder is left")


if __name__ == "__main__":
    main()
