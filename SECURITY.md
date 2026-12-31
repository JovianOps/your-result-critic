# Security

## Supported versions

Only the newest version gets fixes. The plugin is still in progress.

## Report a problem

[Report it privately on GitHub](https://github.com/JovianOps/your-result-critic/security/advisories/new). The report isn't public. You need a GitHub account.

Say what is wrong, how to make it happen, and which version you used.

Please don't use public issues, pull requests or discussions for security problems.

## What the plugin can do on your computer

Claude Code runs `scripts/gate.mjs` with Node.js when a session starts, when you send a message, after Claude edits a file, runs a command or uses a connector, when the critic starts, reports or ends, and when Claude stops. The script:

- reads each message you send, to spot `critic off`, `critic on` and `critic card`
- reads the code files in the project folder and in other folders where Claude ran a command, to see what changed. It never searches your whole home folder or anything above it.
- sees what Claude writes with its edit tools, to count the lines. Commands also reach the script, but it doesn't look at what they say.
- writes a small log and short fingerprints of the code files, described in [PRIVACY.md](PRIVACY.md)
- starts one other program, and only if a command changed files in a git project: your installed `git`, to tell which changes came from a clone, pull or branch switch. It only asks git to list and show things, never to change or download anything, and it ignores a `git` program inside the project.
- writes a score card page in the plugin's own data folder when you ask for one
- makes no network connections

The critic is a normal Claude agent. It is told not to change your project and has no file editing tools, but it can run commands, under your usual Claude Code permissions. Be careful about giving it broad permissions in a project you don't trust.

## Useful things to report

- A way for a project's files to make the critic pass bad work
- A way to make the script read or write outside the places listed above
- Private data ending up in the log
