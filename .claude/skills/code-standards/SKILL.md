---
name: code-standards
description: Mandatory standards for ANY code change in Cockpit v2 — a feature, a bugfix, a refactor, a test, a config or CI change, front or back. Load it before writing or editing code, whoever asks and however the request is phrased (plain language included), and follow every step. It covers documentation lookups (context7), single source of truth, reuse before writing, test-first (TDD) and the verify suite that gates every push. Not needed for a change to docs or prose only.
---

# Code standards

Every step below is required. If one is impossible (a tool is down, a suite
can't run here), stop and say so to the person — never skip it silently and
never report the work as done.

## 1. Check the docs before the code

For every library, framework, SDK, API or CLI you touch, query **context7**
(`resolve-library-id`, then `query-docs`) before or while writing the code,
even for a library you know — versions move.

If context7 isn't reachable in this session, say so in one line, then read the
official docs another way (the library's README or docs on GitHub, its
installed `node_modules/<pkg>` types and README). Never fall back to memory
alone, and mention in the PR which docs you checked.

## 2. One source of truth

Every fact lives in exactly one place; everything else reads it from there.
Before adding a type, constant, label, rule or list, find where it already
lives:

| What | Its single source |
|---|---|
| Database shape | `apps/api/prisma/schema.prisma` (+ a migration) |
| API contract (DTOs, endpoints) | the NestJS DTOs/controllers in `apps/api/src` → the web client is **generated** from them (`pnpm --filter @cockpit/web api:generate`), never hand-written |
| Business rules shared by api and web | `packages/shared/src/business` |
| Shared validation (email, phone…) | `packages/shared/src/validation` |
| Permissions | `apps/api/src/common/permissions/` (read `docs/agents/permissions.md` first) |
| Env configuration | `apps/api/src/config/env.validation.ts` |
| What "the tests" means | `scripts/verify.sh` |

Red flags — stop and refactor to one source instead:
- the same string, enum, mapping or rule written in two files (e.g. a status
  label in the api and again in the web);
- a frontend type that mirrors an API DTO by hand;
- a magic number repeated instead of a named constant;
- a test that hard-codes a UI label owned elsewhere: when you change a label,
  search the **whole repo** for the old text (`apps/web/e2e/` included) and
  update every place in the same change.

## 3. Reuse before writing

Before writing new logic, search for an existing utility, service, hook,
component or pattern that does it or nearly does it (`grep` the repo,
`packages/shared` first). Extend it rather than duplicate it. Match the
surrounding code's style; no abstraction the codebase doesn't already use.
UI: use the shadcn component (`pnpm dlx shadcn@latest add …`), never a native
fallback. Remove whatever your change leaves unused (imports, helpers, flags).

## 4. Test first (TDD)

For every behavior you add or change:

1. **Red** — write the test first, against the behavior that's wanted. Run
   it and watch it fail **for the right reason** (the assertion about the new
   behavior, not a typo or an import error). Jest marks a failure `●`,
   Vitest `✕`.
2. **Green** — write the smallest code that makes it pass.
3. **Refactor** — clean up with the tests green.

Pick the level that catches the bug a user would see:
- business rule → unit test next to it (`*.spec.ts` api, `*.test.ts` web/shared);
- endpoint, permission, database effect → api e2e (`apps/api/test/*.e2e-spec.ts`);
- anything a user does in a screen → Playwright (`apps/web/e2e/*.spec.ts`),
  and update the existing Playwright specs that cover the screen you changed.

Fixing a bug: first a test that reproduces it (red), then the fix.
Changing an existing test: prove it still bites with the sabotage method in
`docs/agents/testing.md`. No `.skip`, `.only`, `xit`, `it.todo`, and never a
test weakened to get green.

## 5. Run the full suite — it gates the push

```bash
bash scripts/verify.sh
```

Every suite, every time, before every push. Fix every failure, including
ones that were already there (CLAUDE.md: fix bugs immediately). A `PreToolUse`
hook blocks `git push` until this script has run green on the exact current
state; any commit or edit afterwards locks it again. Never try to get around
the hook.

If a suite can't run in this environment (no database, no browser…), stop
and tell the person what is missing; don't push and don't call the work done.

## 6. Open the PR

One branch per feature, a PR as soon as there's a coherent commit. In the PR
body: what changed, which tests were added (and that you saw them red first),
the `scripts/verify.sh` result, which docs you checked, and anything left open.
