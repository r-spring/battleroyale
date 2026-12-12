"""One simultaneous turn. Only this bundled interpreter runs in the guest."""
import ast
import json
import operator
import os
from pathlib import Path
import random
import subprocess
import sys

ARENA = Path("/srv/arena")
OPERATORS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
             ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod}
FUNCTIONS = {"abs": abs, "min": min, "max": max}


def calculate(node, x):
    """Interpret a small integer expression, never run Python supplied by a player."""
    if isinstance(node, ast.Name) and node.id == "x":
        result = x
    elif isinstance(node, ast.Constant) and type(node.value) is int:
        result = node.value
    elif isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
        result = -calculate(node.operand, x)
    elif isinstance(node, ast.BinOp) and type(node.op) in OPERATORS:
        result = OPERATORS[type(node.op)](calculate(node.left, x), calculate(node.right, x))
    elif (isinstance(node, ast.Call) and isinstance(node.func, ast.Name)
          and node.func.id in FUNCTIONS and not node.keywords and len(node.args) <= 4):
        result = FUNCTIONS[node.func.id](*(calculate(arg, x) for arg in node.args))
    else:
        raise ValueError("Unsupported expression")
    if abs(result) > 10**12:
        raise ValueError("Integer limit exceeded")
    return result


def grade(expression, cases):
    if not expression or len(expression) > 160:
        return -1
    try:
        tree = ast.parse(expression, mode="eval")
        if sum(1 for _ in ast.walk(tree)) > 64:
            return -1
        return sum(calculate(tree.body, x) == expected for x, expected in cases)
    except (ValueError, SyntaxError, ArithmeticError, TypeError, RecursionError):
        return -1


def propose(cases, turn, style, rng):
    # Search programs in stages. Each policy starts with a different grammar.
    templates = ["x", "x * x", "abs(x)", "x * (x + 1) // 2", "x * (x - 1) // 2"]
    for n in range(2, 10):
        templates.extend([f"x // {n}", f"x % {n}", f"max(x, {n})", f"min(x, {n})",
                          f"(x + {n - 1}) // {n}", f"x + x // {n}", f"x - x // {n}"])
    rng.shuffle(templates)
    if turn == 1:
        prefix = {"speedrunner": "x", "fortress-engineer": "abs(x)",
                  "chaos-saboteur": "x % 3", "spy-counterintel": "x * x"}
        templates = [prefix.get(style, "x")] + templates[:5]
    programs = {"x", "0"}
    for term in templates:
        tree = ast.parse(term, mode="eval").body
        values = [(calculate(tree, x), y) for x, y in cases]
        # Fit integer scale and offset to pairs of examples.
        for a, b in values[:4]:
            for c, d in values:
                if a == c or (d - b) % (c - a):
                    continue
                factor = (d - b) // (c - a)
                offset = b - factor * a
                text = term if factor == 1 else f"{factor} * ({term})"
                if offset:
                    text += f" + {offset}" if offset > 0 else f" - {-offset}"
                programs.add(text)
        programs.add(term)
    programs.update(str(y) for _, y in cases)
    return max(sorted(programs), key=lambda text: (grade(text, cases), -len(text)))


def strategy(player, state):
    seat = player["seat"]
    rng = random.Random(f'{state["seed"]}:{state["round"]}:{state["turn"]}:{seat}')
    style = player["persona"]
    turn = state["turn"]
    own = player["text"]
    cases = state["cases"]
    opponents = [p for p in state["players"] if p["seat"] != seat and not p["out"]]
    rng.shuffle(opponents)
    best = max(opponents, key=lambda p: p["passed"], default=None)
    if not own:
        return {"action": "write", "text": propose(cases, turn, style, rng),
                "say": rng.choice(["I read the examples. Mostly.", "Ship it before it notices.", "No refunds."])}
    if player["hit"] and player["backup"] and grade(player["backup"], cases) > player["passed"]:
        return {"action": "restore", "say": "I kept the receipt."}
    if best and best["passed"] > player["passed"] and style == "spy-counterintel":
        return {"action": "copy", "target": best["seat"], "say": "Our solution, comrade."}
    if player["passed"] < len(cases):
        proposal = propose(cases, turn, style, rng)
        if grade(proposal, cases) > player["passed"]:
            return {"action": "write", "text": proposal, "say": "A suspiciously good patch."}
    risk = {"tactical": .23, "cutthroat": .52, "unhinged": .78}[state["aggression"]]
    risk += {"fortress-engineer": -.32, "chaos-saboteur": .2, "speedrunner": -.1}.get(style, 0)
    if player["previousHits"]:
        risk -= .12
    if turn == state["turns"] and style == "fortress-engineer":
        risk = 0
    if best and best["text"] and (rng.random() < risk or (style == "chaos-saboteur" and turn == 2)):
        return {"action": "jam", "target": best["seat"],
                "say": rng.choice(["One tiny adjustment.", "I fixed it worse.", "You're welcome."])}
    return {"action": "guard", "say": rng.choice(["Hands off the parentheses.", "Nice try.", "My brackets are insured."])}


