# TopPay v3.19.21 — deployment guide

This release is built from Web v3.19.19 and Extension v3.19.19. It contains separate Web and unpacked Chrome Extension ZIPs. The Web `public/ext` publication and standalone Extension are synchronized byte-for-byte (36 files).

## Before deployment

- Back up the existing Web repository and the currently loaded Extension folder.
- Keep existing `.git`, `.env` files, environment variables, hosting configuration and deployment secrets. They are not included in the source ZIP.
- Close active TopPay review tabs if practical.
- This build has **not** been pushed to Git or deployed to Vercel.

## Update the Chrome Extension

1. Extract `toppay-ext-v3_19_20.zip`.
2. Copy the contents of its `toppay-ext` folder into the existing unpacked extension folder, after preserving a backup.
3. Open `chrome://extensions` and press **Reload** for TopPay Smart Decision Assistant. If the folder location changes, remove the old unpacked item and use **Load unpacked** on the extracted `toppay-ext` folder.
4. Confirm that Chrome shows version `3.19.21`.

PowerShell example (adjust `D:\toppay-ext` to the actual extension directory):

```powershell
$extZip = "$env:USERPROFILE\Downloads\toppay-ext-v3_19_20.zip"
$extTemp = "$env:TEMP\toppay-ext-v3_19_20"
Expand-Archive -Force $extZip $extTemp
robocopy "$extTemp\toppay-ext" "D:\toppay-ext" /E
```

## Update the Web repository

1. Extract `toppay-web-v3_19_20.zip` to a temporary directory.
2. Merge the contents of the extracted `toppay-web` folder into the existing repository (example: `D:\toppay-web`).
3. Preserve the existing `.git`, `.env`, secrets and environment-specific hosting configuration.
4. Install dependencies and run checks:

```powershell
cd D:\toppay-web
python -m pip install -r requirements.txt
python -m pip install pytest httpx
pytest -q
node --test tests/js/*.test.js
```

5. Review the changes and commit/push manually:

```powershell
git status
git add .
git commit -m "v3.19.21: statement SOP, account matching, forensic review, stale alerts"
git push
```

6. After the normal hosting deployment completes, verify the published Extension manifest at:

`https://toppay-zeta.vercel.app/ext/ext-manifest.json`

It should report version `3.19.21`.

## Post-deployment checks

- Web login and the application review page work.
- Chrome shows Extension version `3.19.21`.
- Web upgrade manifest shows `3.19.21` and the Extension files match the published hashes.
- Standard statement: test a complete calendar month and a current-month-to-date statement from day 1 through application date.
- Combined Cash In + Cash Out uses the BDT 2,000 threshold with BDT 60 tolerance (BDT 1,940 qualifies).
- An incomplete older month must not qualify as a complete month by itself.
- High-MRP retains its separate 3-month requirements, existing BDT 15,000 / BDT 30,000 logic and exemptions.
- Customer-owned bKash account matching and first-blood/spouse Customer-or-Guarantor matching work as specified.
- bKash password-to-printed-account mismatch remains a hard rejection signal; other combined forensic indicators and manual name-selection concerns request reviewer confirmation rather than automatic rejection.
- Test the father-over-65 alternate-guarantor workflow.
- Test Nagad parsing with an anonymized genuine customer statement before relying on the result.
- On Pending Check and Pending Review, verify that the portal's explicit case-created/submitted timestamp is detected. A case older than 8 minutes should start the distinct repeating alarm and Stop should silence it. Missing/unrecognized timestamps are deliberately ignored; the Extension does not guess an age from first observation.

## Known validation limits

- Automated tests ran locally (Python 173 passed; JavaScript 54 passed). Python compilation and first-party JavaScript syntax checks passed.
- No authenticated live portal DOM was available; the selectors and timestamp format need validation on the real portal.
- Chrome GUI/audio/offscreen notification behaviour was not exercised in a live Chrome profile.
- Nagad parser tests are synthetic fixtures; no fresh real Nagad statement was supplied for end-to-end validation.
- PDF.js text extraction is not equivalent to a mouse drag-selection test. Reviewers must record the manual 4–5 transaction-name selection result; the UI does not infer it.
- The office `Remarks_Guide.pdf` was not in the latest input archive. The supplied father-over-65 wording and existing HTML remarks were used; exact PDF parity remains unverified.
- AI customer-calling training simulator is not included; it is Phase 2.

## Rollback

- Extension: restore the saved previous extension folder and press Reload in `chrome://extensions`.
- Web: restore the pre-update repository backup or revert the release commit. Preserve environment variables and database state.
