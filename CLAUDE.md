@AGENTS.md

## Claude Code notes

- **Plan first.** For anything touching more than two files, or any file on the lead-review list, use plan mode
  and get the plan approved before editing.
- **Subagents for legwork.** Send broad searches ("where is the fare calculated?", "which screens use the wallet?")
  to an Explore subagent and keep only its conclusion. Small, well-defined chores (renaming within one module,
  writing a unit test for an existing function, updating copy) can go to a subagent too; review its diff before
  you build on it.
- **Images.** Screenshots, mock-ups and design files can be pasted or dropped straight into the prompt. Brand
  icons and store art are in `lottorunnersdocs/react assets/`; copy only the file you need into `public/` or
  `src/assets/`.
- **Checking UI.** Use the dev server on port 8082 (`bun run dev -- --port 8082`) and check at 390px wide. Don't sign up new accounts against
  the production database unless the ticket needs it; reuse your test account.
- **Local database.** To test against a local Supabase with seeded test accounts instead of production, follow
  `docs/LOCAL-DATABASE-SETUP.md` (rules for agents, setup steps, troubleshooting, sharing an instance).
- **Before opening a PR,** run `/code-review` on the branch and fix what it finds, then run the three checks from
  AGENTS.md.
- Put personal preferences in `CLAUDE.local.md` (git-ignored), not here.
