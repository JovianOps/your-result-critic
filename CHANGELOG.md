# Changelog

## 0.2.0 (2026-12-29)

First public version.

**Fixed**
- The round limit could be passed, because it was only checked when Claude tried to finish. It is now also checked before each critic run.
- Telling Claude to stop didn't end the loop if the critic was running in the background.
- A message sent mid-build could cancel the critic. So could Esc or an error.
- Files written by a command could cancel a pass they shouldn't, or be missed.

**Added**
- A message with the score after every round.
- When a round scores clearly lower than the best one, Claude is told to bring back what worked.

## 0.1.0 (2026-12-29)

First version. Never published.
