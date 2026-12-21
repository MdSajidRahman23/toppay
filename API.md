# TopPay API (v2) — stable contract
All routes under `/api`. Auth: `Authorization: Bearer <token>` from `POST /api/login`. Tokens expire and are tied to the current shared-login password (changing it logs everybody out).

| Route | Who | Purpose |
|---|---|---|
| `POST /api/login` `{username,password}` | public (rate-limited) | → `{token, role}` |
| `GET /api/me` | login | role + set-up `warnings` (admin) |
| `POST /api/check` `{data, manual:[{tid,kind?}], dismissed:[key]}` | login | evaluate a case. **Only template ids / keys are accepted for manual reasons — no free text.** |
| `GET /api/policy` | login | current rule numbers (admin also gets field list, defaults, change log) |
| `PUT /api/admin/policy` `{values:{key:value}}` | admin | change policy values (age, min amount, High-MRP, hours, first-blood relations, not-served jobs…). Validated; all-or-nothing |
| `POST /api/admin/policy/reset` `{keys:[…]|null}` | admin | back to defaults |
| `GET /api/templates` | login | layered templates (built-in → global admin edit) + `context` (month names) |
| `POST /api/templates` `{text,section}` | admin | new global template |
| `PUT /api/templates/{id}` `{text}` | admin | edit global text |
| `POST /api/templates/{id}/reset` / `/hidden` / `DELETE` | admin | reset, hide, delete custom |
| `GET/PUT /api/admin/shared-login` | admin | the one shared reviewer login |
| `POST /api/feedback` | login | suggestion to owner mail |

## /api/check response
`{api_version:2, status, status_detail, reasons[], passed[], notes[], missing[], context, data}`
Each reason: `{id, source:auto|manual, kind:reject|return|action, tid, params, why, template, text, dismissed}`.

### Status combination
REJECTED > RETURNED > MORE INFO NEEDED > ACTION REQUIRED > APPROVED. Active manual reject → REJECTED; active manual return → at least RETURNED. Dismissed automatic reasons stay visible but do not count.

### Money rule (SOP)
Standard MRP: at least one complete calendar month is accepted; current month-to-date (from the 1st through the application date) is accepted when combined Debit + Credit reaches BDT 2,000 with the configured BDT 60 tolerance. If there is insufficient activity, request a 3-month statement. High-MRP (MRP ≥ 50,000) retains its separate 3-month / BDT 15,000 and BDT 30,000 exemption rules. Transaction-based Fast-Track has been removed. MRP = Total Product Amount × 0.9.

## Quality Indicators
`GET /api/templates` also returns `indicators` (official return/reject list from Quality_Indicators.xlsx, in sheet order, each with its template id). New texts are templates `qi.NN`; admin can edit them like any other. Placeholders `{g_age_min} {g_age_max} {c_age_min} {c_age_max} {min_tx} {money_tolerance} {high_mrp} {dp_pct} {months}` follow the policy.

## Privacy
Never stored on the server: NID, phone, photos, addresses, statements. Local template edits, notes and history live only in the browser (localStorage). The Statement Checker reads the PDF in the browser; only derived numbers reach the form.
