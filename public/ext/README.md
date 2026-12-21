# TopPay Smart Decision Assistant — Chrome Extension v3.19.22

## v3.19.22 changes
- Strict bKash font allowlist: only Roboto-Regular, Roboto-Bold (optional exactly-six-uppercase-letter subset prefix) and unprefixed Helvetica are accepted. Any other or incorrectly prefixed font triggers direct `rej.25` rejection. Page-wise font use counts and text-position samples are shown when available.
- Removed transaction-based Fast-Track and the BDT 6,000 fast-track threshold. Ordinary guarantor verification remains.
- Standard statement rule: one completed calendar month, or current month-to-date from day 1 through application date when combined Debit + Credit meets BDT 2,000 (configured BDT 60 tolerance; BDT 1,940 therefore qualifies).
- Insufficient standard-case activity asks for a three-month statement. High-MRP (MRP >= BDT 50,000) retains its separate three-month coverage, BDT 15,000/30,000 thresholds and existing down-payment/profession exemptions.
- Statement account matching supports Customer number for the customer's own statement; first-blood/spouse statement can match Customer OR Guarantor application number. bKash PDF password must still match its printed account number.
- Father statement-holder age above 65 requires father's NID in On-site Photos and an eligible alternate first-blood guarantor.
- bKash combined forensic indicators and manually recorded transaction-name selection results request reviewer confirmation. The strict bKash font allowlist is a separate hard rejection rule: only Roboto-Regular, Roboto-Bold (optional exact six-uppercase-letter subset prefix) and unprefixed Helvetica are accepted. A password-to-printed-account mismatch also remains a hard rejection rule.
- Pending Check / Pending Review cards older than 8 minutes (using a readable portal timestamp) trigger a distinct repeating alarm until manually stopped. If a portal timestamp cannot be read, no age is inferred.
- Web-published extension files are synchronized with this standalone extension; `public/ext/ext-manifest.json` provides SHA-256 upgrade metadata.

## Install / update
1. Extract the ZIP to a stable folder, e.g. `D:\toppay-ext`.
2. Open `chrome://extensions`, enable Developer mode.
3. For an existing unpacked installation, open its Details and check the loaded folder path. Replace the files in that same folder, then press **Reload**. If the folder path changes, remove the old unpacked entry and use **Load unpacked** on the new folder.
4. Open the TopPay portal and confirm the extension version is 3.19.22.
5. Turn Audit Alert ON from the extension popup if you use pending alerts.

## Privacy
Statement PDFs are parsed locally in the browser. Application phone numbers and account numbers are used locally for password/account matching and are not included in the `/api/check` payload. The server receives derived amounts, flags, policy fields and template IDs only.

## Manual bKash name check
Open the original PDF in a PDF viewer. Try to drag-select/copy the name or counterparty part of 4–5 individual transaction rows. Record whether four or more rows are selectable. PDF.js text extraction is not the same as mouse selection. A failed selection test or a forensic warning alone must not automatically reject the case; combined indicators require reviewer confirmation.

## 8-minute alert limitation
The stale alert depends on the portal card exposing a readable creation/submission timestamp (attribute or supported date-time text). Date-only or unrecognized values are ignored. The actual authenticated portal DOM must be verified after installation. The alert is intentionally silent for cards whose timestamp cannot be read.

## AI Training Center
The AI customer-calling simulator is not included in v3.19.22; it is reserved for Phase 2.
