# your-result-critic

[English](README.md) | [简体中文](README.zh-CN.md) | [हिन्दी](README.hi.md) | [Русский](README.ru.md)

<img src="docs/images/rounds.png" width="1600" alt="Eight sketches of the same tide times page, marked in red pencil. Seven are rejected with notes such as &quot;three cards. again.&quot;, &quot;who counted?&quot; and &quot;dead button&quot;. The eighth is circled.">

*A drawing, not a real run.*

A Claude Code plugin that won't let Claude call a website, app or game finished until a second agent has tried it and scored it. If the score is too low, Claude fixes the work and gets scored again.

**Still in progress.** The tests pass and the loop has run in a real build, but this version hasn't been through a full project yet. Expect bugs.

**It can drain your limit.** The default is up to 1000 rounds, and every round costs usage. Set it to 5 or 10. Don't run it on small models: they can't fix what the critic finds, so they just loop.

## Install

Needs [Node.js](https://nodejs.org). In Claude Code:

```
/plugin install your-result-critic --marketplace JovianOps/your-result-critic
```

Start a new session afterwards.

## What happens

<img src="docs/images/how-it-works.png" width="1600" alt="The steps: questions, directions, build, critic, done. A red arrow goes from the critic back to build: not good enough? Fix it, try again.">

For a real project, Claude asks you questions, shows three directions, and builds the one you pick. Then the critic goes at it. You approve the plan, the direction and the result.

Typos and other tiny fixes skip all of that. So do questions.

The critic gives up to 20 points each for: does it work, is it what you asked for, is it original, is it well made, is it finished. Passing takes 85 in total, at least 15 in each, and nothing seriously broken. Editing the code after a pass cancels the pass.

It's still an AI judging an AI, so look at the result yourself.

## Controls

- `critic off` and `critic on` switch it for the current session. If Claude is busy, press Esc first.
- "Maximum critic rounds" and "Score needed to pass" are in the plugin's settings.

## Changing the rules

The lists of banned clichés are in `skills/web-quality/SKILL.md` and `skills/game-quality/SKILL.md`. How the critic scores is in `agents/critic.md`.

Run the tests with `node --test tests/gate.test.mjs`.

The plugin keeps a log of changed file paths and scores on your computer for about a week. Its script doesn't send anything anywhere.

## More

[How it works](docs/how-it-works.md) · [Troubleshooting](docs/troubleshooting.md) · [FAQ](docs/faq.md) · [Your own rules](docs/custom-rules.md)

[Contributing](CONTRIBUTING.md) · [Getting help](SUPPORT.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)

[Accessibility](ACCESSIBILITY.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)

## License

[Apache 2.0](LICENSE)
