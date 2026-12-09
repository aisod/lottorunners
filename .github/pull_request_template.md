## Ticket

Nexus ticket: LR-

<!-- e.g. LR-004. The ticket description in Nexus Planning has the "Done when" list this PR must meet. -->

## What changed and why

<!-- 2–4 sentences. What the user can now do, or what was broken and is now fixed. -->

## How I tested it

<!-- Steps a reviewer can repeat. Name the role you signed in as (customer / runner / business / admin). -->

1.
2.

## Screenshots

<!-- Required for any UI change: before and after, phone width (390px). -->

## AI tools used

- [ ] Claude Code
- [ ] Codex
- [ ] None

## Checklist

- [ ] One ticket per PR, branch named `type/LR-###-short-name`
- [ ] `bun run test`, `bun x tsc --noEmit` and `bun run lint` add no new errors
- [ ] Tests added or updated for changed logic in `src/lib/`
- [ ] No secrets, no service-role key, nothing from `lottorunnersdocs/` committed
- [ ] Touches auth, RLS, `supabase/migrations`, pricing or payments? Flagged it below for the lead
- [ ] I have read every line of this diff myself and can explain it
- [ ] I ran a second-opinion review (`codex review --base main` or `/code-review`) and handled the findings
- [ ] I checked the change against every item in the ticket's "Done when" list

## Notes for the reviewer

<!-- Anything risky, unfinished, or that you were unsure about. -->
