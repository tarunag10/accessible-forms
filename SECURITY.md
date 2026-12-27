# Security Policy

## Scope

`accessible-forms` is a static, browser-only site. Form rendering, validation and the
export helpers all run locally; there is no backend, database, account system, analytics,
or third-party script. In scope:

- Cross-site scripting through form specs, saved review notes, file names, or rendered
  error messages (`innerHTML`, template injection).
- A Content-Security-Policy or security-header regression in `vercel.json`.
- Review notes or form input leaking anywhere off the device (network calls, beacons,
  third-party requests).
- Unsafe download or clipboard handling (unrevoked blob URLs, path characters in
  generated filenames).
- Dependency vulnerabilities in the dev/test toolchain (`jsdom`).

Out of scope: missing form fields in a mirrored real-world service, and the accuracy of
a third-party guidance link. Those are ordinary bugs — please open an issue.

## Reporting a vulnerability

Open a GitHub issue at <https://github.com/tarunag10/accessible-forms/issues> with:

- a short description and reproduction steps,
- the browser and version (if the issue is UI related),
- any suggested fix.

Do not paste real personal, housing, benefits, health, or education data into a public
report; use synthetic values. Please allow a reasonable period for a fix before public
disclosure.

## Supported versions

The `main` branch and the currently deployed site are supported. Older commits are not
separately patched.
