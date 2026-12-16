---
type: changed
packages: [opf]
---
Repository cleanup: the twenty September 2026 maintainer notes at the top of `docs/` (dated handoffs, status notes, evidence summaries, the PR backlog, the security review and the old `docs/handoff.md` entry point) moved to `docs/handoff/2026-09/`. Core bundles only the top-level pages of `docs/`, so the `@openpresentation/opf/docs` module no longer ships them; none was on the MCP server's list of pages (`DOC_SLUGS`), so the MCP server is unchanged. The `legacy/` tombstone (a table of where service code went in September) is removed, and the README now opens with what Open Presentation does, the three ways to make a deck and what the repository does and doesn't include.
