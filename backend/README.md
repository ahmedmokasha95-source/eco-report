# Backend scripts

Everything needed to stand the Supabase backend up, in order. See **`REBUILD.md`**
for the full step-by-step runbook (new project, keys, admin user, pointing the web
app and the Android app at it, and how to verify).

| # | File | What it does |
|---|------|--------------|
| 1 | `01-schema.sql` | `factories`, `reports` (all columns both clients use), `profiles`, per-factory report numbering, RLS policies |
| 2 | `02-storage.sql` | the `report-photos` bucket, its limits and policies |
| 3 | `anonymous-submission.sql` | the public page's one controlled door (`submit_web_report`) + `web_*` upload rule |
| 4 | `03-first-admin.sql` | the first admin profile (edit the email/name first) |

All of them are safe to run twice; they only add or update, never drop data.

`kSetupSql` inside `lib/main.dart` is the original single-factory setup script the
app shows on a fresh install. It is older than these files: it has no `factories`,
no `profiles` and no `factory_id`/`factory_no` on `reports`. Use the files here,
not that one, when rebuilding.
