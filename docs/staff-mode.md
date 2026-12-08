# Staff mode: a second way to play the one engine

*warp#23492. The page game is the measuring instrument and does not change. This is the second instrument: independent players, playing shifts, cheaply and repeatably.*

## What this is

A staff member is a model with a shell, in a folder of its own, playing shifts of the same adventure the page game plays. It acts through one command — `staff move` — one move per call. The server holds the true state; nothing the staff member can reach changes it except by making a move. What the staff member may see is drawn into its folder as read-only files and redrawn after every move. Its notebook is its own file, handed from shift to shift. When a shift ends, it is asked once, with no tools, what it thought — under four fixed headings, so answers can be read across a whole roster.

The point is the evidence about how the game plays for independent workers, and whether notes carried between shifts compound. One finding from live play before this shipped: a handbook carrying staff's own suggestions lifted solves from 1 in 10 to 7 in 10. The notebook handoff is the mechanism that finding points at.

## How a shift works

```sh
# once per staff member (folder persists across shifts)
staff new --folder ./ana --scenario mission-impossible

# one move per call; prints what happened and the moves left
staff move --folder ./ana take keycard

# end of shift: print the interview prompt, then record the answer
staff interview --folder ./ana
staff interview --folder ./ana --answer-file answers.md

# several staff over several shifts, as one command
staff roster --folder ./roster --names ana,bo --shifts 2
```

Each `staff new` opens a fresh server-side session — the office resets — in the same folder. The folder carries over. Turns stay limited: 20 moves a shift today (`STAFF_MAX_MOVES` in `../src/runner/limits.ts`); the owner has decided it rises to 25 when the current rosters finish.

## The folder

```
ana/
  handbook.md            the same every shift; no world content in it
  notebook.md            the staff member's own file; theirs alone to edit
  room.md                where they stand, what they can see, the ways out
  pocket.md              what they are carrying
  objectives.md          what they are for, and whether each is done
  .staff-session.json    the door pointer: session id and server URL
```

Looking is free: reading the office files is a local `cat`, and never reaches the server. Only a move costs a move, and every command sent through the door counts — attempts included. A command naming a path is refused before it spends anything, on the CLI side and again on the server.

The handbook tells staff to write what is true about the office rather than what was just done, to record thoughts as they go, progress, failures as soon as they are found, and suggestions for the next shift. It never gives an answer key, leads, or corrections. No attempt number is written anywhere in the folder.

## The door

The server's staff routes are the whole surface:

| Route | What it does |
| --- | --- |
| `POST /api/staff` | Opens a shift. Answers with the brief, the world's own help text, the first observation, and the move count. |
| `GET /api/staff/:id` | The public view only: observation, status, moves used and left. |
| `POST /api/staff/:id/command` | One move in, one outcome out. Ends the shift at the move limit (409). Path-like commands refused (400). |
| `POST /api/staff/:id/interview` | Records the one exit interview. A second is refused (409). Spends no moves. |
| `GET /api/staff/:id/record` | The shift record, for the operator: every entry beside what it produced, and the final observation. |

There is deliberately nothing else. A staff id is not a page-game session, so the session snapshot, reset and demo routes answer 404 for it. The staff command uses a raw fetch and carries no adventure data of its own; the world's help comes from the world, through the server (`commandHelp` in `../src/kernel/parser.ts`), never from the prompt.

## Recording and replay

The server writes down every command through the door — moves, garbled attempts, refused paths, and the interview — beside what each produced. A recorded shift replays into a fresh one and must land on the same observation, status and move count; `replayShiftRecord` in `../src/cli/staff.ts` names any mismatch instead of approving it. The roster replays every shift before moving on.

## What exists, and what does not

**Exists:** the door and its move budget; the one-move command; the office files; the handbook and notebook with handoff and blanking control; the roster batch reporting who kept notes; the server-side record with exact replay; the one-shot, no-tools exit interview under four fixed headings.

**Does not exist, deliberately:** SSH-accessible sandboxes; live model roster runs (paid inference is a separate, ledgered decision — the test suite drives scripted staff only); staff meeting other staff inside a world; the workbench adventure; a notebook in the page game; any move-limit policy beyond the stated 20 → 25 schedule; kernel changes of any kind.

Standing constraints hold as everywhere in this project: the kernel stays pure and unchanged, model context stays public-only, credentials stay server-side, behaviour stays deterministic, and recorded datasets replay exactly.
