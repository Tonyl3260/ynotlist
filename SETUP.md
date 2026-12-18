# Setting up on a new PC

Personal notes for moving this project to another computer. (General setup
for anyone cloning the repo is in `README.md`.)

## Install

- [Node.js](https://nodejs.org/) 24
- [Git](https://git-scm.com/)
- Claude Code
- Java 21, only if you use the Firebase emulator

## Set up the project

```bash
cd $HOME
git clone https://github.com/Tonyl3260/ynotlist.git
cd ynotlist
git config user.name "Tony Lin"
git config user.email "32097797+Tonyl3260@users.noreply.github.com"
npm ci
```

Don't skip the email line, or your commits could show your real email
publicly.

Put `.env.local` (Firebase settings) and `CLAUDE.md` (project rules and file
map) in the `ynotlist` folder, then run `npm run dev`.

Move those two files over by USB or a private drive — don't commit either
one. Both are already in `.gitignore`.

Optionally also bring over `.claude/settings.local.json` (tool permission
allowlist) the same way; it's gitignored too, so a fresh clone won't have it.

## Good to know

- **Sign-ins**: Git will ask you to sign in to GitHub on your first push.
  Run `npx firebase login` only if you need to deploy database rules.
- **No setup needed**: cards, decks and portfolio data live in Firebase, and
  the daily price and email jobs run on GitHub Actions.
- **Short replies**: Claude Code remembers that preference only on the PC it
  was set on — repeat it there, or add it to `CLAUDE.md`.
- **Switching PCs**: run `git pull` before you start, and push when you
  finish.
