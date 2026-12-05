---
name: Taskflow
description: Uang dan tugas, satu tempat. Personal cashflow and tasks in a dark Rupiah-banknote world.
colors:
  ink: "#0d1113"
  ink-rail: "#0a0e10"
  ink-panel: "#11171a"
  ink-raised: "#141b1e"
  hairline: "#263034"
  paper-cream: "#e8e4d8"
  paper-bright: "#f4f1ea"
  muted: "#868a84"
  muted-soft: "#7e847d"
  intaglio-blue: "#6f9bd8"
  intaglio-blue-light: "#b5cdf0"
  income-green: "#5cb98a"
  expense-red: "#e0675d"
  warn-amber: "#d9a54a"
  denom-100k: "#c8463f"
  denom-50k: "#3f6fb5"
  denom-20k: "#3e9a6a"
  denom-10k: "#8a5bb8"
  denom-5k: "#9b6b3a"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  figure:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "3.625rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  heading:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "8px"
  md: "12px"
  note: "14px"
  lg: "16px"
  panel: "24px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.paper-cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.paper-bright}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "#d4cfc2"
    rounded: "{rounded.md}"
    padding: "10px 14px"
  input:
    backgroundColor: "{colors.ink-rail}"
    textColor: "{colors.paper-bright}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  panel:
    backgroundColor: "{colors.ink-panel}"
    rounded: "{rounded.panel}"
    padding: "24px"
  segmented-on:
    backgroundColor: "{colors.paper-cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
---

# Design System: Taskflow

## Overview

**Creative North Star: "Uang Kertas"**

Taskflow reads like printed Rupiah seen at night. The ground is near-black ink, text is the cream of banknote paper, and the one ornament is a fine intaglio guilloche rosette, the engraved line pattern behind a note's numerals. Each account wears a denomination hue (100k red, 50k blue, 20k green, 10k purple, 5k brown), so an account is recognised by colour before its name is read.

The surfaces are Operate surfaces: the owner checks what came in from the iPhone Shortcut, fixes an entry, and moves on. Expression lives in a few precise places (the total-assets panel, the wallet notes, the login note). Everything else is quiet, ruled, and tabular.

**Key Characteristics:**
- Dark only, ink ground with slightly lifted panels and hairline rules.
- Cream is the single action colour; intaglio blue is reserved for focus, selection and links.
- Money is always tabular figures, income green and expense red, never decorative.
- The guilloche appears once per view at most, behind the number that matters.
- Interface language is Indonesian; currency is IDR with "Rp" and dot thousands.

## Colors

### Primary
- **Paper Cream** carries primary actions (filled buttons, active segment, active nav pill) and the main reading text. It is the only filled-button colour.

### Secondary
- **Intaglio Blue** marks focus rings, selected states, today's outline in calendars, and text links (in its light tint). It never fills a primary button.

### Tertiary
- **Income Green**, **Expense Red** and **Warn Amber** are semantic only: money in, money out or over-limit, and needs-attention (budget at 80%, entries to tidy). They are never used for decoration.
- **Denomination hues** identify accounts and projects by list order. They tint the wallet notes and the per-account chart, and colour project dots.

### Neutral
- **Ink** is the page ground, **Ink Rail** the sidebar, input wells and segmented tracks, **Ink Panel** the content panels, **Ink Raised** dialogs.
- **Muted** is secondary text; **Muted Soft** is the faintest text allowed and still clears 4.5:1 on every ink surface.

**The One Cream Rule.** A view has one filled cream action in reach at a time; everything else is ghost or text.

**The Semantic Money Rule.** Green and red mean money in and out. A chart, badge or bar that is not about money does not borrow them.

## Typography

**Font:** Archivo (variable, with a width axis), loaded from Google Fonts with `wdth 62..125`.

**Character:** one family doing every job. Headings are stretched slightly wider (font-stretch 108–115%) for a printed, engraved feel; body stays at normal width.

### Hierarchy
- **Display** (700, 28px mobile / 36px desktop, stretched 112%): page titles ("Cashflow", "Rencana", "Laporan").
- **Figure** (700, 40px mobile / 58px desktop, stretched 108%, tabular): the total-assets number only.
- **Heading** (600, 16px): panel and section titles.
- **Body** (400, 14px): rows, form labels, descriptions.
- **Meta** (400, 12px, Muted): dates, sub-lines, hints. Nothing functional goes below 11px.

**The Tabular Rule.** Every amount, count, percentage and date in a list uses tabular numerals so columns line up.

## Layout

A 248px sticky left rail on desktop; a top bar plus a five-tab bottom bar on phones (Hari ini, Proyek, Uang in the centre, Rencana, Laporan; Statistik and Aktivitas as top-bar icons). Content is capped at 1280px with 16px gutters on phones and 32–40px on desktop. Pages are a header, then panels in a single column on phones and a two-column grid from `lg` up. Lists are hairline-ruled rows, grouped by day with sticky day headers. Dialogs become bottom sheets on phones.

## Elevation & Depth

Depth comes from tone, not shadow: Ink, then Ink Panel, then Ink Raised for dialogs. Only floating things (dialogs, menus, the mobile add button) carry a soft offset shadow (`0 24px 60px -12px rgba(0,0,0,.75)`). Hover lifts a wallet note by 2px.

**The Tone-Not-Shadow Rule.** Panels never cast shadows; if something needs to stand out, it moves one ink step lighter.

## Shapes

Gently rounded throughout: 12px for buttons and inputs, 14px for wallet notes (2.15:1, the proportion of a banknote), 16px for list containers and dialogs, 24px for large panels. Pills only for avatars, dots and switches. No nested cards: inside a panel, structure is rules and spacing.

## Components

### Buttons
- **Primary:** Paper Cream fill, Ink text, 600 weight, 12px radius; hover brightens to Paper Bright, active dims.
- **Ghost:** transparent with a hairline border, light text; hover adds a 6% white wash.
- **Danger:** Expense Red at 10% fill with a 30% border and a pale red label; used only for destructive confirms.

### Inputs / Fields
Ink Rail well, hairline border, 12px radius. Focus turns the border Intaglio Blue with a soft 3px blue ring. Money inputs carry a fixed "Rp" prefix and format with dots as you type.

### Cards / Containers
Large panels (Ink Panel, 24px radius, hairline border) hold one subject each. Empty states inside a panel are a sentence, not another box.

### Navigation
Grouped rail (Uang, Kerja) with a cream pill for the current page. On phones the bottom bar emphasises the centre Uang tab.

### Wallet Note (signature)
Each account is a 2.15:1 note tinted with its denomination hue, a guilloche in the corner, the account name in small caps and the balance in tabular figures. Tapping a note filters the whole Cashflow page to that account; the others dim.

### Segmented Control
Ink Rail track, cream active segment. Used for ranges (7H/30H/90H/180H), entry type (Keluar/Masuk/Transfer) and dialog tabs.

## Do's and Don'ts

### Do:
- **Do** keep every amount in tabular figures with "Rp" and dot separators.
- **Do** give each account its denomination hue everywhere it appears (note, chart series, avatar tint).
- **Do** write UI copy in Indonesian, short and direct; errors say what went wrong and what to do next.
- **Do** keep muted text at Muted Soft or brighter so it clears 4.5:1.

### Don't:
- **Don't** add a second filled accent colour or gradient text.
- **Don't** put cards inside cards; use rules and spacing.
- **Don't** use unicode glyphs or emoji as icons in the UI; draw them as 1.75-stroke SVG.
- **Don't** use green or red for anything that is not money in or out.
- **Don't** add light mode; the product is dark only by the owner's choice.
