# Privacy

The plugin has no account, no analytics and no server.

## What it stores

One log per session and a few small files next to it, on your computer, in Claude Code's plugin data folder (usually `~/.claude/plugins/data/`, in a folder starting with `your-result-critic`). They contain:

- when you sent a message, but not what it said
- the paths of changed code files, and how many lines and characters changed
- when a command or connector was used and in which folder, but not what it did
- the paths, sizes and dates of the code files in those folders, with a fingerprint (SHA-1 hash) of each whole file and a shorter one of each line. The code itself is not stored, but someone could test a guess against a fingerprint.
- the critic's scores, blocker count its one-line note on what it tested, and its short note for the score card

File paths can include your user name, so look before you share a log.

If you type `critic card`, the plugin also saves a page there with the name of your project folder, the scores and the critic's short notes. The page works without internet and sends nothing. It is yours to share or not, so read it first.

Files older than about a week are deleted when a new session starts. You can delete them yourself at any time.

## What leaves your computer

The plugin's script sends nothing. Claude and the critic work through Claude Code, so your messages and the files they read go to your model provider, as they do without the plugin. That provider's privacy terms apply.