def contestant():
    data = json.load(sys.stdin)
    if "save" in data:
        os.umask(0o007)
        (ARENA / f'entry-{data["seat"]}.txt').write_text(data["save"], encoding="utf-8")
        return
    player = data["player"]
    move = strategy(player, data["state"]) if player["local"] else player["move"]
    print(json.dumps(move))


def as_fighter(seat, payload):
    account = f"fighter{seat}"
    response = subprocess.run(
        ["/usr/bin/python3", "-I", __file__, "contestant"], user=account, group=account,
        extra_groups=["contestants"], cwd=ARENA, env={"LANG": "C.UTF-8"},
        input=json.dumps(payload), capture_output=True, text=True, timeout=5, check=True,
    )
    return json.loads(response.stdout) if response.stdout else None


def resolve(state):
    players = state["players"]
    cases = state["cases"]
    moves = []
    results = []
    for seat, player in enumerate(players, 1):
        player["seat"] = seat
        if state["turn"] > 1:
            player["text"] = (ARENA / f"entry-{seat}.txt").read_text(encoding="utf-8")
        player["passed"] = max(0, grade(player["text"], cases)) if cases else 0
        results.append({"text": player["text"], "backup": player["backup"], "hit": False,
                        "blocked": 0, "landed": False, "action": "out", "say": ""})
    for player in players:
        move = {} if player["out"] else as_fighter(player["seat"], {"player": player, "state": state})
        moves.append(move if isinstance(move, dict) else {})

    # Players decide against the same snapshot. Resolve writes and shields first.
    for player, move, row in zip(players, moves, results):
        if player["out"]:
            continue
        action = move.get("action")
        target = move.get("target")
        row["action"] = "miss"
        if isinstance(move.get("say"), str):
            row["say"] = move["say"][:140]
        if action == "write":
            text = move.get("text")
            if not isinstance(text, str) or not text.strip() or len(text) > 8192:
                continue
            if cases and grade(text.strip(), cases) < 0:
                continue
            row["text"] = text.strip() if cases else text
        elif action in ("jam", "copy"):
            if type(target) is not int or not 1 <= target <= len(players) or target == player["seat"]:
                continue
            rival = players[target - 1]
            if rival["out"] or not rival["text"]:
                continue
            row["target"] = target
            if action == "copy":
                row["text"] = rival["text"]
        elif action == "restore" and player["hit"] and player["backup"]:
            row["text"] = player["backup"]
        elif action != "guard":
            continue
        row["action"] = action

    for attacker in results:
        if attacker["action"] != "jam":
            continue
        victim = results[attacker["target"] - 1]
        if victim["action"] == "guard":
            victim["blocked"] += 1
        elif not victim["hit"] and victim["text"]:
            changed = f'({victim["text"]}) + 1' if cases else state["initial"]
            if changed != victim["text"] and (not cases or grade(changed, cases) >= 0):
                victim.update(backup=victim["text"], text=changed, hit=True)
                attacker["landed"] = True

    for seat, row in enumerate(results, 1):
        if cases:
            row["passed"] = max(0, grade(row["text"], cases))
        as_fighter(seat, {"seat": seat, "save": row["text"]})
    return results


if __name__ == "__main__":
    if sys.argv[1:] == ["contestant"]:
        contestant()
    else:
        with open("/home/ubuntu/turn.json", encoding="utf-8") as packet:
            print(json.dumps(resolve(json.load(packet)), ensure_ascii=False))
