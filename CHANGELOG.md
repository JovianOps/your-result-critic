# Changelog

## 0.3.0 (2026-12-31)

Found by using the plugin on a real game.

**Added**
- A score card you can share. Type `critic card` to get a picture with every round and the critic's red pencil notes.
- Automatic tests on Windows, macOS and Linux.

**Fixed**
- A whole page rewritten by a command could count as a tiny change and skip the critic. The script now compares files with how they looked before.
- Cloning, pulling, rebasing or switching branches could call the critic for code Claude didn't write.
- Committing or merging work that had passed could cancel the pass.
- Files were missed if the command that wrote them ended in an error, if Claude had moved to another folder, or if a connector wrote them, such as scripts made through Unity. Pictures and 3D models still don't count.
- Work by background agents and commands was missed, for example when you sent a message while they were busy, or when their git worktree was removed after merging.
- The loop had no end if Claude did something small before every attempt to finish.
- Deleting part of passed work kept the pass.
- Writing a whole file again with one word changed counted as a big change.
- Scores are now read when agents hand in their report with a tool, which Claude Code can do in auto mode.
- A file dated in the future, for example from a zip, could keep the critic running after a pass.
- Turning the critic off and on again mixed up old and new changes.
- Helper scripts in the temp folder counted as the work.
- "BLOCKERS: none" from the critic was unreadable, which cost an extra round.
- New Claude models were called too weak because of their name.

**Changed**
- More kinds of code files count, such as `.sh`, `.sql` and `.ps1`. The full list is in [how it works](docs/how-it-works.md).
- Starting Claude in your home folder now shows a warning, because the plugin can't see what commands do there.
- The script now asks your installed git which changes came from git, and stores line fingerprints of code files. See [SECURITY.md](SECURITY.md) and [PRIVACY.md](PRIVACY.md).
- Claude no longer assumes you are new to AI. It goes by what you say and do.
- If the critic doesn't say it fully tested the work, the pass message tells you.
- Claude saves the approved plan in the project, shows a rough version early on long work, and saves before a pause.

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
