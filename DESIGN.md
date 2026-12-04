---
name: Last Words
description: Quiet archival stationery and botanical keepsake system for sealed letters and periodic check-ins.
colors:
  paper-ivory: "#FBF8F1"
  paper-sheet: "#FFFDF8"
  paper-linen: "#F3EDE0"
  paper-sepia-hairline: "#DDD4C2"
  ink-charcoal: "#1F2421"
  ink-olive-slate: "#50564D"
  ink-moss-muted: "#5D6256"
  botanical-forest: "#274E3B"
  botanical-mist: "#EAF1EC"
  antique-brass: "#946628"
  brass-parchment: "#F7EFE1"
  ochre-warning: "#9B5A18"
  wax-carmine: "#98352E"
  study-charcoal: "#171614"
  study-folio: "#211F1C"
  parchment-cream: "#F2ECE1"
  botanical-sage: "#6BA888"
typography:
  display:
    fontFamily: "Georgia, serif"
    fontSize: "52px"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0em"
  headline:
    fontFamily: "Georgia, serif"
    fontSize: "27px"
    fontWeight: 600
    lineHeight: 1.18
  title:
    fontFamily: "Georgia, serif"
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1.28
  body:
    fontFamily: "System / sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "System / sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.35
rounded:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "22px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "14px"
  lg: "20px"
  xl: "28px"
  xxl: "40px"
components:
  button-pulse:
    backgroundColor: "{colors.botanical-forest}"
    textColor: "{colors.paper-ivory}"
    rounded: "{rounded.lg}"
    padding: "14px 16px"
    height: "68px"
  card-envelope:
    backgroundColor: "{colors.paper-sheet}"
    rounded: "{rounded.lg}"
    padding: "16px 18px"
  input-stationery:
    backgroundColor: "{colors.paper-sheet}"
    textColor: "{colors.ink-charcoal}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "48px"
---

# Design System: Last Words

## Overview

**Creative North Star: "Quiet Stewardship"**

Last Words replaces cold vault-security UI tropes with the composure of archival cotton paper, hand-stamped brass wax seals, and unhurried botanical stationery. Every interaction — from renewing your periodic Life Pulse to sealing an end-of-life letter for a loved one — feels private, comforting, and legible at a glance without anxiety-inducing alarms, countdown sirens, or technical intimidation.

Warm Ivory Light (`#FBF8F1`) serves as the primary daylight experience, paired with an optional Evening Study dark palette (`#171614` warm charcoal blotter and `#F2ECE1` parchment ink) selectable in Safeguards or synced to the OS. Both appearances uphold clean typographic contrast, strict privacy for sealed envelope contents, and touch-friendly native controls across iOS, Android, and Web.

**Key Characteristics:**
- Warm ivory/linen cotton ground with crisp hairline sepia borders (`#DDD4C2`)
- Editorial `Georgia` / platform `serif` display numerals, titles, and long-form letter stationery paired with clean system sans-serif UI controls
- Reassuring Botanical Forest primary actions (`#274E3B`) complemented by Antique Brass (`#946628`) wax-seal accents
- Tactile envelope geometry that keeps sensitive letter body copy strictly concealed until intentionally opened

## Colors

Warm organic paper grounds carry deep charcoal ink, anchored by botanical forest greens for calm confirmation and antique brass for sealed status markers.

### Primary
- **Botanical Forest** (`#274E3B` light / `#6BA888` dark): Primary pulse confirmation button (`LifePulseButton`), active tab state, selected cadence indicators, and active/protected status markers. Paired with `#FBF8F1` `onPrimary` ink (`#111C16` on dark sage) for guaranteed contrast.
- **Botanical Mist** (`#EAF1EC` light / `#1E2D24` dark): Quiet tinted badge fills, encryption assurance banners, and biometric retry controls.

### Secondary
- **Antique Brass** (`#946628` light / `#D2A765` dark): Wax seal emblem fills (`WaxSealMark`), progress arc end-cap marker on the timepiece dial, and sealed envelope lock indicators.
- **Brass Parchment** (`#F7EFE1` light / `#2D2519` dark): Sealed status badge surface and subtle envelope seal highlights.

### Neutral
- **Paper Ivory** (`#FBF8F1` light / `#171614` dark): Application canvas background (`colors.background`).
- **Paper Sheet** (`#FFFDF8` light / `#211F1C` dark): Elevated stationery cards, modal surfaces, and letter writing sheets (`colors.surface`).
- **Paper Linen** (`#F3EDE0` light / `#2B2823` dark): Recessed containers, segmented tab wells, and architectural envelope flap fills (`colors.surfaceRaised`).
- **Sepia Hairline** (`#DDD4C2` light / `#3D3830` dark): Primary structural card strokes (`colors.border`).
- **Charcoal Ink** (`#1F2421` light / `#F2ECE1` dark): Headings, recipient titles, timepiece day numerals, and letter body prose (`colors.text`).
- **Olive-Slate Ink** (`#50564D` light / `#C2BBAA` dark): Descriptions, email addresses, and secondary metadata (`colors.textMuted`).
- **Moss Muted Ink** (`#5D6256` light / `#9F9888` dark): Supporting timestamps, character counts, and inactive tab labels, tuned to preserve >= 4.5:1 AA legibility across surfaces (`colors.textSubtle`).

### Named Rules
**The Concealed Seal Rule.** Sealed letters never expose body copy snippets on list cards or dashboard summaries; sensitivity is preserved behind the envelope seam (`VaultMessageCard`) until opened on the detail reader screen.

## Typography

**Display & Stationery Font:** `Georgia` (iOS / Web) · `serif` (Android) (`Fonts.serif`)
**UI & Metadata Font:** `System` / platform sans-serif (`Fonts.sans`)
**Tabular Precision Font:** `Menlo` / platform monospace (`Fonts.mono`)

