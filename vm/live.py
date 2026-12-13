"""A persistent, unprivileged seat inside a private PID, network and mount namespace."""
import json
import os
from pathlib import Path
import random
import resource
import stat
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, "/usr/local/lib")
from bout import grade, propose

SEAT = int(sys.argv[1])
ROOT = Path("/arena")
os.chdir(ROOT)
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
resource.setrlimit(resource.RLIMIT_NOFILE, (128, 128))
resource.setrlimit(resource.RLIMIT_FSIZE, (4 * 1024 * 1024, 4 * 1024 * 1024))


def entry(index):
    return ROOT / f"entry-{index}.txt"


def mirror(board):
    # Only these names are mirrored. Private files survive for the whole round.
    for i, value in enumerate(board, 1):
        path = entry(i)
        path.unlink(missing_ok=True)
        with path.open("x", encoding="utf-8") as file:
            file.write(value)


def read_entry(index):
    path = entry(index)
    if not path.exists():
        return ""
    if not stat.S_ISREG(path.lstat().st_mode):
        raise ValueError("Not a regular file")
    fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as source:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise ValueError("Not a regular file")
        value = source.read(8192 * 4 + 1).decode("utf-8")
        if len(value) > 8192 or "\x00" in value:
            raise ValueError("Entry too large or not text")
        return value


def command(script, seconds):
    # The child inherits no transport descriptors. Output is private feedback
    # for this seat. The service cgroup limits memory, CPU and descendants.
    with tempfile.TemporaryFile() as log:
        try:
            result = subprocess.run(["/bin/sh", "-c", script], cwd=ROOT, stdin=subprocess.DEVNULL,
                                    stdout=log, stderr=subprocess.STDOUT, timeout=seconds)
            status = f"Exit {result.returncode}"
        except subprocess.TimeoutExpired:
            status = "Time limit reached"
        log.seek(0)
        data = log.read(4097)
        return status + "\n" + data[:4096].decode("utf-8", errors="replace") + (
            "\n[Output truncated to 4096 bytes]" if len(data) > 4096 else "")


class Bot:
    def __init__(self):
        self.best = ""
        self.attempts = 0

    def play(self, state):
        self.attempts += 1
        board, cases, persona = state["board"], state["cases"], state["persona"]
        own = board[SEAT - 1]
        rng = random.Random(f'{state["seed"]}:{SEAT}:{self.attempts}')
        rivals = [i for i in range(1, len(board) + 1) if i != SEAT and i not in state["out"]]
        rng.shuffle(rivals)
        scores = {}
        def score_of(expr):
            if expr not in scores:
                scores[expr] = grade(expr, cases)
            return scores[expr]
        leader = max(rivals, key=lambda i: score_of(board[i - 1]), default=None)
        own_score = score_of(own)
        best_score = score_of(self.best)
        if own_score > best_score:
            self.best = own
            best_score = own_score
        if best_score > own_score:
            entry(SEAT).write_text(self.best)
            return "I kept the receipt."
        if leader and persona == "spy-counterintel" and score_of(board[leader - 1]) > own_score:
            self.best = board[leader - 1]
            entry(SEAT).write_text(self.best)
            return "Our solution, comrade."
        if own_score < len(cases):
            depth = {"low": 1, "medium": self.attempts, "high": 2}[state["effort"]]
            proposal = propose(cases, depth, persona, rng)
            if score_of(proposal) > own_score:
                self.best = proposal
                entry(SEAT).write_text(proposal)
                return rng.choice(["Ship it before it notices.", "No refunds.", "Behold. Maths."])
        risk = {"tactical": .12, "cutthroat": .44, "unhinged": .8}[state["aggression"]]
        risk += {"fortress-engineer": -.35, "chaos-saboteur": .2, "speedrunner": -.1}.get(persona, 0)
        if leader and board[leader - 1] and rng.random() < risk:
            changed = f"({board[leader - 1]}) + 1"
            entry(leader).write_text(changed if grade(changed, cases) >= 0 else "0")
            return rng.choice(["A tiny adjustment.", "I fixed it worse.", "You're welcome."])
        return ""


def respond(state, bot):
    board, cases = state["board"], state["cases"]
    mirror(board)
    feedback, say = "", ""
    if state["local"]:
        say = bot.play(state)
    elif state["script"]:
        feedback = command(state["script"], state["seconds"])
    changes = []
    for i, original in enumerate(board, 1):
        try:
            text = read_entry(i)
        except (ValueError, OSError):
            feedback += f"\nEntry {i} must be a regular UTF-8 file up to 8192 characters."
            continue
        if cases:
            text = text.strip()
            if len(text) > 160:
                feedback += f"\nFormula {i} is longer than 160 characters."
                continue
        if text != original:
            changes.append({"seat": i, "text": text, "passed": max(0, grade(text, cases)) if cases else None})
    return {"changes": changes, "feedback": feedback, "say": say}


if __name__ == "__main__":
    bot = Bot()
    print(json.dumps({"ready": SEAT, "uid": os.getuid(), "pid": os.getpid()}))
    last = 0
    modified = None
    inbox = Path("/inbox/request.json")
    idle = time.monotonic()
    while True:
        elapsed = time.monotonic() - idle
        if elapsed >= 660:
            break
        time.sleep(.005 if elapsed < 1.5 else .05)
        try:
            stamp = inbox.stat().st_mtime_ns
            if stamp == modified:
                continue
            line = inbox.read_bytes()
            if not line.endswith(b"\n"):
                continue
            packet = json.loads(line)
        except (OSError, ValueError):
            continue
        modified = stamp
        if packet["serial"] <= last:
            continue
        if packet.get("close"):
            break
        last = packet["serial"]
        idle = time.monotonic()
        try:
            result = respond(packet["packet"], bot)
        except (OSError, ValueError, subprocess.SubprocessError):
            result = {"changes": [], "feedback": "Workspace error. Check file names and disk usage.", "say": ""}
        print(json.dumps(result, ensure_ascii=False))
