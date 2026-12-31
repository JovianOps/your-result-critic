<img src="docs/images/lgtm.svg" width="1280" alt="LGTM, crossed out in red pencil. Next to it: no.">

# your-result-critic

**Claude says it's finished. A second agent tries it, scores it out of 100, and sends it back until it's good.**

[English](README.md) | [简体中文](README.zh-CN.md) | [हिन्दी](README.hi.md) | [Русский](README.ru.md)

[![tests](https://github.com/JovianOps/your-result-critic/actions/workflows/tests.yml/badge.svg)](https://github.com/JovianOps/your-result-critic/actions/workflows/tests.yml)

```
/plugin install your-result-critic --marketplace JovianOps/your-result-critic
```

For websites, apps and games. Type that in Claude Code, then start a new session. Needs [Node.js](https://nodejs.org) and Claude Code 2.1.335 or newer.

> [!WARNING]
> **It can drain your limit.** The default is up to 1000 rounds, and every round costs usage. Set it to 5 or 10. Don't run it on small models: they can't fix what the critic finds, so they just loop.

**Still in progress.** The tests pass and the critic has caught real problems in real projects, but this version hasn't been through a full project yet. Expect bugs.

## A real run

<img src="docs/images/keyboard-smash.png" width="800" alt="Score card for Keyboard Smash, 1 round. 68, crossed out. The note says: you can skip three of the seven laws. Not passed yet.">

Keyboard Smash is a programming language that's hard on purpose: break one of its seven laws and your program says nothing. Claude built it. Then the critic wrote a program that ignored three of the laws, and it ran fine.

So it got 68 and went back. Now the same program is turned down, with 17 broken laws listed.

*The score and the find are real. The red note is a short version of the critic's report. It hasn't been scored again yet.*

## It isn't nicer to its own code

<img src="docs/images/own-rounds.png" width="800" alt="Score card for this plugin. 69, 81, 66: all crossed out, not passed yet. Notes in red pencil beside each score.">

This plugin has to get past its own critic too. Every round is a new critic that hasn't seen the work before, so a score can also go down.

## Share your score card

Type `critic card`. You get a picture like the ones above, with your own rounds and the critic's notes. It works before you've passed, which is usually funnier. It's made on your computer, and nothing is uploaded.

## What happens

<img src="docs/images/how-it-works.png" width="1600" alt="The steps: questions, directions, build, critic, done. A red arrow goes from the critic back to build: not good enough? Fix it, try again.">

For a real project, Claude asks you questions, shows three directions, and builds the one you pick. Then the critic goes at it. You approve the plan, the direction and the result.

Typos and other tiny fixes skip all of that. So do questions.

The critic gives up to 20 points each for: does it work, is it what you asked for, is it original, is it well made, is it finished. Passing takes 85 in total, at least 15 in each, and nothing seriously broken. Editing the code after a pass cancels the pass.

It's still an AI judging an AI, so look at the result yourself.

## Controls

- `critic off` and `critic on` switch it for the current session. If Claude is busy, press Esc first.
- `critic card` makes a picture of your scores.
- "Maximum critic rounds" and "Score needed to pass" are in the plugin's settings.

## Changing the rules

The lists of banned clichés are in `skills/web-quality/SKILL.md` and `skills/game-quality/SKILL.md`. How the critic scores is in `agents/critic.md`.

Run the tests with `node --test`.

The plugin keeps a log with scores, the paths of your code files and a fingerprint of each line on your computer for about a week. Its script doesn't send anything anywhere.

## More

[How it works](docs/how-it-works.md) · [Troubleshooting](docs/troubleshooting.md) · [FAQ](docs/faq.md) · [Your own rules](docs/custom-rules.md)

[Contributing](CONTRIBUTING.md) · [Getting help](SUPPORT.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)

[Accessibility](ACCESSIBILITY.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)

## License

[Apache 2.0](LICENSE)
