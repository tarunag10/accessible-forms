# Contributing

Thanks for helping make public-service tools easier to use.

## Development setup

Requires Node 20 or newer (CI uses Node 22).

```sh
npm ci
npm run verify
```

`npm run verify` runs the same gate as CI: `npm test`, `npm run lint`,
`npm run check`, `npm run eval`, and `npm run build`.

If you change scoring, validation messages, exported filenames, or pack contents
on purpose, update the matching cases in `evals/cases/forms.json` and explain why
in the pull request.

## Good contributions

- Improve plain-English copy.
- Add tested templates or directory entries with official sources.
- Fix accessibility issues with keyboard, screen reader, colour contrast, or layout.
- Keep tools no-backend unless a separate privacy review is opened.

## Pull request checklist

- Run `npm run verify`.
- Check keyboard-only navigation, including the skip link.
- Avoid collecting personal data, and never commit real personal data or secrets.
- Update `CHANGELOG.md` under `[Unreleased]`.
- Follow `CODE_OF_CONDUCT.md`, and report vulnerabilities per `SECURITY.md`.
