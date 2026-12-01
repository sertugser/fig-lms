# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students** (`student`): enrol in courses, hand in assignments, read their grades and follow a term-by-term study plan. They arrive between classes, often on a phone, to answer one question: what is due, what did I get, what comes next.
- **Teachers** (`editingteacher`): create assignments, read what was handed in, grade it and read the whole class's grades. They work in longer sittings, mostly on a laptop, and repeat the same action for many students.
- **Admins** (`manager`): every course is open to them. The new interface has no screens of its own for administration.

Mobile first (confirmed for the "Campus" direction); desktop must stay equally capable.

## Product Purpose

Fig LMS is a modernization of selected Moodle subsystems (identity and access, courses and enrolment, advising, assignments, grading, files, and a new study planner). It runs next to Moodle 5.3.1 and has to behave like it for preserved rules, fix two documented Moodle bugs (MDL-87490, MDL-85503) and add a study planner Moodle does not have. The interface is successful when a student or teacher finishes the same task faster and with less doubt than in Moodle, on any screen size.

## Positioning

The same courses, users and grades as the Moodle site, with the same rules, in an interface built around the student's next action. The study planner is the one thing Moodle does not offer.

## Operating Context

- Flows: log in; my courses; course catalogue; course page and enrolment options; hand in an assignment (draft, submit, attempts, late work); grade a submission; grade reports for student and teacher; study plan.
- Demonstrated side by side with Moodle (`./demo.sh`); data is reset with `./reset.sh`.
- The frontend is React 18, Vite and TypeScript with React Router 6 and no component library, served by nginx with `default-src 'self'`, talking only to `/api` on the same origin.

## Capabilities and Constraints

- The interface has no rules of its own: it shows what the API answers, including error codes, and the backend checks every call.
- Design work does not change the backend, the API calls, data fetching, state handling, routes, form submission or authorization. Adding a route or a dependency is asked about first.
- Features and states are never removed for the sake of design.
- Browser tests (`frontend/e2e/demo.spec.ts`) rely on labels, button names, link names, test ids and the `status` and `alert` roles.
- Interface text is English. There is no Turkish translation and no language switch.
- No calendar, profile, settings, announcement or advisor-approval screens exist, although advisor approval exists in the API.
- The backend stores no appearance preference.

## Brand Commitments

- Direction, binding: **"Campus" (Kampüs)** — student centred, warm and lively, one colour per course, progress made visible, mobile first, illustrations for empty states, a bold heading face with a very readable body face.
- Logo: the Moodle logo supplied by the user (`frontend/public/moodle-logo.webp`), with no separate wordmark; dark mode uses a copy with the cap repainted light, the orange unchanged. Moodle is a registered trademark; its rules must be checked before the interface is published or shipped.
- Default theme: light, coral orange. Other colour themes and a dark mode are the user's choice inside the interface.
- Current round (2026-12-01), binding: a refinement that **renews the look**. Structure, content, copy and behaviour stay; the angular, bordered, boxed look does not. The target is rounded, soft, layered with shadows, lively and memorable.
- Ruled out by the user: purple-blue gradients, emoji as icons, stat-card dashboards, rows of identical cards, Inter, glass on reading content, a green default theme, anything from the design that existed before 2026-12-01, Three.js, WebGL, globes, dither, lasers, and agency, portfolio or landing-page style packs.

## Evidence on Hand

- Real sample data from `infra/sample-data` (users `student1`–`student5`, `teacher1`, `teacher2`, `admin`, courses with assignments and grades).
- Hand-drawn SVG illustrations and icons in `frontend/src/art.tsx`.
- No testimonials, usage figures, photographs or press exist, and none may be invented. The interface shows only data the API returns.

## Product Principles

1. Lead with the answer: each screen answers one question first.
2. Behave like Moodle where the rule is preserved; be plainer than Moodle in how it is shown.
3. A course is recognisable by its colour everywhere it appears.
4. Never show a number or a state the data does not support.
5. Reading content stays calm; character lives in colour, progress and a few earned moments.

## Accessibility & Inclusion

WCAG 2.2 AA for every theme and mode: text and UI contrast, visible focus, keyboard operation, touch targets of at least 44px, `prefers-reduced-motion`, and state never carried by colour alone.
