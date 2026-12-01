# Style lock — Fig LMS "Campus", refinement 2

Established 2026-12-01 (second round, user brief: the look is renewed, the structure and copy stay). Supersedes the first lock of the same day, which was angular, bordered and light only.

## Direction
Warm, lively, student centred. Rounded and soft: surfaces separate by layered shadow and tint, not by lines. One colour per course on every screen. Mobile first.

## Palette
- Source of truth: `frontend/src/theme/color.ts` (OKLCH scales 50–950) and the generated `frontend/src/theme/palettes.css`.
- Presets: coral (default, the user's `#c2410c`), violet, blue, green, rose, ink; plus a custom seed.
- Modes: light (default), dark, system. Styles: glass (default since 2026-12-01, the user's choice), soft, plain.
- Layers: palette → semantic `--color-*` → components. Components never read the palette.
- Course colours are their own group (`--course-0..7`, `-soft`) with fixed hues; only lightness and chroma follow the mode and theme.
- Contrast contract (AA) is enforced by `frontend/src/theme/color.test.ts` for every preset, mode and a set of hostile custom seeds.

## Typography
Bricolage Grotesque Variable (display, 700–800) and Atkinson Hyperlegible Next Variable (body, 400 and 700). Nine steps: 13, 14, 16, 18, 22, 28, 36, 48, 88px. Line heights 1.1, 1.3, 1.55. Tabular numerals for numbers.

## Shape
Soft: card 20px, inner 14px, control 12px, badges, avatars and progress full round. Nested with padding smaller than the outer radius: inner = outer − padding. Plain: 12 / 10 / 8. Glass: 24 / 16 / 14.

## Shadow
Three layered levels tinted from the theme: resting, raised, floating. Plain uses a faint ring and one small shadow.

## Spacing and density
4px base. Semantic spacing (`--pad-card`, `--gap-stack`, `--gap-section`, `--control-height`) changes with the style; the smallest control height is 44px.

## Motion
80 / 140 / 200 / 300ms, ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. Press scale 0.97. Soft and glass move 8px; plain does not travel. Reduced motion: no travel, no scale, no theme transition.

## Voice
Plain, warm, direct English. Existing copy is kept word for word.

## Do not
Purple-blue gradients, emoji icons, stat-card dashboards, rows of identical cards, Inter, glass on reading content or outside the glass style, one-sided accent borders on rounded boxes, eyebrow labels above headings, decorative motion on tables and lists, Three.js or WebGL, agency or landing-page styling.

## Chosen layouts (variants in `docs/design-audit/variants/`)
- Dashboard B: date card beside the heading, each course a tinted band with its week progress in an inner card.
- Course B: course card (name, teacher, term, progress, actions) as a sticky column on wide screens, assignments beside it; stacked on a phone.
- Grading A: submission on the left, sticky grade card on the right; stacked on a phone.
