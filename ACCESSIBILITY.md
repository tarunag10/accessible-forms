# Accessibility Statement

This project aims to meet [WCAG 2.2 level AA](https://www.w3.org/TR/WCAG22/). The current
build uses semantic HTML landmarks, visible focus styles, labelled controls, hints,
fieldsets and legends for grouped choices, a keyboard skip link, an error summary that
receives focus and links to each invalid field, and responsive and print layouts.

## What the build does

- **Keyboard**: every control is reachable in order, the skip link moves focus to the
  form examples, the mobile menu toggles with `aria-expanded` and closes on Escape, and
  the error summary takes focus after an invalid submit.
- **Screen readers**: labels and hints are linked with `aria-describedby`, errors toggle
  `aria-invalid` and are announced through a polite live region, and named regions carry
  a role so their `aria-label` is honoured.
- **Contrast and zoom**: light and dark themes both use high-contrast tokens, and the
  layout reflows at 320 CSS pixels without horizontal scrolling.
- **Motion**: transitions are disabled under `prefers-reduced-motion`.
- **Print**: a print stylesheet removes navigation, filters, export buttons and review
  chrome, leaving the form patterns.
- **No forced account or upload**: the examples are local-only; nothing is submitted or
  transmitted.

## Known gaps

- This demo is a pattern showcase, not an audited public service. Real deployments must
  run their own audit (for example with a screen reader and a keyboard-only pass),
  publish their own accessibility statement, and test any integration they add.
- Automated checks in `npm run check` catch markup and ARIA mistakes, but they cannot
  judge reading order, plain-language quality, or whether a given error message helps a
  person recover.

Known gaps should be filed as issues with the label `accessibility`.

## Feedback

Open an issue at <https://github.com/tarunag10/accessible-forms/issues> (see
`CONTRIBUTING.md`). Please do not include real personal data in a report.
