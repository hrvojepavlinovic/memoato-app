---
name: Memoato app
colors:
  primary: "#344bd8"
  paper: "#f8f9ff"
  ink: "#161c3b"
  panel: "#ffffff"
  muted: "#565e77"
  selection: "#e7eaff"
  line: "#d9deef"
  night: "#12162a"
  night-accent: "#abbaff"
typography:
  display:
    fontFamily: "Bricolage, sans-serif"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.03em"
  body:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
rounded:
  action: "11px"
spacing:
  sm: "8px"
  md: "16px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.paper}"
    rounded: "{rounded.action}"
---

# Memoato app

## Overview

Keep the blue speech bubble, white handwritten m and yellow glint together. A travel journal gives the example a place
and a date. Keep the writing surfaces quiet so real notes remain easy to scan.

## Colors

Use deep ink for text, blue for actions and pale lavender for selections.
In dark mode use the night canvas and lighter blue accent.

## Typography

Use self-hosted Bricolage for the name and short headings. DM Sans carries
controls, explanations and the original words in each note.

## Layout

The desktop header includes Connect AI. Keep the five destinations in a
bottom tab bar on mobile. Pair the composer with recent notes on larger screens.
Use a single reading column for consent and put the form first on small screens.

## Elevation & Depth

An understated shadow separates the desktop login form and the onboarding
print. Use single rules between recent notes and a blue focus outline on the editor.

## Shapes

Reserve rounded corners for foreground controls and interactive surfaces.
Keep shared navigation targets at least 44px tall.

## Components

The primary button copies the same public prompt on both surfaces. A separate
control reveals the text for manual selection. Copy success gives a specific
next step. It never indicates the client has connected.

Desktop navigation shows Today, Memory, Recall, Views and Context. Mobile uses a
fixed bottom navigation with the same five destinations and icon + text labels,
never hiding Context. The top header keeps the full Memoato name, theme and
profile accessible. Respect install-banner height and device safe areas.
Navigation identifies the active route, including nested category/timeline routes.

A skip link leads to the page content. The logo is a link, not the page h1.
Auth uses an open two-column introduction/form layout on desktop and a form-first
single-column layout on mobile (the desktop introduction stays available to assistive technology), without an outer card or decorative left stripe.
The same layout serves login, signup, verification and reset flows. Labels use
sentence case; provider branding remains unchanged. Personal memory and AI
context appear together without implying unshipped team functionality.

### Access

Show a consent request only after login. Retain the client name, requested
permissions, return address, expiry and decline button on a narrow screen.

### Today and first visit

Today opens directly into a labeled writing area, with recent originals beside
it on desktop and below it on mobile. Only the editable input has a containing
surface. Recent notes use open rows, dates and explicit processing states;
loading and errors never masquerade as zero counts or an empty memory.

A successful raw write is separate from asynchronous processing and list refresh.
Keep failed drafts, prevent duplicate pending submissions and preserve typing
that happens during a write. A failed refresh must not ask for another save.
Cloud capture stays available even when category views fail. Structured and
local/encrypted capture retain their existing private flows.

On first visit, offer the setup prompt followed by direct capture and the
separate Context pilot. Optional views are unselected checkboxes under a
disclosure. Completion has an in-memory fallback when browser storage is
unavailable. Keep local and encrypted entries separate from cloud memory.

### Memory and Recall

Memory uses open original-note rows with dates and source names. Extracted facts
sit beneath their original, with their status, provenance and visible Keep/Edit/
Dismiss actions. Imported entries are read-only. Inline editors retain failed
drafts and distinguish a confirmed mutation from a failed list refresh. Preserve
unchanged numeric/set data when editing labels or units. Clearing a value is an
explicit correction, not a silent reset to the old number. Original deletion
keeps its existing irreversible-action confirmation.

Filters are wrapping text controls, with real counts only after loading. Failures
must not appear as empty memory. Processing notes refresh until their status
settles. The existing feed returns the latest 30 matches; when capped, state the
limit and provide timeline and Recall links for older entries.

Recall starts with a labeled search and personal/work examples. Word matches
remain available if meaning search fails. AI answers are optional, identify the
searched question and link to numbered, visible sources. Changing a question,
editing a source or replacing evidence during refresh invalidates an earlier
answer and its pending request. No confidence is implied by decorative metrics.
Local/encrypted modes expose existing private views instead of enabling cloud
review/search inputs. Keep all existing backend/auth contracts unchanged.

### Context

Context uses wrapping workspace choices and three visible tool destinations:
Sources, Review and Build context. Keep source lists, claims and evidence in open
rows. Source setup uses an inline, labeled form with explicit repository/team
scope. Only Memoato administrators who also own/administer the workspace see
connection and sync actions; claim review follows workspace owner/admin rights.
Missing provider setup, pilot restrictions, failed imports and empty results
must be explicit. Do not imply an open team signup or automatic member grants.

Claims keep their source excerpt, link, version and freshness beside the review
actions. Context packets are snapshots of accepted, fresh, authorized claims,
not AI-generated answers. Show evidence, generation time, per-query changes and
retrieval identifiers. Copy includes the exact evidence versions and provenance;
expired output cannot be copied. Invalidate results and pending requests after
source refreshes, query edits or workspace changes. Lock overlapping actions and
workspace switching during a pending operation. Preserve failed drafts, and keep
a successful save visible even if a subsequent overview refresh fails.

No backend, membership, source-grant, credential or retrieval-policy changes are
part of this visual revamp. Use synthetic data for connected-source QA.

### Views and settings

Views are open rows with their actual aggregate period or latest trend value.
Keep graphs, goals, history and private capture available. View editors expose
short choices as native radio groups, with arrow-key navigation; the longer
optional template catalog retains its native select. Loading, failure and an
empty account are distinct states. Capture and view saves lock overlapping
submissions and retain failed drafts.

Profile uses five wrapping, hash-linked destinations: Account, Privacy, AI & API,
Preferences, and Data & sharing. Sections stay mounted so unsaved fields and
one-time API tokens survive navigation. Lock settings navigation and mutations
while a request is pending. Preserve existing scopes, storage/encryption
contracts, export behavior and irreversible-action confirmations. No production
privacy or credential changes are part of visual QA.

Timeline keeps readable open entries, accessible day names and a separate row
for previous/next day controls on small screens. Reminders use a labeled native
checkbox, request notification permission only on explicit enable/test actions,
and remain unavailable in a browser. Use synthetic fixtures for notification,
API key, sharing and account-deletion QA.


## Do's and Don'ts

- Do let one visible sibling own each shared divider.
- Do keep a direct route to writing without AI.
- Don't present derived facts as original notes.
