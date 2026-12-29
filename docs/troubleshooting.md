# Troubleshooting

**Nothing says "your-result-critic is on".**
Start a new session. Then run `node --version` in a terminal. If that fails, install [Node.js](https://nodejs.org) and restart Claude Code.

**It's using too much of my limit.**
Press Esc and type `critic off`. Then lower "Maximum critic rounds" in the plugin's settings, or set it in a terminal when you install:

```
claude plugin install your-result-critic --marketplace JovianOps/your-result-critic --config max_rounds=5
```

**The score goes up and down without passing.**
Scores vary a little between rounds. If it stays stuck, stop it and tell Claude what you want changed. You can also lower "Score needed to pass".

**The critic says it couldn't test the work.**
It needs a way to run it, such as a browser tool or permission to run commands. Without one it judges by reading the code and says so.

**It says the critic gave no usable score.**
This mostly happens with weaker models. Switch to a stronger one.

**A tiny change went to the critic.**
Work that has already been scored needs a new check after any change. If it was something new, please report it.

**Big work finished without the critic.**
Check that you hadn't typed `critic off`. Text files don't count, and neither do files that commands write outside the project folder. Otherwise it's a bug, so please open an issue.

**I want to remove it.**

```
claude plugin uninstall your-result-critic@your-result-critic
```
