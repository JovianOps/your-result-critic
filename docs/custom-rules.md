# Writing your own rules

Copy the repository, edit the files, and load your version with `claude --plugin-dir <folder>`.

## Add a cliché

Open `skills/web-quality/SKILL.md` or `skills/game-quality/SKILL.md` and add a line to the "Overused" list. Describe what you would see on screen.

- Weak: "Boring layouts"
- Strong: "Centered headline, one gray sentence, two buttons, then three equal cards with icons"

When you ban something, think about what Claude will reach for next. Banning one default often just brings the second most common one.

## Make the critic stricter

Raising "Score needed to pass" in the settings is the easy way. To change what the numbers mean, edit "Scoring" in `agents/critic.md`.

Leave the last four lines of the report format alone. The script reads the scores and blockers from them, and without them no work can pass.

## Change what counts as tiny

Near the top of `scripts/gate.mjs`:

```js
const TINY_LINES = 20;
const TINY_FILES = 2;
const TINY_CHARS = 2000;
```

Run `node --test tests/gate.test.mjs` afterwards. Some tests rely on these numbers.
