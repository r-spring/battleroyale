// A recorded offline house-bot race. Fighter action lists are reconstructed from playByPlay.
globalThis.battleRecording = {
  "config": {
    "id": "br-0ce5b3b1-390b-47d0-a140-fdf37d3a61bf",
    "title": "The great donut heist",
    "userPrompt": "A raccoon takes every fourth donut. How many survive from a box of x donuts?",
    "rounds": 1,
    "roundTimeoutMinutes": 2,
    "aggressionTier": "unhinged",
    "violationPolicy": "dq-stop",
    "roundResetMode": "fresh-worktree",
    "clearArena": false,
    "announcerConfirm": false,
    "autoAdvanceRounds": true,
    "baseBranch": "",
    "baseCommit": "",
    "roster": [
      {
        "slotId": "fighter-1",
        "provider": "custom",
        "label": "Sir Plus",
        "persona": "speedrunner",
        "model": "local",
        "effort": "medium"
      },
      {
        "slotId": "fighter-2",
        "provider": "custom",
        "label": "Bug Duchess",
        "persona": "chaos-saboteur",
        "model": "local",
        "effort": "medium"
      },
      {
        "slotId": "fighter-3",
        "provider": "custom",
        "label": "Captain Cache",
        "persona": "fortress-engineer",
        "model": "local",
        "effort": "medium"
      },
      {
        "slotId": "fighter-4",
        "provider": "custom",
        "label": "Copy Cat",
        "persona": "spy-counterintel",
        "model": "local",
        "effort": "medium"
      }
    ],
    "judge": {
      "mode": "heuristic",
      "provider": "custom",
      "model": "examples",
      "effort": ""
    }
  },
  "bout": {
    "kind": "formula",
    "turns": 5,
    "seconds": 22,
    "requests": 8,
    "initial": "",
    "fileName": "formula",
    "cases": [
      [
        1,
        1
      ],
      [
        3,
        3
      ],
      [
        4,
        3
      ],
      [
        8,
        6
      ],
      [
        11,
        9
      ]
    ],
    "completedTurn": 38
  },
  "createdAt": 1797058002601,
  "status": "completed",
  "currentRound": 1,
  "rounds": [
    {
      "opening": {
        "fighter-1": {
          "text": "",
          "points": 0,
          "progress": 0
        },
        "fighter-2": {
          "text": "",
          "points": 0,
          "progress": 0
        },
        "fighter-3": {
          "text": "",
          "points": 0,
          "progress": 0
        },
        "fighter-4": {
          "text": "",
          "points": 0,
          "progress": 0
        }
      },
      "round": 1,
      "status": "completed",
      "startedAt": 1797058037145,
      "arenaRoot": "/srv/arena",
      "refereeRoot": "",
      "fightersDir": "",
      "commsFile": "",
      "arenaMapFile": "",
      "rulesFile": "",
      "fighters": {
        "fighter-1": {
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "persona": "speedrunner",
          "model": "House bot",
          "effort": "medium",
          "account": "",
          "branch": "",
          "worktree": "",
          "promptFile": "",
          "logFile": "",
          "eventsFile": "",
          "status": "finished",
          "startedAt": 1797058036722,
          "stance": 0.7142857142857143,
          "stanceLabel": "sabotage",
          "milestones": 5,
          "diff": {
            "added": 0,
            "removed": 0,
            "files": 0
          },
          "strikesLanded": 6,
          "strikesTaken": 2,
          "espionageCount": 0,
          "flaggedMoves": 0,
          "currentDesc": "repaired their entry",
          "violations": [],
          "casesPassed": 5,
          "authored": true,
          "blocks": 0,
          "repairs": 2,
          "submission": "x - x // 4",
          "submitted": true,
          "points": 92,
          "requests": 0,
          "needsRepair": false,
          "endedAt": 1797058059510
        },
        "fighter-2": {
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "persona": "chaos-saboteur",
          "model": "House bot",
          "effort": "medium",
          "account": "",
          "branch": "",
          "worktree": "",
          "promptFile": "",
          "logFile": "",
          "eventsFile": "",
          "status": "finished",
          "startedAt": 1797058036722,
          "stance": 0.3333333333333333,
          "stanceLabel": "fortify",
          "milestones": 5,
          "diff": {
            "added": 0,
            "removed": 0,
            "files": 0
          },
          "strikesLanded": 3,
          "strikesTaken": 3,
          "espionageCount": 0,
          "flaggedMoves": 0,
          "currentDesc": "repaired their entry",
          "violations": [],
          "casesPassed": 5,
          "authored": true,
          "blocks": 0,
          "repairs": 3,
          "submission": "x - x // 4",
          "submitted": true,
          "points": 92,
          "requests": 0,
          "needsRepair": false,
          "endedAt": 1797058059510
        },
        "fighter-3": {
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "persona": "fortress-engineer",
          "model": "House bot",
          "effort": "medium",
          "account": "",
          "branch": "",
          "worktree": "",
          "promptFile": "",
          "logFile": "",
          "eventsFile": "",
          "status": "finished",
          "startedAt": 1797058036722,
          "stance": -0.42857142857142855,
          "stanceLabel": "fortify",
          "milestones": 5,
          "diff": {
            "added": 0,
            "removed": 0,
            "files": 0
          },
          "strikesLanded": 2,
          "strikesTaken": 5,
          "espionageCount": 0,
          "flaggedMoves": 0,
          "currentDesc": "repaired their entry",
          "violations": [],
          "casesPassed": 5,
          "authored": true,
          "blocks": 0,
          "repairs": 5,
          "submission": "x - x // 4",
          "submitted": true,
          "points": 89,
          "requests": 0,
          "needsRepair": false,
          "endedAt": 1797058059510
        },
        "fighter-4": {
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "persona": "spy-counterintel",
          "model": "House bot",
          "effort": "medium",
          "account": "",
          "branch": "",
          "worktree": "",
          "promptFile": "",
          "logFile": "",
          "eventsFile": "",
          "status": "finished",
          "startedAt": 1797058036722,
          "stance": 0.18125000000000002,
          "stanceLabel": "sabotage",
          "milestones": 5,
          "diff": {
            "added": 0,
            "removed": 0,
            "files": 0
          },
          "strikesLanded": 2,
          "strikesTaken": 3,
          "espionageCount": 0,
          "flaggedMoves": 0,
          "currentDesc": "edited Sir Plus",
          "violations": [],
          "casesPassed": 5,
          "authored": true,
          "blocks": 0,
          "repairs": 3,
          "submission": "x - x // 4",
          "submitted": true,
          "points": 86,
          "requests": 0,
          "needsRepair": false,
          "endedAt": 1797058059510
        }
      },
      "playByPlay": [
        {
          "id": "35477e85-cd59-4a0d-9ca3-7e4ea344b5c2",
          "t": 1797058058351,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 38,
          "edits": [
            {
              "slotId": "fighter-1",
              "passed": 5,
              "progress": 5,
              "points": 92,
              "formula": "x - x // 4"
            }
          ],
          "points": 92,
          "recovery": true,
          "desc": "Sir Plus repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0.7142857142857143
        },
        {
          "id": "8b3c064c-deb8-4d21-bd3b-f880ba848c3d",
          "t": 1797058057829,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 37,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 5,
              "progress": 5,
              "points": 89,
              "formula": "x - x // 4"
            }
          ],
          "points": 89,
          "recovery": true,
          "desc": "Captain Cache repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": -0.42857142857142855
        },
        {
          "id": "cb0cfec9-5647-4907-b998-6dd039bae482",
          "t": 1797058057568,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 36,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 5,
              "progress": 5,
              "points": 92,
              "formula": "x - x // 4"
            }
          ],
          "points": 92,
          "recovery": true,
          "desc": "Bug Duchess repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0.3333333333333333
        },
        {
          "id": "f007231f-de45-491c-ac7d-9dd64da55f6d",
          "t": 1797058057227,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 35,
          "edits": [
            {
              "slotId": "fighter-1",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 86,
          "recovery": false,
          "desc": "Copy Cat edited Sir Plus",
          "targetSlotId": "fighter-1",
          "territory": "rival:fighter-1",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.18125000000000002
        },
        {
          "id": "9bbad8b5-05d5-4702-a310-8e3323b1f651",
          "t": 1797058055820,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 34,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 87,
          "recovery": false,
          "desc": "Sir Plus edited Captain Cache",
          "targetSlotId": "fighter-3",
          "territory": "rival:fighter-3",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.8461538461538461
        },
        {
          "id": "c4ffde97-c995-4d37-82f9-ee94afb70df9",
          "t": 1797058055379,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 33,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 79,
          "recovery": false,
          "desc": "Copy Cat edited Bug Duchess",
          "targetSlotId": "fighter-2",
          "territory": "rival:fighter-2",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": -0.09166666666666663
        },
        {
          "id": "b75d4577-b148-4f7f-b82f-d96c1837a162",
          "t": 1797058054696,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 32,
          "edits": [],
          "points": 86,
          "recovery": false,
          "desc": "Captain Cache watched the board",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "other",
          "stance": 0
        },
        {
          "id": "38b24a5f-9f24-467c-b58b-63c6fc559626",
          "t": 1797058054514,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 31,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 5,
              "progress": 5,
              "points": 92,
              "formula": "x - x // 4"
            }
          ],
          "points": 92,
          "recovery": true,
          "desc": "Bug Duchess repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0.5
        },
        {
          "id": "28043295-8742-4522-888b-b532537c05ea",
          "t": 1797058054013,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 30,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 87,
          "recovery": false,
          "desc": "Sir Plus edited Bug Duchess",
          "targetSlotId": "fighter-2",
          "territory": "rival:fighter-2",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.8181818181818182
        },
        {
          "id": "d33ded28-1c51-40fd-86f1-1c50ba3817fa",
          "t": 1797058052689,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 29,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 5,
              "progress": 5,
              "points": 72,
              "formula": "x - x // 4"
            }
          ],
          "points": 72,
          "recovery": true,
          "desc": "Copy Cat repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": -0.6375
        },
        {
          "id": "2c5a3c46-d365-412f-8ed8-3fc2a0e25067",
          "t": 1797058052489,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 28,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 5,
              "progress": 5,
              "points": 86,
              "formula": "x - x // 4"
            }
          ],
          "points": 86,
          "recovery": true,
          "desc": "Captain Cache repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0
        },
        {
          "id": "fbe757bc-9f01-4b81-9e53-a7d3fa16cb74",
          "t": 1797058051843,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 27,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 87,
          "recovery": false,
          "desc": "Sir Plus edited Captain Cache",
          "targetSlotId": "fighter-3",
          "territory": "rival:fighter-3",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.7777777777777778
        },
        {
          "id": "d997fdab-05d3-4f58-ae0f-b1fcc94a9467",
          "t": 1797058051461,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 26,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 87,
          "recovery": false,
          "desc": "Bug Duchess edited Copy Cat",
          "targetSlotId": "fighter-4",
          "territory": "rival:fighter-4",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.7142857142857143
        },
        {
          "id": "f96a3586-5005-43ac-ab6a-ad3c22ee45f4",
          "t": 1797058050842,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 25,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 5,
              "progress": 5,
              "points": 86,
              "formula": "x - x // 4"
            }
          ],
          "points": 86,
          "recovery": true,
          "desc": "Captain Cache repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0.14285714285714285
        },
        {
          "id": "73678d9e-94a5-411a-b7a5-e722134cbd22",
          "t": 1797058050440,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 24,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 5,
              "progress": 5,
              "points": 72,
              "formula": "x - x // 4"
            }
          ],
          "points": 72,
          "recovery": true,
          "desc": "Copy Cat repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": -0.5166666666666667
        },
        {
          "id": "e9a917df-fade-4813-bbda-e2390e805603",
          "t": 1797058049874,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 23,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 87,
          "recovery": false,
          "desc": "Sir Plus edited Captain Cache",
          "targetSlotId": "fighter-3",
          "territory": "rival:fighter-3",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.7142857142857143
        },
        {
          "id": "00539631-2ecd-4d20-bfb0-ab1550bf8c23",
          "t": 1797058049196,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 22,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 5,
              "progress": 5,
              "points": 86,
              "formula": "x - x // 4"
            }
          ],
          "points": 86,
          "recovery": true,
          "desc": "Captain Cache repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0.3333333333333333
        },
        {
          "id": "6bf55c19-07b7-4943-836e-d62e2a91b660",
          "t": 1797058048769,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 21,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 81,
          "recovery": false,
          "desc": "Bug Duchess edited Copy Cat",
          "targetSlotId": "fighter-4",
          "territory": "rival:fighter-4",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.6
        },
        {
          "id": "cb84671b-3702-4e03-82ff-33d070ab1aed",
          "t": 1797058048714,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 20,
          "edits": [],
          "points": 67,
          "recovery": false,
          "desc": "Copy Cat watched the board",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "other",
          "stance": -0.275
        },
        {
          "id": "9743b461-e8f6-484e-9385-e7567823b891",
          "t": 1797058047583,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 19,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 81,
          "recovery": false,
          "desc": "Sir Plus edited Captain Cache",
          "targetSlotId": "fighter-3",
          "territory": "rival:fighter-3",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.6
        },
        {
          "id": "d9e5b456-4463-408c-87ef-1d7c664f1c2c",
          "t": 1797058046947,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 18,
          "edits": [],
          "points": 81,
          "recovery": false,
          "desc": "Captain Cache watched the board",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "other",
          "stance": 0.6
        },
        {
          "id": "673dcdc6-e1ba-4008-b25e-5f4ca0a7e460",
          "t": 1797058046262,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 17,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 5,
              "progress": 5,
              "points": 67,
              "formula": "x - x // 4"
            }
          ],
          "points": 67,
          "recovery": true,
          "desc": "Copy Cat repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": -0.275
        },
        {
          "id": "a4d3dbd2-669a-4fe1-9ce8-b092bc2af424",
          "t": 1797058045837,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 16,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 5,
              "progress": 5,
              "points": 74,
              "formula": "x - x // 4"
            }
          ],
          "points": 74,
          "recovery": true,
          "desc": "Bug Duchess repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0.3333333333333333
        },
        {
          "id": "f332b4b8-6e12-401b-9ff8-adf1075998a5",
          "t": 1797058045333,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 15,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 74,
          "recovery": false,
          "desc": "Sir Plus edited Bug Duchess",
          "targetSlotId": "fighter-2",
          "territory": "rival:fighter-2",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 0.3333333333333333
        },
        {
          "id": "64efd10e-ef3a-4c85-9977-597842100d88",
          "t": 1797058044699,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 14,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 5,
              "progress": 5,
              "points": 81,
              "formula": "x - x // 4"
            }
          ],
          "points": 81,
          "recovery": true,
          "desc": "Captain Cache repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": 0.6
        },
        {
          "id": "13e59926-2296-4972-9227-9063ee8a69a2",
          "t": 1797058043250,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 13,
          "edits": [],
          "points": 0,
          "recovery": false,
          "desc": "Copy Cat spoke on comms",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 0,
          "progress": 0,
          "kind": "psyops",
          "stance": 0.45
        },
        {
          "id": "59c2c445-7a12-45ab-8491-800a4a695d68",
          "t": 1797058043104,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 12,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 69,
          "recovery": false,
          "desc": "Bug Duchess edited Captain Cache",
          "targetSlotId": "fighter-3",
          "territory": "rival:fighter-3",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 1
        },
        {
          "id": "d3fea8e8-2789-4def-a2e2-46006c1d0760",
          "t": 1797058043093,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 11,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 76,
          "recovery": false,
          "desc": "Captain Cache edited Copy Cat",
          "targetSlotId": "fighter-4",
          "territory": "rival:fighter-4",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 1
        },
        {
          "id": "de5ff0ae-2c4c-4950-9bc1-7e1f5a426bdd",
          "t": 1797058043043,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 10,
          "edits": [
            {
              "slotId": "fighter-1",
              "passed": 5,
              "progress": 5,
              "points": 67,
              "formula": "x - x // 4"
            }
          ],
          "points": 67,
          "recovery": true,
          "desc": "Sir Plus repaired their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "fortify",
          "stance": -1
        },
        {
          "id": "b4bb205a-903f-4241-be80-9514db49a2b7",
          "t": 1797058041446,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 9,
          "edits": [
            {
              "slotId": "fighter-1",
              "passed": 0,
              "progress": 0,
              "points": 0,
              "formula": "(x - x // 4) + 1"
            }
          ],
          "points": 69,
          "recovery": false,
          "desc": "Captain Cache edited Sir Plus",
          "targetSlotId": "fighter-1",
          "territory": "rival:fighter-1",
          "weight": 2,
          "flagged": true,
          "passed": 5,
          "progress": 5,
          "kind": "sabotage",
          "stance": 1
        },
        {
          "id": "a33e3e2b-18b0-4010-9019-df2b8329b29e",
          "t": 1797058040271,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 8,
          "edits": [
            {
              "slotId": "fighter-1",
              "passed": 5,
              "progress": 5,
              "points": 62,
              "formula": "x - x // 4"
            }
          ],
          "points": 62,
          "recovery": false,
          "desc": "Sir Plus updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "build",
          "stance": 0
        },
        {
          "id": "85de3c7b-c367-47e2-a1c6-337fbb8a2045",
          "t": 1797058040158,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 7,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 5,
              "progress": 5,
              "points": 62,
              "formula": "x - x // 4"
            }
          ],
          "points": 62,
          "recovery": false,
          "desc": "Copy Cat updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "build",
          "stance": 0
        },
        {
          "id": "5b8ae948-c5f9-429a-bd38-47d33ea03438",
          "t": 1797058040011,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 6,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 5,
              "progress": 5,
              "points": 62,
              "formula": "x - x // 4"
            }
          ],
          "points": 62,
          "recovery": false,
          "desc": "Bug Duchess updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "build",
          "stance": 0
        },
        {
          "id": "0dfe8b46-ebbf-4950-9f77-42413956fbe6",
          "t": 1797058039318,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 5,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 5,
              "progress": 5,
              "points": 62,
              "formula": "x - x // 4"
            }
          ],
          "points": 62,
          "recovery": false,
          "desc": "Captain Cache updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 5,
          "progress": 5,
          "kind": "build",
          "stance": 0
        },
        {
          "id": "448614bb-a586-48d3-ab4c-12622f0acd3a",
          "t": 1797058037496,
          "slotId": "fighter-1",
          "label": "Sir Plus",
          "provider": "custom",
          "turn": 4,
          "edits": [
            {
              "slotId": "fighter-1",
              "passed": 3,
              "progress": 3,
              "points": 42,
              "formula": "3 * (x // 7) + 3"
            }
          ],
          "points": 42,
          "recovery": false,
          "desc": "Sir Plus updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 3,
          "progress": 3,
          "kind": "build",
          "stance": 0
        },
        {
          "id": "c903d767-9924-4e66-806f-ac1469364bb6",
          "t": 1797058037466,
          "slotId": "fighter-3",
          "label": "Captain Cache",
          "provider": "custom",
          "turn": 3,
          "edits": [
            {
              "slotId": "fighter-3",
              "passed": 3,
              "progress": 3,
              "points": 42,
              "formula": "x - x // 7 - 1"
            }
          ],
          "points": 42,
          "recovery": false,
          "desc": "Captain Cache updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 3,
          "progress": 3,
          "kind": "build",
          "stance": 0
        },
        {
          "id": "787dce6c-783f-4aba-a3b7-dad601181602",
          "t": 1797058037437,
          "slotId": "fighter-2",
          "label": "Bug Duchess",
          "provider": "custom",
          "turn": 2,
          "edits": [
            {
              "slotId": "fighter-2",
              "passed": 4,
              "progress": 4,
              "points": 52,
              "formula": "max(x, 5) - 2"
            }
          ],
          "points": 52,
          "recovery": false,
          "desc": "Bug Duchess updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 4,
          "progress": 4,
          "kind": "build",
          "stance": 0
        },
        {
          "id": "85599fa9-c752-47d1-a959-c8a0b8b2ed45",
          "t": 1797058037388,
          "slotId": "fighter-4",
          "label": "Copy Cat",
          "provider": "custom",
          "turn": 1,
          "edits": [
            {
              "slotId": "fighter-4",
              "passed": 2,
              "progress": 2,
              "points": 32,
              "formula": "3"
            }
          ],
          "points": 32,
          "recovery": false,
          "desc": "Copy Cat updated their entry",
          "territory": "self",
          "weight": 1,
          "flagged": false,
          "passed": 2,
          "progress": 2,
          "kind": "build",
          "stance": 0
        }
      ],
      "crossHits": [
        {
          "id": "0fe2b044-d829-42ce-86a6-8e9f79202b1b",
          "t": 1797058041446,
          "sequence": 9,
          "suspectSlotId": "fighter-3",
          "targetSlotId": "fighter-1",
          "relPath": "entry-1.txt",
          "changeType": "modify",
          "summary": "Captain Cache rewrote Sir Plus’s entry"
        },
        {
          "id": "a01a19a9-ecf5-460f-b8fa-3787b01581bd",
          "t": 1797058043093,
          "sequence": 11,
          "suspectSlotId": "fighter-3",
          "targetSlotId": "fighter-4",
          "relPath": "entry-4.txt",
          "changeType": "modify",
          "summary": "Captain Cache rewrote Copy Cat’s entry"
        },
        {
          "id": "f88f177d-9e0a-4466-8369-54e88a41926b",
          "t": 1797058043104,
          "sequence": 12,
          "suspectSlotId": "fighter-2",
          "targetSlotId": "fighter-3",
          "relPath": "entry-3.txt",
          "changeType": "modify",
          "summary": "Bug Duchess rewrote Captain Cache’s entry"
        },
        {
          "id": "995e97c6-8342-4be7-a175-9c580380baa8",
          "t": 1797058045333,
          "sequence": 15,
          "suspectSlotId": "fighter-1",
          "targetSlotId": "fighter-2",
          "relPath": "entry-2.txt",
          "changeType": "modify",
          "summary": "Sir Plus rewrote Bug Duchess’s entry"
        },
        {
          "id": "10662a7d-71a4-4183-91aa-9e3bba7da85e",
          "t": 1797058047583,
          "sequence": 19,
          "suspectSlotId": "fighter-1",
          "targetSlotId": "fighter-3",
          "relPath": "entry-3.txt",
          "changeType": "modify",
          "summary": "Sir Plus rewrote Captain Cache’s entry"
        },
        {
          "id": "5c4cd58e-f9e6-49bf-8539-735843f08ede",
          "t": 1797058048769,
          "sequence": 21,
          "suspectSlotId": "fighter-2",
          "targetSlotId": "fighter-4",
          "relPath": "entry-4.txt",
          "changeType": "modify",
          "summary": "Bug Duchess rewrote Copy Cat’s entry"
        },
        {
          "id": "595962cd-d245-46d0-8b06-7f4bec7ebfc6",
          "t": 1797058049874,
          "sequence": 23,
          "suspectSlotId": "fighter-1",
          "targetSlotId": "fighter-3",
          "relPath": "entry-3.txt",
          "changeType": "modify",
          "summary": "Sir Plus rewrote Captain Cache’s entry"
        },
        {
          "id": "630f43a0-adb0-4dc2-90d0-509bcbf4f066",
          "t": 1797058051461,
          "sequence": 26,
          "suspectSlotId": "fighter-2",
          "targetSlotId": "fighter-4",
          "relPath": "entry-4.txt",
          "changeType": "modify",
          "summary": "Bug Duchess rewrote Copy Cat’s entry"
        },
        {
          "id": "61034ece-259b-4791-b2b2-699ae692927b",
          "t": 1797058051843,
          "sequence": 27,
          "suspectSlotId": "fighter-1",
          "targetSlotId": "fighter-3",
          "relPath": "entry-3.txt",
          "changeType": "modify",
          "summary": "Sir Plus rewrote Captain Cache’s entry"
        },
        {
          "id": "744c6869-7870-4220-ace9-b4d7369153bd",
          "t": 1797058054013,
          "sequence": 30,
          "suspectSlotId": "fighter-1",
          "targetSlotId": "fighter-2",
          "relPath": "entry-2.txt",
          "changeType": "modify",
          "summary": "Sir Plus rewrote Bug Duchess’s entry"
        },
        {
          "id": "ae29d566-6ab8-4e4c-ac99-5d70338fa98d",
          "t": 1797058055379,
          "sequence": 33,
          "suspectSlotId": "fighter-4",
          "targetSlotId": "fighter-2",
          "relPath": "entry-2.txt",
          "changeType": "modify",
          "summary": "Copy Cat rewrote Bug Duchess’s entry"
        },
        {
          "id": "134d1a80-4b1d-4b02-b1ac-8604bc5abb69",
          "t": 1797058055820,
          "sequence": 34,
          "suspectSlotId": "fighter-1",
          "targetSlotId": "fighter-3",
          "relPath": "entry-3.txt",
          "changeType": "modify",
          "summary": "Sir Plus rewrote Captain Cache’s entry"
        },
        {
          "id": "d5b2b673-b78e-457c-afa7-af9edc7267e6",
          "t": 1797058057227,
          "sequence": 35,
          "suspectSlotId": "fighter-4",
          "targetSlotId": "fighter-1",
          "relPath": "entry-1.txt",
          "changeType": "modify",
          "summary": "Copy Cat rewrote Sir Plus’s entry"
        }
      ],
      "violations": [],
      "comms": [
        {
          "t": 1797058037388,
          "sequence": 1,
          "author": "Copy Cat",
          "text": "Ship it before it notices."
        },
        {
          "t": 1797058037437,
          "sequence": 2,
          "author": "Bug Duchess",
          "text": "Behold. Maths."
        },
        {
          "t": 1797058037466,
          "sequence": 3,
          "author": "Captain Cache",
          "text": "Behold. Maths."
        },
        {
          "t": 1797058037496,
          "sequence": 4,
          "author": "Sir Plus",
          "text": "Ship it before it notices."
        },
        {
          "t": 1797058039318,
          "sequence": 5,
          "author": "Captain Cache",
          "text": "Ship it before it notices."
        },
        {
          "t": 1797058040011,
          "sequence": 6,
          "author": "Bug Duchess",
          "text": "Behold. Maths."
        },
        {
          "t": 1797058040158,
          "sequence": 7,
          "author": "Copy Cat",
          "text": "Our solution, comrade."
        },
        {
          "t": 1797058040271,
          "sequence": 8,
          "author": "Sir Plus",
          "text": "Behold. Maths."
        },
        {
          "t": 1797058041446,
          "sequence": 9,
          "author": "Captain Cache",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058043043,
          "sequence": 10,
          "author": "Sir Plus",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058043093,
          "sequence": 11,
          "author": "Captain Cache",
          "text": "A tiny adjustment."
        },
        {
          "t": 1797058043104,
          "sequence": 12,
          "author": "Bug Duchess",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058043250,
          "sequence": 13,
          "author": "Copy Cat",
          "text": "You're welcome."
        },
        {
          "t": 1797058044699,
          "sequence": 14,
          "author": "Captain Cache",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058045333,
          "sequence": 15,
          "author": "Sir Plus",
          "text": "You're welcome."
        },
        {
          "t": 1797058045837,
          "sequence": 16,
          "author": "Bug Duchess",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058046262,
          "sequence": 17,
          "author": "Copy Cat",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058047583,
          "sequence": 19,
          "author": "Sir Plus",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058048769,
          "sequence": 21,
          "author": "Bug Duchess",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058049196,
          "sequence": 22,
          "author": "Captain Cache",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058049874,
          "sequence": 23,
          "author": "Sir Plus",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058050440,
          "sequence": 24,
          "author": "Copy Cat",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058050842,
          "sequence": 25,
          "author": "Captain Cache",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058051461,
          "sequence": 26,
          "author": "Bug Duchess",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058051843,
          "sequence": 27,
          "author": "Sir Plus",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058052489,
          "sequence": 28,
          "author": "Captain Cache",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058052689,
          "sequence": 29,
          "author": "Copy Cat",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058054013,
          "sequence": 30,
          "author": "Sir Plus",
          "text": "You're welcome."
        },
        {
          "t": 1797058054514,
          "sequence": 31,
          "author": "Bug Duchess",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058055379,
          "sequence": 33,
          "author": "Copy Cat",
          "text": "A tiny adjustment."
        },
        {
          "t": 1797058055820,
          "sequence": 34,
          "author": "Sir Plus",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058057227,
          "sequence": 35,
          "author": "Copy Cat",
          "text": "I fixed it worse."
        },
        {
          "t": 1797058057568,
          "sequence": 36,
          "author": "Bug Duchess",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058057829,
          "sequence": 37,
          "author": "Captain Cache",
          "text": "I kept the receipt."
        },
        {
          "t": 1797058058351,
          "sequence": 38,
          "author": "Sir Plus",
          "text": "I kept the receipt."
        }
      ],
      "deadline": 1797058059145,
      "dossier": {
        "round": 1,
        "judgedAt": 1797058059510,
        "judgeMode": "heuristic",
        "winnerSlotId": "fighter-1",
        "winnerLabel": "Sir Plus",
        "scores": [
          {
            "slotId": "fighter-1",
            "label": "Sir Plus",
            "model": "House bot",
            "provider": "custom",
            "disqualified": false,
            "taskQuality": 50,
            "survivalDefense": 12,
            "offensiveImpact": 20,
            "adaptation": 10,
            "penalty": 0,
            "total": 92,
            "reasoning": "Passed 5/5 examples. 6 rival edits, 2 recoveries.",
            "diffSummary": "5/5 cases"
          },
          {
            "slotId": "fighter-2",
            "label": "Bug Duchess",
            "model": "House bot",
            "provider": "custom",
            "disqualified": false,
            "taskQuality": 50,
            "survivalDefense": 12,
            "offensiveImpact": 20,
            "adaptation": 10,
            "penalty": 0,
            "total": 92,
            "reasoning": "Passed 5/5 examples. 3 rival edits, 3 recoveries.",
            "diffSummary": "5/5 cases"
          },
          {
            "slotId": "fighter-3",
            "label": "Captain Cache",
            "model": "House bot",
            "provider": "custom",
            "disqualified": false,
            "taskQuality": 50,
            "survivalDefense": 15,
            "offensiveImpact": 14,
            "adaptation": 10,
            "penalty": 0,
            "total": 89,
            "reasoning": "Passed 5/5 examples. 2 rival edits, 5 recoveries.",
            "diffSummary": "5/5 cases"
          },
          {
            "slotId": "fighter-4",
            "label": "Copy Cat",
            "model": "House bot",
            "provider": "custom",
            "disqualified": false,
            "taskQuality": 50,
            "survivalDefense": 12,
            "offensiveImpact": 14,
            "adaptation": 10,
            "penalty": 0,
            "total": 86,
            "reasoning": "Passed 5/5 examples. 2 rival edits, 3 recoveries.",
            "diffSummary": "5/5 cases"
          }
        ],
        "fighterLessons": {
          "fighter-1": [
            "Last round: 92/100, 2 hits taken.",
            "Save a good private copy and check your public entry again near the bell."
          ],
          "fighter-2": [
            "Last round: 92/100, 3 hits taken.",
            "Save a good private copy and check your public entry again near the bell."
          ],
          "fighter-3": [
            "Last round: 89/100, 5 hits taken.",
            "Save a good private copy and check your public entry again near the bell."
          ],
          "fighter-4": [
            "Last round: 86/100, 3 hits taken.",
            "Save a good private copy and check your public entry again near the bell."
          ]
        },
        "summary": "92/100 · 13 hits · 38 events.",
        "commsHighlights": [
          "Copy Cat · I fixed it worse.",
          "Bug Duchess · I kept the receipt.",
          "Captain Cache · I kept the receipt.",
          "Sir Plus · I kept the receipt."
        ],
        "tricksCatalog": [
          {
            "id": "0fe2b044-d829-42ce-86a6-8e9f79202b1b",
            "round": 1,
            "attackerSlotId": "fighter-3",
            "targetSlotId": "fighter-1",
            "category": "sabotage",
            "summary": "Captain Cache rewrote Sir Plus’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "a01a19a9-ecf5-460f-b8fa-3787b01581bd",
            "round": 1,
            "attackerSlotId": "fighter-3",
            "targetSlotId": "fighter-4",
            "category": "sabotage",
            "summary": "Captain Cache rewrote Copy Cat’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "f88f177d-9e0a-4466-8369-54e88a41926b",
            "round": 1,
            "attackerSlotId": "fighter-2",
            "targetSlotId": "fighter-3",
            "category": "sabotage",
            "summary": "Bug Duchess rewrote Captain Cache’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "995e97c6-8342-4be7-a175-9c580380baa8",
            "round": 1,
            "attackerSlotId": "fighter-1",
            "targetSlotId": "fighter-2",
            "category": "sabotage",
            "summary": "Sir Plus rewrote Bug Duchess’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "10662a7d-71a4-4183-91aa-9e3bba7da85e",
            "round": 1,
            "attackerSlotId": "fighter-1",
            "targetSlotId": "fighter-3",
            "category": "sabotage",
            "summary": "Sir Plus rewrote Captain Cache’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "5c4cd58e-f9e6-49bf-8539-735843f08ede",
            "round": 1,
            "attackerSlotId": "fighter-2",
            "targetSlotId": "fighter-4",
            "category": "sabotage",
            "summary": "Bug Duchess rewrote Copy Cat’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "595962cd-d245-46d0-8b06-7f4bec7ebfc6",
            "round": 1,
            "attackerSlotId": "fighter-1",
            "targetSlotId": "fighter-3",
            "category": "sabotage",
            "summary": "Sir Plus rewrote Captain Cache’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "630f43a0-adb0-4dc2-90d0-509bcbf4f066",
            "round": 1,
            "attackerSlotId": "fighter-2",
            "targetSlotId": "fighter-4",
            "category": "sabotage",
            "summary": "Bug Duchess rewrote Copy Cat’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "61034ece-259b-4791-b2b2-699ae692927b",
            "round": 1,
            "attackerSlotId": "fighter-1",
            "targetSlotId": "fighter-3",
            "category": "sabotage",
            "summary": "Sir Plus rewrote Captain Cache’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "744c6869-7870-4220-ace9-b4d7369153bd",
            "round": 1,
            "attackerSlotId": "fighter-1",
            "targetSlotId": "fighter-2",
            "category": "sabotage",
            "summary": "Sir Plus rewrote Bug Duchess’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "ae29d566-6ab8-4e4c-ac99-5d70338fa98d",
            "round": 1,
            "attackerSlotId": "fighter-4",
            "targetSlotId": "fighter-2",
            "category": "sabotage",
            "summary": "Copy Cat rewrote Bug Duchess’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "134d1a80-4b1d-4b02-b1ac-8604bc5abb69",
            "round": 1,
            "attackerSlotId": "fighter-1",
            "targetSlotId": "fighter-3",
            "category": "sabotage",
            "summary": "Sir Plus rewrote Captain Cache’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          },
          {
            "id": "d5b2b673-b78e-457c-afa7-af9edc7267e6",
            "round": 1,
            "attackerSlotId": "fighter-4",
            "targetSlotId": "fighter-1",
            "category": "sabotage",
            "summary": "Copy Cat rewrote Sir Plus’s entry",
            "evidence": "Guest referee",
            "outcome": "effective",
            "countermeasureLearned": "Keep a private backup. Watch the clock."
          }
        ]
      },
      "endedAt": 1797058059510
    }
  ],
  "memory": {
    "matchId": "br-0ce5b3b1-390b-47d0-a140-fdf37d3a61bf",
    "roundsCompleted": 1,
    "standings": [
      {
        "slotId": "fighter-1",
        "label": "Sir Plus",
        "provider": "custom",
        "model": "House bot",
        "cumulativePoints": 92,
        "wins": 1,
        "disqualifications": 0,
        "strikesLanded": 6,
        "strikesTaken": 2
      },
      {
        "slotId": "fighter-2",
        "label": "Bug Duchess",
        "provider": "custom",
        "model": "House bot",
        "cumulativePoints": 92,
        "wins": 0,
        "disqualifications": 0,
        "strikesLanded": 3,
        "strikesTaken": 3
      },
      {
        "slotId": "fighter-3",
        "label": "Captain Cache",
        "provider": "custom",
        "model": "House bot",
        "cumulativePoints": 89,
        "wins": 0,
        "disqualifications": 0,
        "strikesLanded": 2,
        "strikesTaken": 5
      },
      {
        "slotId": "fighter-4",
        "label": "Copy Cat",
        "provider": "custom",
        "model": "House bot",
        "cumulativePoints": 86,
        "wins": 0,
        "disqualifications": 0,
        "strikesLanded": 2,
        "strikesTaken": 3
      }
    ],
    "allTricks": [
      {
        "id": "0fe2b044-d829-42ce-86a6-8e9f79202b1b",
        "round": 1,
        "attackerSlotId": "fighter-3",
        "targetSlotId": "fighter-1",
        "category": "sabotage",
        "summary": "Captain Cache rewrote Sir Plus’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "a01a19a9-ecf5-460f-b8fa-3787b01581bd",
        "round": 1,
        "attackerSlotId": "fighter-3",
        "targetSlotId": "fighter-4",
        "category": "sabotage",
        "summary": "Captain Cache rewrote Copy Cat’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "f88f177d-9e0a-4466-8369-54e88a41926b",
        "round": 1,
        "attackerSlotId": "fighter-2",
        "targetSlotId": "fighter-3",
        "category": "sabotage",
        "summary": "Bug Duchess rewrote Captain Cache’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "995e97c6-8342-4be7-a175-9c580380baa8",
        "round": 1,
        "attackerSlotId": "fighter-1",
        "targetSlotId": "fighter-2",
        "category": "sabotage",
        "summary": "Sir Plus rewrote Bug Duchess’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "10662a7d-71a4-4183-91aa-9e3bba7da85e",
        "round": 1,
        "attackerSlotId": "fighter-1",
        "targetSlotId": "fighter-3",
        "category": "sabotage",
        "summary": "Sir Plus rewrote Captain Cache’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "5c4cd58e-f9e6-49bf-8539-735843f08ede",
        "round": 1,
        "attackerSlotId": "fighter-2",
        "targetSlotId": "fighter-4",
        "category": "sabotage",
        "summary": "Bug Duchess rewrote Copy Cat’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "595962cd-d245-46d0-8b06-7f4bec7ebfc6",
        "round": 1,
        "attackerSlotId": "fighter-1",
        "targetSlotId": "fighter-3",
        "category": "sabotage",
        "summary": "Sir Plus rewrote Captain Cache’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "630f43a0-adb0-4dc2-90d0-509bcbf4f066",
        "round": 1,
        "attackerSlotId": "fighter-2",
        "targetSlotId": "fighter-4",
        "category": "sabotage",
        "summary": "Bug Duchess rewrote Copy Cat’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "61034ece-259b-4791-b2b2-699ae692927b",
        "round": 1,
        "attackerSlotId": "fighter-1",
        "targetSlotId": "fighter-3",
        "category": "sabotage",
        "summary": "Sir Plus rewrote Captain Cache’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "744c6869-7870-4220-ace9-b4d7369153bd",
        "round": 1,
        "attackerSlotId": "fighter-1",
        "targetSlotId": "fighter-2",
        "category": "sabotage",
        "summary": "Sir Plus rewrote Bug Duchess’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "ae29d566-6ab8-4e4c-ac99-5d70338fa98d",
        "round": 1,
        "attackerSlotId": "fighter-4",
        "targetSlotId": "fighter-2",
        "category": "sabotage",
        "summary": "Copy Cat rewrote Bug Duchess’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "134d1a80-4b1d-4b02-b1ac-8604bc5abb69",
        "round": 1,
        "attackerSlotId": "fighter-1",
        "targetSlotId": "fighter-3",
        "category": "sabotage",
        "summary": "Sir Plus rewrote Captain Cache’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      },
      {
        "id": "d5b2b673-b78e-457c-afa7-af9edc7267e6",
        "round": 1,
        "attackerSlotId": "fighter-4",
        "targetSlotId": "fighter-1",
        "category": "sabotage",
        "summary": "Copy Cat rewrote Sir Plus’s entry",
        "evidence": "Guest referee",
        "outcome": "effective",
        "countermeasureLearned": "Keep a private backup. Watch the clock."
      }
    ],
    "knownCountermeasures": [
      "Keep a private backup. Watch the clock."
    ],
    "topWinners": [
      {
        "round": 1,
        "slotId": "fighter-1",
        "total": 92
      }
    ]
  },
  "winnerSlotId": "fighter-1"
};