**Character:** Serif headings and letter prose lend personal warmth and archival gravity to written notes, while neutral sans-serif UI controls keep forms, cadence selectors, and verification settings crisp and fast to scan.

### Hierarchy
- **Display** (`400`, `52px`, `lineHeight: 56px`): Days remaining counter inside `RadialCountdown` with tabular numerals.
- **Headline** (`600`, `25–27px`, `lineHeight: 30–32px`): Top screen mastheads (`Last Words`, `Sealed Letters`, `Safeguards`).
- **Title** (`600`, `17–21px`, `lineHeight: 24px`): Sheet section headings, recipient headings (`To Alice Walker`), and letter subjects.
- **Body / Stationery Prose** (`400`, `16.5px`, `lineHeight: 26–27px`): Long-form letter composer and reader content (`serif`).
- **UI Body & Label** (`500–600`, `12.5–14.5px`): Form labels, cadence chips (`7d`, `30d`, `90d`, `365d`), timestamps, and status pills (`sans`).

## Layout

Mobile views use a 20px outer horizontal padding with 16px vertical gap rhythm and generous bottom inset (`112px`) to clear bottom tab navigation. On the primary Pulse dashboard, all viewports use a serene single-column centered focus measure (`maxWidth: 500px`) keeping the timepiece dial, next check-in due date, and confirmation action unmistakable. Vault constrains to `840px`, and Letter Composer/Reader/Safeguards center cleanly inside `720–800px` reading measures.

## Elevation & Depth

Surfaces establish hierarchy through clean paper tonal stepping (`background` -> `surface` / `surfaceRaised`) anchored by crisp 1px borders (`colors.border`) and subtle warm paper ambient shadow (`paperShadow`).

### Shadow Vocabulary
- **paperLight** (`0 1px 2px rgba(31, 36, 33, 0.04), 0 8px 24px rgba(105, 89, 63, 0.06)` web / warm `#4A3F2E` elevation `2` native): Soft ambient lift applied to top-level stationery sheets and envelope cards.
- **paperDark** (`0 2px 12px rgba(0, 0, 0, 0.35)` web / elevation `3` native): Gentle separation against the warm charcoal study ground.

### Named Rules
**The Flat Sheet Rule.** Avoid nesting bordered cards inside bordered cards; use hairline dividers (`StyleSheet.hairlineWidth`), whitespace, and soft surface shifts instead.

## Shapes

Stationery containers pair generous approachable corners (`16px–20px` for envelopes and sheets, `12px` for inputs and buttons, `999px` for status pills and desktop floating tab dock) with crisp `1px` hairline borders and bespoke inline SVG craft marks (`WaxSealMark`, `EnvelopeFlapSeam`, `BotanicalCrest`).

## Components

### Buttons
- **Life Pulse Action (`LifePulseButton`):** Full-width `16px`-radius botanical forest button (`minHeight: 68px`) featuring a left scalloped `WaxSealMark`, breathing translucent halo, serif label (`"I’m Here · Confirm Pulse"`), and Face ID / Fingerprint / checkmark trailing indicator.
- **Primary Form Action:** `14px`-radius filled button (`minHeight: 52–54px`, `colors.primary` with `colors.onPrimary` text).
- **Destructive Action:** Soft carmine-tinted (`colors.dangerSurface`, `colors.dangerBorder`, `colors.danger` ink) secondary action button paired with `ConfirmModal` confirmation.

### Chips & Selectors
- **Cadence Chips (`7d`, `30d`, `90d`, `180d`, `365d`):** Equal-width horizontal pill/rounded rectangles (`minHeight: 44px`, `12px` radius) shifting from warm linen to botanical mist with `colors.primary` stroke when selected.
- **Relationship Tags:** Wrap-friendly `999px` pill tags (`Family`, `Partner`, `Legal`, `Financial`, `Friend`, `Personal`) shifting to antique brass parchment when selected.

### Envelopes & Cards (`VaultMessageCard`)
- **Structure:** `16px` radius paper envelope crowned with a 26px `EnvelopeFlapSeam` V-fold tint, recipient serif heading, right-hand `WaxSealMark`, seal status pill, optional relationship tag, Email/delay rule footer, and >= 44×44px edit/delete icon buttons.

### Inputs & Composer (`LetterComposerForm`)
- **Stationery Sheet:** Borderless/hairline subject line above an unhurried `220px+` min-height serif letter field, live word + character counter (`5,000` limit), and `48px`-tall sans-serif inputs for recipient details.

### Navigation
- **Bottom Tab Bar:** Clean three-destination bar (`Pulse`, `Letters`, `Safeguards`) with crisp fill/outline Ionicons toggling; rendered full-width with hairline top border on handheld devices and as a `440px` centered pill dock on wide screens.

## Do's and Don'ts

### Do:
- **Do** keep sensitive sealed letter content hidden in Vault cards and Pulse previews until the user opens the letter detail route.
- **Do** meet minimum `44pt` / `48dp` interactive touch dimensions across every button, icon action, search clear button, and cadence chip.
- **Do** use semantic foreground tokens (`colors.onPrimary`, `colors.onDanger`) so text remains legible in both Warm Ivory Light and Evening Study Dark modes.
- **Do** frame Email as the single verified production dispatch channel.

### Don't:
- **Don't** place small uppercase eyebrow/kicker labels above headings.
- **Don't** add left-edge colored stripe bars (`borderLeftWidth`) on cards or banners.
- **Don't** nest bordered cards inside other bordered cards.
- **Don't** use raw emoji symbols in place of `Ionicons` or the `ArchivalMarks` SVG set, or re-introduce dark cyber blue-black `#080C14` / neon cyan accents.
