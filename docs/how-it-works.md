# How it works

## The parts

| File | Job |
| --- | --- |
| `hooks/rules.md` | Short rules given to Claude at the start of every session |
| `skills/build/SKILL.md` | The full process: questions, directions, approvals, building |
| `skills/web-quality/SKILL.md`, `skills/game-quality/SKILL.md` | What good looks like, and what to avoid |
| `agents/critic.md` | How the critic tests and scores |
| `scripts/gate.mjs` | Tracks changes and scores, and decides if Claude may finish |

The first four are instructions, and an AI can fail to follow instructions. The script is ordinary code, so its rules always apply.

## When the critic is needed

Work skips the critic if it changes at most 2 code files, 20 lines and 2,000 characters. Anything bigger needs a pass. Once the critic has scored a piece of work, even a small fix to it needs a new check.

Only code and design files count. Text files such as Markdown don't.

## When work passes

The script adds up the critic's five scores itself. It needs:

- at least 85 in total (you can change this)
- at least 15 out of 20 in every area
- no blockers
- no code changes since that critic started looking

## When the loop ends

- the work passes
- the rounds run out
- you tell Claude to stop, or type `critic off`
- the critic gives 3 reports in a row without readable scores
- Claude tries to finish 6 times in a row without doing anything

Apart from a pass or `critic off`, you get a message that the work has not passed.

Esc only pauses. If you go on with the same work later, it still needs its pass, and the round count carries on. Other questions are answered normally in between.
