# Troubleshooting

**Nothing says "your-result-critic is on".**
Start a new session. The plugin needs Claude Code 2.1.335 or newer, so run `claude update` if yours is older. Then run `node --version` in a terminal. If that fails, install [Node.js](https://nodejs.org) and restart Claude Code.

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

**It says Claude tried to finish 12 times.**
The critic never got to give a new score, for example because you or a rule didn't allow agents to run. Allow it, or type `critic off`.

**A tiny change went to the critic.**
Work that has already been scored needs a new check after any change. Files you change yourself while Claude or its agents are working also count, because the script can't tell who changed them. So do files a command unpacked from a download that isn't a git project, and changes that git merged into files you hadn't committed yet. If it was something new, please report it.

**Big work finished without the critic.**
Check that you hadn't typed `critic off`. Text files don't count, and neither do files that a command writes in a folder Claude isn't working in. The script also can't see what a program writes after Claude stopped, if it was left running with `&` or failed in the background. In a very big project, code files past the first 5,000 or more than 7 folders deep can be missed when a command writes them. It also misses work that Claude committed on another git branch if it switched back before finishing, and everything commands do if you start Claude in your home folder: open a project folder first. Otherwise it's a bug, so please open an issue.

**I want to remove it.**

```
claude plugin uninstall your-result-critic@your-result-critic
```
