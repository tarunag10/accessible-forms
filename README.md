# Accessible Public Forms

Accessible GOV.UK-style public-service form examples for civic and advice workflows.

## Included examples

- Council housing repair request
- Benefits evidence upload
- Freedom Pass issue report
- Social care callback request
- Exam adjustment request

Each example is static and browser-only. The demo renders realistic labels, hints,
required-field error text, fieldsets, legends, and local-only preview buttons without
sending data anywhere.

## Validation and review tools

`src/forms.js` exports `validateFormSpec(spec)`, which checks for:

- missing field IDs or visible labels
- missing error text for required fields
- missing hints on complex fields such as uploads, dates, telephone numbers, addresses, and textareas
- missing fieldset and legend text for grouped radio or checkbox controls
- a form with no fields at all

The repository also includes:

- `assessFormReadiness(form)`: returns a percentage score, pass/review checklist, status, and issues for each form
- `filterForms(forms, { topic, complexity })`: filters static form specs by public-service topic and complexity
- demo filters for topic and complexity, with per-form readiness issues shown in expandable details
- `createFormExport(form)`: returns a reusable JSON form schema, safe filename, and formatted JSON string
- `createRemediationReport(form)`: severity-grouped remediation actions as markdown and plain text
- `createFormImplementationPack(form)`: a copyable implementation pack with QA checks and source notes
- `createLocalActionPack(form, reviewNotes)`: turns readiness issues and local notes into a copyable next-step pack for service owners, reviewers, and developers
- `safeFormFilename(title)`: creates download-safe `.json` filenames from form titles
- `serializeSavedNotes(notes)` and `parseSavedNotes(value)`: localStorage-safe review note helpers
- per-form accessible error summary, `Copy spec`, `Copy remediation report`, `Copy implementation pack`, `Copy local action pack`, `Download JSON`, and local review note controls

The rendered demo also includes a keyboard skip link, a labelled theme toggle, a
mobile menu that closes on Escape, and a print stylesheet that prints the form
patterns without the surrounding controls.

## Demo

Open `index.html` in a browser, or serve the folder locally:

```sh
python3 -m http.server 4173
# then open http://localhost:4173/
```

The repository is intentionally no-backend, keeps user data local to the browser, and
sends nothing over the network. `vercel.json` sets a CSP with `connect-src 'none'`.

## Development

Requires Node 20 or newer (CI uses Node 22).

```sh
npm ci
npm test        # node:test unit + jsdom DOM tests
npm run lint    # syntax checks for source, scripts and evals
npm run check   # static accessibility/markup/asset/CSP checks
npm run eval    # deterministic form-spec and pack evals
npm run build   # verify committed bundle + static checks
npm run verify  # all of the above
```

- `src/forms.js` holds the validation, scoring, export and pack logic.
- `src/theme.js` is the self-contained theme helper.
- `src/app.js` is the browser module that renders the demo and wires the error summary.
- `evals/cases/forms.json` holds the deterministic eval cases.

## Open-source basics

- Code: MIT licence (see `LICENSE`)
- Content/templates: use with attribution under CC BY 4.0 where marked
- Accessibility target: WCAG 2.2 AA — see `ACCESSIBILITY.md`
- Security reports: see `SECURITY.md`
- Community expectations: see `CODE_OF_CONDUCT.md`
- Contributions: start with issues labelled `good first issue`, or `CONTRIBUTING.md`

## Safety note

This project provides information and drafting support, not legal advice. Users should
check deadlines, local rules, and professional advice where needed.
