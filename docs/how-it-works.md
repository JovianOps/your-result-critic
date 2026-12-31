# How it works

## The parts

| File | Job |
| --- | --- |
| `hooks/rules.md` | Short rules given to Claude at the start of every session |
| `skills/build/SKILL.md` | The full process: questions, directions, approvals, building |
| `skills/web-quality/SKILL.md`, `skills/game-quality/SKILL.md` | What good looks like, and what to avoid |
| `agents/critic.md` | How the critic tests and scores |
| `scripts/gate.mjs` | Tracks changes and scores, and decides if Claude may finish |
| `scripts/card.mjs`, `scripts/hand.mjs` | Draw the score card, and the critic's handwriting on it |

The first four rows are instructions, and an AI can fail to follow instructions. The scripts are ordinary code, so their rules always apply.

## When the critic is needed

Work skips the critic if it changes at most 2 code files, 20 lines and 2,000 characters. Anything bigger needs a pass. Once the critic has scored a piece of work, even a small fix to it needs a new check.

Only files with these endings count:

- **Web:** html, css, scss, sass, less, js, ts, jsx, tsx, vue, svelte, astro, php, mdx, svg, ejs, hbs, pug, twig, liquid, razor, cshtml, jsp
- **Programs and scripts:** py, rb, go, rs, java, kt, swift, dart, cs, c, cpp, h, hpp, m, mm, lua, sh, bash, ps1, sql, scala, ex, exs, hs, jl, clj, zig, nim, sol, r, fs, vb, xaml
- **Games:** gd, tscn, tres, unity, prefab, shader, gdshader, hlsl, glsl, wgsl

Text files such as Markdown don't count. Neither do pictures, sounds and 3D models such as `.blend` or `.glb`. These are skipped too:

- files that came from cloning, pulling, rebasing or switching branches in git
- older work of yours that git brings back, such as a stash or a branch you squash in, and other people's work that you just fetched and squash in
- your own edits between two requests, once the earlier work is finished
- helper scripts in your computer's temp folder
- installed packages and build output, when a command made them

When you send a request, the script remembers how the code files look. After a command or connector ran, it compares, so a page rewritten by a command counts in full and a one-word change counts as one line. It looks at up to 5,000 code files in each folder Claude works in, up to 7 folders deep. If Claude is woken up by a background command and carries on, that counts too. If it never saw the earlier version of a file, all of it counts as new.

Saving passed work in git, merging it or switching to another branch keeps the pass. Undoing the work or deleting part of it doesn't.

## When work passes

The script adds up the critic's five scores itself. It needs:

- at least 85 in total (you can change this)
- at least 15 out of 20 in every area
- no blockers
- no code changes since that critic started looking

## When the loop ends

- the work passes
- the rounds run out
- you tell Claude to stop, or type `critic off`
- the critic gives 3 reports in a row without readable scores
- Claude tries to finish 6 times in a row without doing anything, or 12 times without a new score from the critic

Apart from a pass or `critic off`, you get a message that the work has not passed.

Esc only pauses. If you go on with the same work later, it still needs its pass, and the round count carries on. Other questions are answered normally in between.

## The score card

Type `critic card` and the script makes a page with every round's score and the critic's short note on it. "Save picture" turns it into an image. It works before the work has passed, too. The card covers the current work, or the last finished one in this session.
