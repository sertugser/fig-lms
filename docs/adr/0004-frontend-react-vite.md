---
status: proposed
date: 2026-11-28
decision-makers: project team
---

# ADR-0004: Frontend with React 18, Vite and TypeScript, served next to the API

## Context and Problem Statement

ADR-0001 chose React for the user interface. The UI has to support the final side-by-side demo (ten steps, roadmap section 6.4) and the five usability flows FLOW-01..05 of `docs/kpi/usability.md`, which are counted in clicks, steps, pages and fields in both systems. It talks only to the backend's REST API under `/api`, which uses a session cookie and a CSRF token (`XSRF-TOKEN` cookie, `X-XSRF-TOKEN` header).

Which build tool, language and serving set-up should the UI use, so that one command starts it next to the backend and the demo runs without internet?

## Decision Drivers

* Same-origin with the API, so the session cookie and the CSRF token work without CORS.
* Typed API calls: the AI writes most of the code, and type errors should fail the build (as in the backend).
* Few dependencies: every library is one more thing to explain, update and keep offline for the demo.
* The pages must stay simple enough that the flow counts (clicks, pages, fields) are easy to compare with Moodle's.

## Considered Options

* React 18 + Vite + TypeScript, plain CSS, React Router; built to static files and served by nginx, which forwards `/api` to the backend
* Next.js (React with server rendering)
* Server-rendered pages in the backend (Thymeleaf)

## Decision Outcome

Chosen option: "React 18 + Vite + TypeScript", because it is the smallest set-up that keeps ADR-0001's choice and gives a typed, static UI. In development Vite forwards `/api` to the backend (`vite.config.ts`); in Docker an nginx container serves the built files and forwards `/api` to `fig-backend`, so the browser only ever sees one origin. The dependencies are React, React DOM and React Router; there is no UI component library and no state library. The UI decides which buttons to show from `GET /api/course/courses/{shortname}/access`, which lists the caller's capabilities in the course, the way Moodle's pages ask `has_capability()`; the backend still checks every call.

### Consequences

* Good, because the UI cannot do anything the API does not allow: it has no logic of its own beyond showing the API's answers and error messages.
* Good, because `npm run build` type-checks the whole UI (`tsc --noEmit`) before bundling.
* Good, because the Playwright test `frontend/e2e/demo.spec.ts` walks the demo steps in a real browser against the real backend, in CI too.
* Bad, because there is no server rendering: the first page needs JavaScript. For a course system used in a browser this is acceptable.
* Bad, because a second language (TypeScript) sits next to Java, as ADR-0001 already noted.

## Pros and Cons of the Options

### Next.js

* Good, because it has routing and server rendering built in.
* Bad, because it needs a Node server at run time next to the Java backend, and its server-side features would duplicate what the backend already does.

### Server-rendered pages in the backend (Thymeleaf)

* Good, because there is one language and one process.
* Bad, because it goes against ADR-0001 (React), and the UI code would sit inside the modules whose boundaries `ModularityTest` checks.
