# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- `src/app.js` is a real ES module again instead of a pre-built bundle that inlined the
  whole of `forms.js` and `theme.js` and imported an out-of-repo `../../shared/theme`
  module; `src/theme.js` is now self-contained so a standalone clone renders correctly.
- Pages render on first load: the app mounts all five example forms, three guidance
  cards and the linter rows without needing a filter change.
- Saved review notes no longer crash on blocked `localStorage` (private browsing,
  storage policy); reads and writes both fall back to in-memory state.
- Copy actions fall back to `execCommand` and report "Copy failed" with a spoken
  message when no clipboard API is available, instead of claiming success.
- JSON downloads attach the anchor to the document before clicking and revoke the blob
  URL after a tick; unsupported browsers get "Download unavailable" instead of a crash.
- Downloads and the copy fallback no longer use inline `style` attributes, so the
  Content-Security-Policy cannot strip them.
- Mobile header no longer overridden at ≤880px: brand, menu button and theme toggle sit
  on one row with the nav below, and the theme toggle is a labelled 44px pill rather
  than a clipped icon-only circle.
- Skip link and in-page anchor links move focus to the target (`#tool` has
  `tabindex="-1"`), not just the scroll position; the mobile menu closes on link
  click and on Escape, returning focus to the menu button.
- `aria-label` on role-less `<div>`s given roles (`role="img"`, `role="group"`,
  `role="region"`), and the linter/guidance regions are labelled by real headings.
- `validateFormSpec` reports an empty form as invalid and `assessFormReadiness` scores
  a form with no fields at 0% instead of 100%.
- `createFormExport` fills defaults for missing title/description/topic/complexity so
  the exported JSON and the returned spec object match and contain no `undefined`.
- Remediation items now flag a missing field `type`, which the readiness checks did not
  cover.
- Truncated MIT licence restored to the full text, including the warranty disclaimer.

### Added

- Accessible error-summary wiring: required-field errors render hidden, are revealed on
  submit, linked field-by-field, focused for screen readers, and cleared on re-submit.
- Print stylesheet that hides navigation, filters, linter, export buttons and details so
  only the form patterns print, with an `@page` margin.
- `robots.txt`, `sitemap.xml`, canonical link, Open Graph metadata and schema.org
  `WebApplication` JSON-LD.
- CSP and security headers in `vercel.json` (`script-src 'self'`, `connect-src 'none'`,
  `frame-ancestors 'none'`, `X-Frame-Options`, `Permissions-Policy`).
- Deterministic golden form-spec evals (`evals/run-evals.mjs` + `evals/cases/forms.json`)
  covering scoring, issue text, safe filenames, export shape and pack contents.
- Static checks for duplicate ids, label/control association, dangling ARIA references
  and in-page anchors, role-less `aria-label`s, CSP-unsafe markup, missing modules,
  network calls, missing assets and the "not legal advice" disclaimer.
- CI runs the full `test`, `lint`, `check`, `eval`, and `build` gate.
- `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, Dependabot config, PR template,
  bug-report and feature-request issue templates, and README development commands.

## [0.1.0] - 2026-09-26

### Added

- Initial browser-only accessible form showcase: five public-service form examples,
  readiness scoring, the accessibility linter, JSON spec export, remediation reports,
  implementation packs, local action packs and saved review notes.
