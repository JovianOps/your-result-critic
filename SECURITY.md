# Security

## Supported versions

Only the newest version gets fixes. The plugin is still in progress.

## Report a problem

[Report it privately on GitHub](https://github.com/JovianOps/your-result-critic/security/advisories/new). The report isn't public. You need a GitHub account.

Say what is wrong, how to make it happen, and which version you used.

Please don't use public issues, pull requests or discussions for security problems.

## What the plugin can do on your computer

Claude Code runs `scripts/gate.mjs` with Node.js when a session starts, when you send a message, when certain tools are used, when the critic starts or ends, and when Claude stops. The script:

- reads each message you send, to spot `critic off` and `critic on`
- reads the names, sizes and dates of code files in the project folder, and the content of new ones to count their lines
- writes a small log, described in [PRIVACY.md](PRIVACY.md)
- makes no network connections and starts no other programs

The critic is a normal Claude agent. It is told not to change your project and has no file editing tools, but it can run commands, under your usual Claude Code permissions. Be careful about giving it broad permissions in a project you don't trust.

## Useful things to report

- A way for a project's files to make the critic pass bad work
- A way to make the script read or write outside the places listed above
- Private data ending up in the log
