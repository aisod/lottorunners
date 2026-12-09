# Lotto Runners

An on-demand errands and transport app for Namibia. Customers book errands, taxi rides, deliveries and trucks;
runners accept and complete them; businesses post bulk jobs; admins approve runners and set prices.

## Work from `develop`, not `main`

We use two branches:

| Branch    | What it is                                                                    |
| --------- | ----------------------------------------------------------------------------- |
| `develop` | Where all work comes together. Branch from it and open your PRs into it.      |
| `main`    | Release branch. Only the lead merges `develop` into `main`. Never push to it. |

GitHub still opens `main` by default, so switch straight after cloning:

```powershell
git clone https://github.com/aisod/lottorunners.git
cd lottorunners
git checkout develop
bun install
```

Already cloned? Run `git fetch --prune`, `git checkout develop`, `git pull`.

Start a ticket from an up-to-date `develop`:

```powershell
git checkout develop
git pull
git checkout -b fix/LR-123-short-name
```

When you open the pull request, set the **base** branch to `develop`.

## Run it

| Task                         | Command                      |
| ---------------------------- | ---------------------------- |
| Dev server                   | `bun run dev -- --port 8082` |
| On an Android phone over USB | `bun run mobile:usb`         |
| Unit tests                   | `bun run test`               |
| Type-check                   | `bun x tsc --noEmit`         |
| Lint                         | `bun run lint`               |

Test against a **local** database, never production: see
[docs/LOCAL-DATABASE-SETUP.md](docs/LOCAL-DATABASE-SETUP.md).

## Read next

- [docs/ONBOARDING.md](docs/ONBOARDING.md): setup, daily workflow, and the AI tools
- [apps/mobile/README.md](apps/mobile/README.md): testing on your phone
- [docs/INTERN-TESTING-TASKS-2026-12-09.md](docs/INTERN-TESTING-TASKS-2026-12-09.md): current testing tasks
- [AGENTS.md](AGENTS.md): project rules (for people and AI tools)
