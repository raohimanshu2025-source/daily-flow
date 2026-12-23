# Rollback plan — what to do when a deploy breaks the app

Signs: the hourly **Health check** opens a GitHub issue "Health check failed: rozanapay.app", users report a blank screen, or the Admin → Pilot tab shows a jump in errors.

## 1. Website broken after a push (fastest fix, ~2 minutes)
Cloudflare keeps every earlier version of the site.
1. Cloudflare dashboard → **Workers & Pages** → **rozanapay** → **Deployments**.
2. Find the last version from before the bad push → **⋯ → Rollback** (or "Deploy this version").
3. Open https://rozanapay.app and check it works. The Health check closes its issue on the next passing run (or run it by hand: GitHub → Actions → Health check → Run workflow).

Command-line alternative (needs a Cloudflare login): `npx wrangler rollback`.

## 2. Make the fix permanent in the code
A dashboard rollback is temporary: the next push to `main` deploys again.
1. Find the bad commit: `git log --oneline`.
2. `git revert <commit>` and push to `main`. Workers Builds deploys the reverted code in ~3–4 minutes; CI and the Health check run by themselves.
3. Fix the real problem later in a new commit.

## 3. Database change (migration) went wrong
Supabase migrations have no automatic undo.
1. Do not delete data by hand. Write a **new** migration that undoes the change (drop the new column/function, restore the old policy), apply it, and regenerate types.
2. Ledger, coins and trash data are never edited in place (see `FINANCIAL_DATA_INTEGRITY.md`); post reversing entries instead.
3. If data was lost, restore from the weekly encrypted backup (`BACKUP_RESTORE.md`) into a **separate** database first, and copy back only what is needed.

## 4. Edge function (chat, voice-log, smart-nudges, …) broken
Redeploy the previous version from git: check out the file from the last good commit (`git show <good-commit>:supabase/functions/<name>/index.ts`) and deploy it again (Supabase CLI `supabase functions deploy <name>` or ask Claude to redeploy it). Ask works without the AI for most questions, so a broken `voice-log` does not stop the app.

## 5. Android test build broken
The test APK is rebuilt on every push to `main`. After step 2 (revert), the next build replaces the broken APK automatically. Tell testers to reinstall from the same link.

## 6. Login broken (Google sign-in, captcha, emails)
- Captcha (Turnstile) failing for everyone: Supabase → Auth → Attack Protection → turn captcha off temporarily, then fix the site key/hostnames.
- Google sign-in failing: set `FEATURES.googleLogin = false` in `src/lib/features.ts` and push; email login keeps working.
- Emails not arriving: check Resend dashboard and the Supabase SMTP settings; Supabase allows 100 auth emails an hour.

After any rollback: note what happened and why in a short entry in `CLAUDE.md` (or ask Claude to), so it is not repeated.
