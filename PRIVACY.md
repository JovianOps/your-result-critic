# Privacy

The plugin has no account, no analytics and no server.

## What it stores

One log per session, on your computer, in Claude Code's plugin data folder (usually `~/.claude/plugins/data/`, in a folder starting with `your-result-critic`). It contains:

- when you sent a message, but not what it said
- the paths of changed code files, and how many lines and characters changed
- when a command ran, but not which one
- the critic's scores, blocker count and its one-line note on what it tested

File paths can include your user name, so look before you share a log.

Logs older than about a week are deleted when a new session starts. You can delete them yourself at any time.

## What leaves your computer

The plugin's script sends nothing. Claude and the critic work through Claude Code, so your messages and the files they read go to your model provider, as they do without the plugin. That provider's privacy terms apply.
