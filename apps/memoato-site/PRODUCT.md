# Memoato public website

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

Give people a memory they can take across AI chats. Lead with the setup
prompt for Codex and other compatible MCP clients. Keep the web app available
for anyone who wants to start writing immediately. Make dates and original
words easy to check. Keep project Context available as a separate pilot.

## Users

- People who want to capture everyday context in their own words and recall it
  later.
- People evaluating evidence-backed project context for AI tools and teams.

## Capabilities and Constraints

- memoato.com is the Astro public website in `apps/memoato-site`.
- app.memoato.com is the unified application; api.memoato.com exposes API/MCP.
- Personal memory saves the raw entry before interpretation, keeps derived facts
  reviewable, and returns evidence during recall. MCP supports logging, search,
  metric summaries and scoped context retrieval.
- Repository code contains a Context pilot: explicit GitHub/Linear source
  scopes, immutable source versions, human claim review and permission/freshness
  checks before context packet ranking. The pilot review restricts workspaces to
  a single owner and upstream access to read-only. Broad team onboarding,
  invites, and multi-user availability must not be implied without further
  verification.
- Code presence is evidence of implementation, not proof of production setup or
  public availability. Verify entry paths and operational constraints before
  publishing claims or calls to action.
- Preserve original blog articles and factual policy commitments. Explain real
  privacy trade-offs; do not invent testimonials, usage numbers or guarantees.

## Operating Context

Publish the Astro site alongside the app so both surfaces offer the same
public prompt. A copied prompt still requires client setup and consent.

## Evidence on Hand

- Public pages, the Vis illustration and the shared Bricolage and DM Sans faces.
- `src/memory/mcp.ts`, `src/memory/mcpCapabilities.ts` and
  `docs/MEMOATO_2_PRODUCT_ARCHITECTURE.md` describe personal memory and MCP.
- `src/context/ContextPage.tsx`, `src/context/packet.ts` and
  `docs/TRUSTWORTHY_CONTEXT_SCHEMA_PLAN.md` describe the Context pilot.
- Existing product vision and some handover prose predate the implemented pilot;
  compare these with code rather than treating roadmap wording as current
  status.

## Product Principles

- Show a concrete memory before describing the protocol.
- Show capture, evidence, review and recall through realistic examples.
- Keep original sources distinct from interpretations and assumptions.
- State current availability clearly, especially for the Context pilot.
- Preserve product identity while improving mobile usability and clarity.
