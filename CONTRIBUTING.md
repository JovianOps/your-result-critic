# Contributing

Bug reports, rule changes, translations and code are all welcome.

## Report a bug

Open an issue and say what you asked Claude to do, what happened, and which model and Claude Code version you used. Round messages such as "round 2 of up to 10 scored 74/100" help a lot. Remove anything private first, including file paths that show your name.

## Suggest a rule

The most useful suggestion is a cliché the critic missed. Include a screenshot or a quote, and say why it looks generic. A good rule names something you can point at: "three equal cards under the headline" works, "be more creative" doesn't.

## Change the code

1. Fork the repository and make a branch.
2. Load your copy with `claude --plugin-dir <folder>`.
3. Make the change. If it affects `scripts/gate.mjs`, add a test that fails without it.
4. Run both checks:

   ```
   node --test tests/gate.test.mjs
   claude plugin validate .
   ```

5. Open a pull request that says what changed and why.

`gate.mjs` uses only what comes with Node.js. Please keep it that way, so nobody has to install packages.

Live tests use your own limit. Set the maximum to 1 or 2 rounds first.

## Fix a translation

The Chinese, Hindi and Russian READMEs haven't been checked by native speakers. Small wording fixes are very welcome. `README.md` is the original, so if the meaning differs, the English one is right. I used claude for all languages except english, thats why we dont know if its right.

## License

Contributions are accepted under the [Apache License 2.0](LICENSE).
