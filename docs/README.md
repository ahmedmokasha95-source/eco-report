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
