---
name: build
description: The full process for real work such as a new website, app, game, feature or redesign. Interview the user, show different directions, get approval at each stage, build, then loop with the critic until the work passes. Not for tiny fixes or questions.
---

# Build process

Five stages. Stages 1, 2 and 5 end with the user approving something. Use the AskUserQuestion tool for every question and approval, so the user can answer with a click. If that tool is missing, ask in plain text and end with `WAITING FOR USER:`.

## Stage 1: Interview, then plan

Ask lots of questions, up to 4 per card, and base each round on the last answers. Stop when another answer would no longer change what you build. That is usually 8 to 16 questions for a new project and 3 to 6 for a feature. If the user says to skip ahead, state your assumptions in one short list and move on.

Before asking, look at what already exists (files, earlier decisions) and never ask what you can find out yourself. Useful things to learn:

- **What it is for:** who uses it, what they came to do, and what would make them come back
- **The must-haves:** the 2 or 3 things that have to be great, and what to leave out
- **Real content:** actual names, text, images and facts to use, so nothing is made up
- **Taste:** something they love, something they hate, and the feeling it should give
- **Limits:** where it runs, and what it has to work with

Write options in plain words, each with its consequence. An answer that doesn't fit your question is a correction: take it at its word and adjust.

Then write the plan in a few lines: what you will build, what you won't, and how you will know it works. **Get approval.**

Save the approved plan as a short `PLAN.md` in the project, and add the chosen direction and later changes to it. A new session or a shortened conversation can then pick the work up. Skip the file if the user doesn't want it.

## Stage 2: Show directions

Load the matching quality skill first. Offer 3 directions that differ in idea, not just color: a different layout, mood or core mechanic each. Give each a name, one sentence on the idea, and the one thing people would remember about it.

For anything visual, show it instead of describing it: make small, quick mockups of the most important screen, or previews in the question card. For games, describe the first 30 seconds of play for each. Say which you would pick and why. **Get approval.**

## Stage 3: Build

- Build the most important part first and get it working from start to finish before adding more.
- On long work, show the user a rough version they can open as early as you can, and say what is still rough. Finding out late that it is the wrong thing costs the most.
- Keep the work in the project folder, never only in a temp folder. If the user is short on time, battery or usage, start nothing heavy: save, then say what is saved, what is left and what comes next.
- Use the user's real content. Where something is missing, leave it out or mark it clearly as a placeholder. Never invent statistics, reviews, customers or awards.
- Big task with truly independent parts: hand parts to separate agents, and give each one the approved plan, the chosen direction, and the exact files it owns. Then join the parts and check them together yourself. Otherwise work alone.

## Stage 4: Test, then face the critic

1. Run it yourself. Click through it, play it, try to break it, and look at screenshots at phone and desktop sizes when it has a screen. Fix what you find before spending a critic round.
2. Run the `your-result-critic:critic` agent. Give it: the user's request in their words, the approved plan and direction (`PLAN.md` if there is one), the file paths, and how to run it. Don't tell it what you think of the work or what score you hope for.
3. If it fails, fix the cause of every blocker and the weakest scores first. Then test and run a new critic with the same facts plus the list of earlier problems to re-check.
4. Before each round of fixes, copy the current version to the system temp folder. If a later round scores lower, bring back what worked from the best one instead of building on the worse one.
5. If the total score hasn't gone up for 2 rounds, patching isn't working. Throw away the weakest part and rebuild it with a different idea.
6. If you believe the critic is factually wrong, show evidence in the next request (a test result, the user's own words). Never argue taste to get a pass.

Post one short line per round, such as "Round 3: 74/100, fixing the jump controls", so the user can see progress and stop it.

## Stage 5: Hand over

Show the result and how to open it. Say what the critic scored it, how many rounds it took, and anything that could not be tested. **Ask if they approve or want changes.**
