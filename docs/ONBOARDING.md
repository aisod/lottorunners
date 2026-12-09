# Welcome to Lotto Runners

This guide gets you from zero to your first merged pull request. Read it once from top to bottom, then keep it
open as a checklist. If anything here is wrong or unclear, tell your lead — fixing this guide is a fine first PR.

**Team:** a project lead (reviews and merges every PR) and developers who each own their own tickets.
**Deadline:** two weeks of building, then one week of testing.

---

## 1. What we are building

Lotto Runners is an errands and transport app for Namibia. A **customer** books an errand (shopping, queue
sitting, pharmacy runs, bill payments), a taxi ride, a delivery or a truck. A **runner** accepts the job and the
customer tracks them on a map. **Businesses** can post many jobs at once, and **admins** approve runners and set
prices.

It is a web app that installs on a phone (a PWA). Most screens are built; several are still fake or unfinished
(payments, wallet, chat, notifications). Those gaps are the tickets in Nexus.

## 2. Set up your computer (about 30 minutes)

Install these first:

- **Git** and a GitHub account with access to `aisod/lottorunners` (you have already been added).
- **Node.js 22 or newer** — https://nodejs.org
- **Bun** — https://bun.sh (we use Bun to install packages and run scripts)
- **VS Code** or your preferred editor
- **Claude Code** and **Codex CLI** (optional, see section 5). Your lead will tell you which accounts to sign in with.

You can work on a ticket without an AI coding tool. Select "None" in the PR template if you worked without one.

Then, in a terminal:

```bash
git clone https://github.com/aisod/lottorunners.git
cd lottorunners
bun install
bun run dev
```

Open http://localhost:8080. You should see the Lotto Runners sign-in screen.

Check that everything works:

```bash
bun run test          # unit tests — should all pass
bun x tsc --noEmit    # type-check — has 16 known errors today (ticket LR-002)
bun run lint          # lint — 1 known error and 16 warnings today
```

> ⚠️ **The app on your computer talks to the real (production) database.** Accounts you create and jobs you
> post are real data. Create **one** test account, name it clearly (for example `<Your name> Test`), and reuse it.
> Never test payments with a real card. This changes once ticket LR-006 gives us a separate test database.

### Product documents and assets

Your lead will send you the `lottorunnersdocs` folder. Put it in the root of the repo (next to `package.json`).
Git ignores it, so it is never committed. It contains:

- `Lotto_Runners_Functional_Overview.pdf` — what every feature should do.
- `Lotto_Runners_Technical_Documentation.pdf` — how the older Flutter version was built. Use it for the
  rules (statuses, pricing, flows), not for the technology; we keep this repo's stack.
- `react assets/` — logo, vehicle icons, app store images, screenshots.

The technical PDF contains real API keys. Never copy them into code, chat, tickets or AI prompts.

## 3. How the code is organised

| Folder                 | What is in it                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| `src/routes/`          | One file per screen, named by role: `customer.wallet.tsx` is the customer wallet screen      |
| `src/components/`      | Shared pieces (headers, maps, bottom sheets). `ui/` holds the basic buttons, inputs, dialogs |
| `src/lib/`             | The logic: jobs, pricing, auth, runner onboarding, storage helpers                           |
| `supabase/migrations/` | Database changes (only the lead applies these)                                               |
| `tests/unit/`          | Fast tests for `src/lib`                                                                     |
| `docs/`                | This guide, testing notes, security notes                                                    |

`AGENTS.md` in the repo root is the rulebook for the AI tools — it is short and worth reading yourself.

Finding your way around: in VS Code, `Ctrl+P` opens a file by name and `Ctrl+Shift+F` searches all files. Search
for text you can see on the screen (a button label, a heading) to find the route file that draws it.

## 4. Your daily workflow

