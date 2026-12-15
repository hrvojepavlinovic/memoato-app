---
name: Memoato website
colors:
  primary: "#344bd8"
  paper: "#f8f9ff"
  ink: "#161c3b"
  panel: "#ffffff"
  muted: "#525974"
  selection: "#e9eaff"
  lemon: "#ffdc61"
typography:
  display:
    fontFamily: "Bricolage, sans-serif"
    fontSize: "clamp(3.35rem, 6.6vw, 6rem)"
    fontWeight: 720
    lineHeight: 0.99
    letterSpacing: "-0.04em"
  body:
    fontFamily: "DM Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
rounded:
  action: "12px"
spacing:
  sm: "8px"
  md: "16px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.panel}"
    rounded: "{rounded.action}"
---

# Memoato website

## Overview

Keep the blue speech bubble, white handwritten m and yellow glint together. A travel journal gives the example a place
and a date. Keep the writing surfaces quiet so real notes remain easy to scan.

## Colors

Use deep ink for text, blue for actions and pale lavender for selections.
Use yellow as a hand-drawn highlight against cool paper.

## Typography

Use self-hosted Bricolage for the name and short headings. DM Sans carries
controls, explanations and the original words in each note.

## Layout

Within a centered frame (1190px), set the promise and illustration side by
side. On mobile put both start actions above the illustration.

## Elevation & Depth

A subtle shadow lifts the tilted print and its reply from the page. A strip
of paper tape holds the print. Keep ordinary text, examples and lists flat.

## Shapes

Reserve rounded corners for foreground controls and interactive surfaces.
Keep shared navigation targets at least 44px tall.

## Components

The primary button copies the same public prompt on both surfaces. A separate
control reveals the text for manual selection. Copy success gives a specific
next step. It never indicates the client has connected.

The header links to examples, setup, privacy, help and the web app. Use a
native mobile disclosure below 840px with Escape and outside-click dismissal.
The example answer opens to the original, dated note. The topic switcher
changes the example without reading the visitor's account. Keep direct access
to manual setup and to the web app. The separate Context pilot is for a
single owner.

Informational pages use a compact, flat introduction and a centered reading
column (760px). The title is at most 4rem, followed by publication metadata when
relevant and a short deck. Content follows immediately; decorative grids,
circles, repeated margin branding and oversized hero spacing are removed. The
journal index expands to 1180px and lists dated entries in open horizontal rows,
stacking dates over titles on mobile. Original article text and URLs are kept.
Help exposes native topic anchors before its instructions. Header and footer
reuse the official Primer Octicons GitHub mark within its original viewBox.

## Do's and Don'ts

- Do preserve original sources and state the actual scope of the Context pilot.
- Do label examples and preserve article text, URLs and policy commitments.
- Don't invent product proof or present an example as a real account.
- Don't place two separators at the same section boundary.

The Vis print supplies the default social image (1200×630). Its source
description lives in `scripts/vis.webp.json`. Earlier journal images and
older social URLs remain available.

The page body grows with its content so the sticky header stays at the viewport
edge. Shared icon controls and footer actions have 44px targets. Focus rings,
selection, reduced-motion behavior and footer text contrast are explicit.
Headings and primary actions may wrap at enlarged text sizes instead of hiding
content behind the landing container’s overflow clipping.
