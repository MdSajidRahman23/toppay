# TopPay v3.19.22 — deployment guide

This patch release adds the strict bKash font allowlist and page-wise font-use diagnostics to Web + Chrome Extension v3.19.22. The standalone Extension and Web-published `public/ext` files must remain byte-for-byte identical.

## Before deployment

- Back up the Web repository and the exact folder loaded by Chrome as the unpacked Extension.
- Preserve `.git`, `.env`, environment variables, hosting configuration and secrets.
- This package is a source release; it is not pushed to Git or deployed to Vercel by package creation.

## Update Extension and Web

Use `TopPay_v3.19.22_Deployment_Windows.txt` for PowerShell 5.1 commands. Confirm both `manifest.json` files report `3.19.22`, run Python and JavaScript tests, and only then commit and push.

## v3.19.22 bKash font rule

- Allowed: `Roboto-Regular`, `Roboto-Bold`, and unprefixed `Helvetica`.
- A subset prefix in the exact form of six uppercase ASCII letters plus `+` is permitted only before `Roboto-Regular` or `Roboto-Bold`.
- A prefixed Helvetica, HelveticaNeue, Bahnschrift, font000... or any other font family triggers direct `rej.25` rejection.
- Font names and page-wise text-use samples (page, item count, example text, X/Y, size) are parsed locally in the browser. They are not sent in the `/api/check` payload.
- If no font names can be extracted, font verification is reported unavailable rather than inventing a result.

Three owner-password REAL reference statements passed the allowlist. Of the four customer-password FAKE-labelled references, two contain disallowed fonts and trigger this rule; two use allowed font families and are not caught by font family alone. Other forensic checks remain necessary.

## Tests and post-deployment checks

```powershell
cd D:\toppay-web
python -m pip install -r requirements.txt
python -m pip install pytest httpx
python -m pytest -q
node --test tests/js/*.test.js
```

- Confirm Python (173 tests) and JavaScript (64 tests) suites pass. The JavaScript suite was also run under UTC to ensure the timezone hotfix remains valid.
- Confirm Chrome shows Extension `3.19.22`.
- Test a REAL-reference bKash PDF: approved font names should pass and show page-wise font locations.
- Test a bKash PDF containing an unknown font (for example a Helvetica subset prefix or Bahnschrift): the statement result should add `rej.25` as a direct Reject.
- Test first-blood/spouse account matching and password-to-printed-account match separately.
- Verify Web Statement Checker and Extension make the same font decision.

## Known limits

- A font-only check does not detect every fake: two of the four supplied FAKE-labelled samples use only approved font families.
- The allowlist reflects the three supplied REAL reference statements. A future official bKash generator change must be validated with a new official sample before changing the allowlist.
- Font resource extraction failure is “unavailable”, not proof of a fake statement.
- Live authenticated portal and Chrome GUI/audio behaviour still require supervised testing.

## Rollback

Restore the saved pre-update Web and Extension folders. Reload the unpacked Extension from `chrome://extensions`. For Web, revert the release commit or restore the repository backup while preserving environment variables and deployment secrets.