**Tickets live in Nexus** (https://nexus.aisod.tech).

1. Open **Planning**, choose **Lotto Runners Pro** in the project picker, and click your ticket to read the full
   description and "Done when" checklist.
   (The Project page only shows ticket titles. Nexus sometimes reloads the page on its own — just reopen it.)
2. Set the ticket to **In Progress** (Project page → Lotto Runners Pro → status dropdown on the ticket).
3. Make a branch from the latest `main`:

   ```bash
   git switch main
   git pull
   git switch -c fix/LR-004-card-last4
   ```

   Branch names: `fix/`, `feat/` or `chore/`, then the ticket number, then two or three words.

4. Do the work (section 5 explains how to use the AI tools).
5. Run the three checks: `bun run test`, `bun x tsc --noEmit`, `bun run lint`. You must not add new errors.
6. For screen changes, take **before and after screenshots at phone width** (Chrome DevTools → device toolbar →
   390px wide).
7. Commit and push:

   ```bash
   git add <the files you changed>
   git commit -m "LR-004: store only the last 4 card digits"
   git push -u origin fix/LR-004-card-last4
   ```

8. Open a pull request on GitHub. The description template appears automatically — fill in every section.
9. Set the Nexus ticket to **Review** and message your lead the PR link.
10. Answer review comments by pushing more commits to the same branch. The lead merges; then set the ticket to
    **Done**.

**One ticket = one branch = one pull request.** Keep PRs small. If you notice another bug, write it in the PR
notes instead of fixing it in the same PR.

### From ticket to pull request

1. **Understand it first.** Read the ticket's "Done when" list. Open the files it names and the screen in the
   browser. Write down, in a sentence or two, how it works today and what you will change. If you can't, ask
   before you start coding.
2. **Make the smallest change that meets the "Done when" list.** Reuse existing components from
   `src/components/` and helpers from `src/lib/` instead of writing new ones. Copy the style of the code around
   you.
3. **Add or update a test** in `tests/unit/` if you changed logic in `src/lib/`. Look at the existing tests there
   for the pattern.
4. **Check it.** Run the three checks and try the screen in the browser at 390px wide, including the unhappy
   path (empty input, no internet, wrong value).
5. **Review your own diff** before you open the PR: run `git diff main` (or use the Changes view in VS Code /
   GitHub Desktop) and read every line. Remove leftover `console.log`s, commented-out code and unrelated edits.

## 5. Working with the AI tools

We use two AI coding tools. They both read `AGENTS.md`, so they know the project rules.

| Tool                        | Start it with               | Use it for                                                                                                     |
| --------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Claude Code** (main tool) | `claude` in the repo folder | Understanding code, planning, building the ticket, anything with screenshots or images (paste or drag them in) |
| **Codex CLI** (second tool) | `codex` in the repo folder  | A second opinion, focused tasks, and reviewing your branch before you open the PR                              |

If `CLAUDE.md` is missing from your checkout, create it in the repo root with this single line so Claude Code
loads the rules:

```
@AGENTS.md
```

### A good way to work on a ticket

1. Start Claude Code and paste the ticket title and description. Ask for a plan **before** any edits:

   > Read AGENTS.md. Here is ticket LR-004: <paste the ticket>. Find the relevant files, explain how it works
   > today, and propose a plan. Don't edit anything yet.

2. Read the plan. Ask questions until you understand it. Then let it implement.
3. **Read every changed line yourself** (`git diff`). You are the author of the PR, not the AI. If you can't
   explain a line, don't submit it.
4. Run the three checks and look at the screen in the browser.
5. Get a review from the other tool before you open the PR:

   ```bash
   codex review --base main
   ```

   or, inside Claude Code, run `/code-review`. Fix what is real; mention in the PR anything you chose not to
   change and why.

### Rules for AI use

- Never paste secrets, `.env` values or the API keys from the PDFs into a prompt.
- Don't let an AI tool run database commands (`supabase db push`, migrations, scripts that write data).
- Don't accept changes outside your ticket's files without understanding why they are needed.
- If the AI says "done" or "tests pass", check it yourself.
- Tick which tools you used in the PR template — this is normal and expected, not a confession.

## 6. What the lead checks in your PR

- It does what the ticket's "Done when" list says, and nothing unrelated.
- The three checks pass with no new errors.
- Screenshots for any screen change, at phone width.
- A test for any logic change in `src/lib`.
- No secrets, no full card numbers or bank details stored in the browser, nothing from `lottorunnersdocs/`.
- You can explain the change in your own words.

These areas need the lead's review before you even start — ask first if your ticket touches them: database
migrations, login and roles, job accept and sync logic, pricing, payments, file uploads, `package.json`
dependencies, and `vite.config.ts`.

## 7. When you are stuck

Try for about an hour, then message your lead with: the ticket number, what you expected, what happened (error
text or screenshot), and what you already tried. Asking early is better than guessing.

## 8. Troubleshooting

| Problem                                             | Fix                                                                                                                                                                   |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci` fails                                      | Use `bun install` (the npm lockfile is outdated — ticket LR-001)                                                                                                      |
| `bun run lint` shows thousands of `Delete ␍` errors | Line-ending problem on Windows. Commit or stash your work first, then run `git rm -r --cached . -q` and `git reset --hard` once to re-check out files with LF endings |
| `bunx` not found                                    | Use `bun x` (with a space)                                                                                                                                            |
| `src/routeTree.gen.ts` shows as changed             | The dev server regenerates it. Don't commit it unless your ticket adds or renames a route                                                                             |
| Port 8080 already in use                            | Another dev server is running; close it or stop the other terminal                                                                                                    |
