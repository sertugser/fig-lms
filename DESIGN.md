---
name: Fig LMS
description: "Campus: a soft, rounded, student-centred LMS interface with one colour per course and swappable themes"
colors:
  primary: "#c2410c"
  success: "#1e7a3a"
  warning: "#946200"
  danger: "#c01c3c"
  course-violet: "#6a3fa8"
  course-ocean: "#1b5f9e"
  course-olive: "#55690f"
  course-plum: "#8e2f6b"
  course-teal: "#0f6e6a"
  course-amber: "#8f5200"
  course-raspberry: "#b0274f"
  course-slate: "#45586b"
typography:
  display:
    fontFamily: "Bricolage Grotesque Variable, Trebuchet MS, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Bricolage Grotesque Variable, Trebuchet MS, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.12
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.3
rounded:
  control: "14px"
  inner: "16px"
  card: "24px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
  "16": "64px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "8px 24px"
  card:
    rounded: "{rounded.card}"
    padding: "24px"
---

# Design System: Fig LMS

The default look is coral theme, glass style, light mode (the user's choice, 2026-12-01). Glass is the only design style; the user removed the choice the same day. The source of truth is `frontend/src/theme/`.

## Overview

**Creative North Star: "Campus"**

Warm, lively and student centred. Surfaces are rounded and soft and separate by tint and layered shadow instead of lines. A course keeps its colour everywhere. Progress is drawn in countable marks. Each screen leads with one answer.

**Key Characteristics:**
- Six colour themes plus the user's own colour, and light, dark and system modes, independent of each other.
- Mobile first; on a phone the navigation floats at the bottom.
- No component library; CSS files read semantic tokens only.

## Colors

Three layers: palette (`--p-*`, `--n-*`, status scales; OKLCH steps 50 to 950) → semantic (`--color-*`) → components. Components never read the palette.

### Primary
- The theme's seed (`--color-primary`): actions, links, focus, active navigation. `--color-primary-soft` with `--color-on-primary-soft` for secondary buttons and the active tab.

### Neutral
- `--color-bg`, `--color-surface`, `--color-surface-sunken`, `--color-surface-raised`, `--color-text`, `--color-muted`, `--color-border` (faint), `--color-border-strong` (inputs, 3:1), `--color-track` (progress ground). Neutrals carry a trace of the theme hue.

### Status
- `--color-success`, `--color-warning`, `--color-danger`, each with `-soft`; `--color-pass` and `--color-fail` for grades.

### Courses
- `--course-0..7`, `-soft`, `-on`. Hue is fixed per course in every theme; lightness and chroma follow the mode.

### Named Rules
**The Contrast Contract.** Text 4.5:1 and controls 3:1 in every theme, mode and custom colour; `color.test.ts` enforces it and the generator moves the tone until it holds.

**The Course Colour Rule.** Colour identifies a course and never carries a state on its own.

## Typography

**Display:** Bricolage Grotesque Variable (700, 800). **Body:** Atkinson Hyperlegible Next Variable (400, 700). Both self-hosted.

### Hierarchy
Nine sizes only: `--text-xs` 13, `-sm` 14, `-md` 16, `-lg` 18, `-xl` 22, `-2xl` 28, `-3xl` 36, `-4xl` 48, `-display` 88px. Line heights `--leading-tight` 1.12, `-snug` 1.3, `-body` 1.55. Numbers use tabular figures.

### Named Rules
**The Nine Sizes Rule.** A new size is a change to the scale, not a one-off.

## Layout

One centred column up to 1120px. 4px spacing base. `--pad-card`, `--gap-stack`, `--gap-section` and `--control-height` come from `tokens.css`. Course page: sticky course card beside the assignments from 900px. Assignment and grading: two columns from 980px. New assignment: form with a sticky summary from 1000px. Login: a narrow form column beside the wider video stage from 900px; on large screens (2200 by 1100) the form, its type and its inset grow through tokens on `.login`; at 700px of height or less the form and the stage tighten so the page does not scroll. Navigation moves to the top bar at 760px.

## Elevation & Depth

Three levels: `--shadow-1` resting, `--shadow-2` raised (featured card, hover), `--shadow-3` floating (bottom navigation, sheet, toast). Shadows are layered and tinted from `--color-shadow`, with a top highlight, plus translucent floating surfaces (`--surface-floating`), a soft page wash and a progressive blur under the top bar.

### Named Rules
**The Floating Glass Rule.** Translucency only on floating layers, never behind reading content. Reduced transparency makes them solid.

## Shapes

Card 24px, inner 16px, control 14px; badges, avatars and progress fully round. Nested with padding smaller than the outer radius: inner = outer − padding. Borders only on inputs; tables use faint row rules.

## Components

- **Button:** primary, `secondary`, `quiet`, `small`, `icon-only`; press scales to `--press-scale`; `aria-busy` shows a spinner; at least 44px.
- **Input, Select, Textarea:** control radius, strong border, shadow on hover, focus ring.
- **Segmented (tabs, mode picker):** a radio group on a sunken track.
- **Card and hero:** surface card; a hero is a card on the course tint with the title in the course colour.
- **Badge:** neutral, primary, success, warning, danger; always words.
- **Table:** no frame lines; the submissions list becomes cards on a phone; the grader report scrolls with a fixed first column.
- **Progress:** week ruler (`.is-past`, `.is-now`), grade meter with pass mark, credit load bar.
- **Dialog / Sheet:** native `dialog`; bottom sheet on a phone, panel under the trigger from 760px.
- **Toast:** success feedback, 6s, waits while hovered or focused, dismissible, `role="status"`.
- **Skeleton, Empty, Error:** pulsing pills; a card with a drawing and words.
- **Logo:** the Moodle logo straight on the page, no plate behind it. Dark mode shows `public/moodle-logo-dark.webp`, the same picture with the dark cap repainted light and the orange untouched.
- **Login stage:** a full-height panel beside the form with the HTML slogan "Your campus, in your colour." (second line in `--stage-video-accent`) above the user's device-mockup video, one per colour theme (`public/showcase/<theme>.mp4`; a custom colour shows the nearest preset, `stage-video.ts`). The panel takes each video's own top and bottom colours (`[data-video]` blocks in `tokens.css`, fixed, not themed). 30s, muted, looping, with no way to stop it (the user's choice; the video ignores the pointer). A still picture under reduced motion, the only way to be without the movement; nothing loads under 900px. A new video is converted with `docs/design-audit/tools/web-video.js <source> <theme> 30 1440 29` and its edge colours re-measured.

### Motion
`--dur-instant` 80, `-fast` 150, `-base` 220, `-slow` 340ms; `--ease-out`, `--ease-in-out`, `--ease-drawer`. Travel, stagger and press scale are tokens too. Reduced motion removes travel, scale and the theme transition. Tables, lists and keyboard actions get no decorative motion. The login slogan is the one entrance moment: its words come in one after another once (`--dur-hero`, `--dur-hero-lead`, `--dur-hero-step`, `--hero-rise`, `--hero-blur`); Reduced motion fades them together.

## Do's and Don'ts

### Do:
- **Do** use semantic tokens only; `tokens.test.ts` fails on literal colours, radii, shadows, durations and font sizes.
- **Do** keep existing copy, labels, test ids and roles.
- **Do** write state in words beside any colour.

### Don't:
- **Don't** use purple-blue gradients, emoji icons, stat-card dashboards, rows of identical cards or Inter.
- **Don't** put eyebrow labels above headings or accent bars on one side of a rounded box.
- **Don't** show term time as course completion.
- **Don't** add Three.js, WebGL or agency and landing-page styling.
