# Balagh web

Static site served by GitHub Pages from `/docs`. Same Supabase backend as the app (`lib/config.dart`).
- `index.html`: public page to submit a report (no login).
- `admin.html`: admin dashboard (same usernames/passwords as the app, admins only).
Only the public publishable key is in `config.js`. Never put a secret key here.

## Interactivity (feature/web-interactive)
- Dashboard: every number, legend row, bar row, month column and smart-summary line is a tap target. Tapping opens the reports list filtered by that topic; the active filter shows as a removable chip above the list.
- The list renders as tappable cards on phones (no sideways table) and as the table on wide screens.
- Loading shows a skeleton, an empty result shows a "no match" card with a clear-filters button, and the footer shows a live dot plus the last refresh time.
- Public page: live progress bar ("3 / 4 · missing: photo"), red outline on the fields still missing, and a remove button on the photo.

## Send a report by email (v1.1)
- Every report in the dashboard drawer has two actions: "إرسال البلاغ بالإيميل" (opens the phone's mail composer through `mailto:` with the report details pre-filled, recipient empty) and "أو افتحه في Outlook على طول" (`ms-outlook://compose`, goes straight to Outlook).
- The body carries the reference, date and time, factory, type, location, severity, status, responsible party, reporter, description, corrective action, due date and the before/after photo links. Everything is URL-encoded; the body follows the dashboard language.
- Nothing is sent from the app and no recipient list is stored: he picks the recipient inside the mail app.
- If no mail app opens within ~1.6s (desktop, sandboxed frame, no handler), the text is copied to the clipboard and a panel shows the subject and body to copy by hand.
- Long reports: the `mailto:` URL is capped at 3000 characters (mail apps truncate longer ones). Over the cap the description is shortened with "…" first, then the photo links are dropped; the full text always stays in the report.
- Cache: `?v=1.1` on every asset in `index.html` and `admin.html`, and the dashboard footer shows `v1.1`.

## Excel file per report (v1.2)
- The drawer action is now "إرسال البلاغ كملف إكسل": it builds a one-record workbook (ExcelJS, real .xlsx) with a title bar, label/value rows for every field, and the before/after photos embedded as pictures below the data, then shares the file with the Web Share API so he picks Outlook and the workbook arrives attached.
- Recipient stays empty; nothing is sent from the app.
- Photos are fetched from Supabase storage and shrunk to 900px JPEG before embedding; if a photo cannot be fetched the workbook still builds and the photo row says so instead of failing.
- If file sharing is unavailable (desktop, unsupported browser, or the share is rejected) the file downloads and a short mailto draft opens (two lines pointing at the attachment), with a panel telling him to attach it.
- If ExcelJS cannot load at all, the sheet is written as an HTML table saved as .xls; if even that fails, the old plain-text email is offered as a last resort.
- Print setup is A4, fit to one page wide.
