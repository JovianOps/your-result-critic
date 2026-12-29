# your-result-critic

> ## 🚧 STILL IN PROGRESS
> This plugin is unfinished and may have bugs or change without notice. Its tests pass and the critic loop has run in a real build, but the newest version, including its round limit, has **not** been proven in a full real project yet. Start with a low round limit and watch it the first few times.

An always-on Claude Code plugin that works like an operating system for better AI results. It is made for people who are tired of websites, apps and games that work but look like everyone else's.

> ## ⚠️ WARNING: this can drain your limit
> The critic can send the same work back **up to 1000 times**. Every round uses your Claude plan or API credit.
>
> **Do not use it with small or weak AI models.** They often can't fix what the critic finds, so they loop, burn through your limit and don't get better. Use a strong model such as Claude Opus.
>
> To stop it at any time, press **Esc**, then type `critic off`.

## What it does

1. **Asks first.** For real projects, it asks plenty of questions before building anything.
2. **Shows options.** You get 3 different directions to choose from.
3. **Checks with you** at the plan, the design and the final result.
4. **Builds and tests** the work. Extra agents are used only for big tasks.
5. **Faces the critic.** A separate critic agent uses the work, scores it, and rejects anything broken or generic. Claude fixes it and tries again until it passes.

Questions are simply answered. Tiny fixes, such as a typo, get a quick look instead of the full process.

While it runs, you see each round's score, such as "round 2 of up to 10 scored 74/100". You can send messages mid-build without cancelling the critic, and telling Claude to stop ends the loop.

## How work passes

The critic gives 0 to 20 points in five areas: works, matches your request, original, craft and complete. To pass, the work needs at least 85 out of 100, at least 15 in every area, and no serious problems. The plugin adds up the score itself, and changing the code afterwards cancels the pass.

A pass is still an AI's opinion, so the last word is yours.

## Install

You need Claude Code and [Node.js](https://nodejs.org). In Claude Code, type:

```
/plugin install your-result-critic --marketplace JovianOps/your-result-critic
```

Then start a new session. You should see "your-result-critic is on".

To try it for one session without installing, download this repository and run:

```
claude --plugin-dir <path to the downloaded folder>
```

## Controls

| What | How |
| --- | --- |
| Turn off for this session | Type `critic off` |
| Turn back on | Type `critic on` |
| Allow fewer rounds | Change **Maximum critic rounds** in the plugin's settings (1 to 1000). The default is 1000. 5 to 10 is much safer for your limit. |
| Be more or less strict | Change **Score needed to pass** (50 to 95) |

## Good to know

- The round limit is enforced: once it is used up, the critic cannot be started again for that work.
- Unfinished work stays unfinished after Esc or an error. If you carry on with it, the critic still has to pass it. You can ask other questions in between.
- The loop ends if Claude tries to finish 6 times in a row without doing anything.
- The loop also ends if the critic gives 3 unreadable reports in a row. You are told that the work did not pass.
- Only code and design files count. Notes and documents don't trigger the critic.
- It keeps a small activity log per session on your computer, listing changed file paths and scores. Logs are deleted after about a week. The plugin's script sends nothing anywhere.

## Change the rules

- `skills/web-quality/SKILL.md`: website and app rules, and the list of clichés
- `skills/game-quality/SKILL.md`: game rules
- `agents/critic.md`: how the critic judges
- `hooks/rules.md`: the always-on rules

To run the tests: `node --test tests/gate.test.mjs`

## License

Copyright 2026 JovianOps. Licensed under the [Apache License 2.0](LICENSE). You can use, change and share it, including in commercial work, as long as you keep the license and notices and say what you changed. It comes with no warranty.
