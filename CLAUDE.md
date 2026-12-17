# CLAUDE.md — RozanaPay project context

Claude Code reads this file automatically. Read it fully before you change anything, then read `HANDOVER.md` (setup) and `BACKEND_SETUP.md` (backend rebuild).

## Goal for whoever picks this up
The app must look and behave **exactly** as it does on the live demo (https://rozana-pocket-power.lovable.app). Do not redesign, rename, re-theme or "clean up" the UI unless the owner asks for it. Reference screenshots are in `docs/screenshots/`.

## What the app is
RozanaPay is a mobile-first PWA fintech app for India's unbanked gig workers (delivery riders, drivers, daily-wage workers). Users track daily income, save small amounts automatically, get a behavioral credit score (300–900) and instant micro-loans (₹500–₹10,000), plus BNPL, digital gold, UPI QR, bill pay, insurance, group savings (chit funds), rewards, an AI chatbot and smart nudges. Built to work with an RBI-licensed NBFC/bank partner (Key Fact Statement, grievance portal with SLA, DPDP data export).

Users have low digital literacy: big tap targets, little text, Hindi + English toggle, bold colourful glassmorphism.

## Tech stack
- React 18 + TypeScript + Vite 5 + Tailwind CSS 3 + shadcn/ui (`src/components/ui`)
- React Router v6, TanStack Query, Framer Motion, Recharts
- Backend: Supabase (Postgres + RLS, Auth, Storage, Edge Functions in Deno)
- PWA (`public/manifest.json`, service worker) + Capacitor Android wrapper (`capacitor.config.ts`, see `NATIVE_BUILD.md`)
- Run: `npm install` then `npm run dev` (port 8080)

## Folder map
- `src/App.tsx` — all routes. `ProtectedRoute` sends signed-out users to `/`, unverified email users to `/verify-email`.
- `src/pages/` — one file per screen:
  - Public: `Welcome` (landing at `/`), `onboarding/PhoneLogin`, `OtpVerify`, `ForgotPassword`, `ResetPassword`, `VerifyEmail`
  - Signed-in: `onboarding/ProfileSetup`, `Dashboard`, `Income`, `Savings`, `Loans`, `Transactions`, `Analytics`, `Expenses`, `Notifications`, `Services`, `UpiQr`, `Bnpl`, `DigitalGold`, `Insurance`, `Rewards`, `BillPayments`, `ChatBot`, `GroupSavings`, `CreditExport`, `SmartNudges`, `KycUpload`, `Support`, `OAuthConsent`
  - Admin: `admin/AdminDashboard` (role-gated via `user_roles` table + `has_role()`)
- `src/components/MobileLayout.tsx` — the shared phone-style shell with bottom navigation. Every signed-in screen uses it.
- `src/hooks/` — `use-auth` (session), `use-cloud-data` (backend reads), `use-language` (Hindi/English), `use-theme` (light/dark)
- `src/lib/` — `store.ts`, `store-features.ts`, `store-expenses.ts` (localStorage demo store with seeded sample data), `i18n.ts` (all Hindi/English strings), `credit-report.ts` (PDF/report export), `notifications.ts`, `native.ts` (Capacitor), `mcp/`
- `src/integrations/supabase/` — client + generated types
- `supabase/migrations/` — 13 SQL files = full database (20 tables, RLS policies, functions, triggers, pg_cron jobs for interest accrual and credit-score recalculation)
- `supabase/functions/` — edge functions: `chat`, `smart-nudges` (AI; call an OpenAI-compatible chat API), `loan-automation`, `partner-nbfc`, `mcp`

## Design system (keep identical)
- Font: **Plus Jakarta Sans** (Google Fonts, imported at top of `src/index.css`), heavy weights (800/900) for headings and numbers.
- All colours are HSL CSS variables in `src/index.css`, mapped in `tailwind.config.ts`. Never hardcode hex colours in components — use tokens (`bg-primary`, `text-muted-foreground`, etc.).
- Key tokens: background `250 100% 98%`, primary purple `262 83% 58%`, secondary pink `340 82% 52%`, accent yellow `45 100% 51%`, success `152 69% 45%`, plus warning/info/orange/pink/cyan.
- Gradients: `--gradient-primary`, `--gradient-hero` (purple → magenta → pink → orange), `--gradient-warm`, `--gradient-cool`, `--gradient-success`, etc.
- Radius `1rem`; rounded cards, glassmorphism panels, Framer Motion entrance animations.
- Dark mode is supported via the same variables — keep both themes working.

## Data model in short
- Demo data shows from browser localStorage (`src/lib/store*.ts`) so the app looks full on first open. Real data lives in Supabase tables.
- Money is stored in **paise** (integers) in an **immutable double-entry ledger** — never UPDATE or DELETE ledger rows; post reversing entries.
- Roles are in a separate `user_roles` table checked with `has_role()`. Never put roles on profiles or check admin on the client.
- Protected profile fields (credit score, KYC status, limits) are guarded by triggers — only server code changes them.
- KYC files go to private bucket `kyc-documents` via signed URLs.
- OTP requests are rate-limited server-side.

## Backend (since 2026-10-03)
- Own Supabase project `pgwhilwdivniwzrwimae` (Mumbai, ap-south-1). Lovable Cloud is no longer used.
- Hosting (since 2026-12-12): Cloudflare Workers static assets at **https://rozanapay.app** (+ www; also https://rozanapay.shalurao321.workers.dev) (free plan; Workers Builds auto-deploys from `main`; build `npm run build`, deploy `npx wrangler deploy`, config `wrangler.jsonc` with SPA fallback; headers in `public/_headers`; Node from `.node-version`). Install is strict `npm ci`, so keep `package-lock.json` in sync (CI uses `npm ci` too). Netlify (https://rozanapay.netlify.app, `netlify.toml`) is the old host: free credits ran out, deploys paused.
- DNS for `rozanapay.app` is on Cloudflare (nameservers chloe/terry.ns.cloudflare.com, set at Name.com 2026-12-12). Resend records live there: TXT `resend._domainkey`, CNAMEs `send` → send.forge.rmta.net and `rsend` → rsend-apne1.forge.rmta.net (both DNS only, never proxied), TXT `_dmarc`. Supabase Auth Site URL = https://rozanapay.app; redirect allow-list has rozanapay.app, www and the workers.dev URL.
- Auth email (since 2026-12-09): custom SMTP via Resend from `noreply@rozanapay.app` (domain `rozanapay.app` registered at Name.com, GitHub Student Pack free year; renewal is ~₹2,600/yr, consider `rozanapay.in`). DNS: DKIM TXT `resend._domainkey`, CNAMEs `send` + `rsend`, DMARC `p=none`. Supabase email rate limit 100/hour. The Resend API key lives only in Supabase SMTP settings.
- `supabase/migrations/20261003000000_security_and_money_fixes.sql` documents the security/money fixes on top of the original 13 migrations.
- Loans: users may only INSERT `pending` loans of ₹500–10,000 (trigger `guard_loan_insert`). Statuses: pending → disbursed → (overdue) → repaid; also approved/rejected/closed.
- Ledger: `post_loan_entry` is server-only. Borrowers repay via `repay_loan()`, which only works while `app_settings.simulated_repayments = 'on'`. When a real payment gateway is added, repayments must be posted from its webhook and that setting turned off.
- Ledger order is `loan_ledger.seq`, never timestamps.
- Nightly pg_cron jobs: `run_daily_loan_charges()` (interest only after disbursal; late fee capped by `app_settings.late_fee_cap_pct`) and `recompute_all_credit_scores()`.
- Trusted SQL functions bypass protected-column guards with `set_config('rozanapay.internal','on',true)`; never use `session_replication_role`.
- Credit score = ML scorecard (`scorecard-v1`, logistic regression on WoE bins) in `public.scorecard_bins`, active version in `app_settings.credit_model_version`. Pipeline + model card in `ml/credit-model/` (trained on SYNTHETIC data — retrain on real outcomes before real lending). Feature names in `compute_credit_score` must match `ml/credit-model/generate_data.py`.
- Safe to spend (`/safe-to-spend`, dashboard card): next-7-day income forecast in `src/lib/forecast.ts` (weighted weekday profile + calibrated careful estimate), method chosen by backtest in `ml/cashflow-forecast/` (simulated data; see its MODEL_CARD). Python/TS parity tests there.
- Govt benefits finder (`/benefits`): on-device eligibility rules in `src/lib/benefits.ts`; re-check schemes and bump `BENEFITS_CHECKED_ON`.
- Learn & Grow (`/skills`): in-app money lessons + links to free official courses (Skill India Digital Hub/PMKVY, NCFE) in `src/lib/skills.ts`; text under `sk.*` in i18n. Lesson progress is per-device (localStorage) plus `lesson_done` events. Re-check links and bump `SKILLS_CHECKED_ON`. Product order: Save → Learn → Borrow small → Invest (investing only later, through a SEBI-registered partner).
- Feature switches in `src/lib/features.ts`: `FEATURES` (phone OTP, Google login and `lending`, all off until configured; `lending` must match `app_settings.lending_enabled`, which the server enforces in `guard_loan_insert`) and `LIVE_SERVICES` (UPI QR, BNPL, gold, insurance, bills, group savings, rewards: off = honest Coming soon page, `src/pages/ComingSoon.tsx`). Turn one on only when its partner integration really works.
- Two-person rule (migration `20261117000000_no_self_approval.sql`): an admin cannot disburse/approve their own loan or review their own KYC. Users can submit their own KYC (status → `submitted`).
- Pilot events: `public.app_events` (RLS: insert/view own, admins view all; cascade on user delete) written by `track()` in `src/lib/track.ts`; never store typed amounts, quiz answers, documents, chat text or audio. Daily summary view `public.pilot_daily_engagement`.
- Offline saving: `src/lib/outbox.ts` + `saveOrQueue`/`useOutboxSync` in `use-cloud-data.ts`. Income/expense entries made offline are kept in localStorage and sent when back online (synced from `MobileLayout`); rows carry client-made ids so retries are idempotent (duplicate key = already saved). Pending rows show "waiting to send".
- Daily reminder (Android only): `src/lib/reminders.ts` + `src/components/ReminderCard.tsx` (dashboard tip, switch on Notifications), `@capacitor/local-notifications`, ~8 pm, approximate. The workflow strips `SCHEDULE_EXACT_ALARM`; app permissions are INTERNET, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, WAKE_LOCK, VIBRATE.
- Crash reporting: `installErrorReporting()` (in `src/main.tsx`) stores uncaught errors as `client_error` events (message truncated, digits/emails stripped).
- Tests: `npm run test:unit` (node:test on `tests/*.test.mts`: benefits, forecast, translation coverage) + forecast parity tests; GitHub Actions `.github/workflows/ci.yml` runs them and `npm run build`.
- Pilot features (2026-12-12): dashboard `EShramCard` (guide + official link + helpline 14434; "I have it"/close stored per device in `rozanapay_eshram_v1`; no Aadhaar asked), `StreakCard` (days in a row with income, `src/lib/streak.ts`, count only, no rewards), payout screenshot in `VoiceLogSheet` (image shrunk to JPEG ≤2000 px → `voice-log` returns a draft; photo not stored; `via: 'photo'`). e-Shram rule is age 16+ with no upper limit (PIB Aug 2026).
- RozanaPay Coins (2026-12-12, migration `20261212020000_rozanapay_coins.sql`): points for habits with NO cash value (no buy/sell/transfer/withdraw, no effect on the score; Terms section 5). Table `coin_ledger` (users read own only; writes only via SECURITY DEFINER functions, unique `award_key` per award). Trigger on `income_logs`: 10/day for entries dated today/yesterday IST, +25 on every 7th consecutive day. `claim_coins('lesson', id)` 10 each (5 lessons), `claim_coins('eshram')` 50 once, `claim_coins('check')` profile 20 + verified KYC 50. App: `src/hooks/use-coins.ts` (toast via `useCoinWatcher` in MobileLayout), `CoinsCard` on dashboard, `/rewards` page (`Rewards.tsx`), `LIVE_SERVICES.rewards = true`. Never award coins per rupee (invites fake income); real-value redemption needs a compliance review first (RBI PPI rules).
- Security audit 2026-12-12 (migration `20261212010000_security_audit_fixes.sql`): KYC path must be in the user's own folder (CHECK), KYC bucket limited to 5 MB images/PDF, user-written audit events are prefixed `client.`, OTP rate-limit functions are service-role only (phone OTP is off; when an SMS provider is added, call them from an edge function), per-user hourly AI limits via `use_ai_quota()` (chat 60, voice-log 60, smart-nudges 10; table `ai_usage`), `partner-nbfc` refuses all actions until a real partner is signed, security headers in `netlify.toml`. Leaked-password protection is a dashboard switch (Auth settings).
- Full audit 2026-12-12 evening (migration `20261212030000_audit2_integrity_perf.sql`): savings totals change only via `add_to_savings()` (trigger `guard_savings_goal`: new goals start at 0, direct edits refused); income/expense entries must be dated within the last 14 days and not in the future (trigger `guard_entry_date`, stops back-dated score faking); RLS policies use `(select auth.uid())`; FK indexes added. App: `?next=` after login goes through `safeNextPath()` (`src/lib/safe-next.ts`, blocks `//` and `/\` open redirects); refused offline entries now show a message (`off.refused`) instead of vanishing; `npm audit fix` applied (remaining advisories are build-time only: vite/esbuild dev server, `@lovable.dev/mcp-js`/zod for the undeployed `mcp` function, react-router 6 needs a v7 major upgrade). 0 TypeScript errors.
- Bot check + CORS (2026-12-14): Cloudflare Turnstile widget "RozanaPay login" (site key in `.env` `VITE_TURNSTILE_SITE_KEY`, public; hostnames rozanapay.app incl. www, the workers.dev URL, localhost for the Android app). `src/components/BotCheck.tsx` sits on sign-in/sign-up (`PhoneLogin`), `ForgotPassword` and `VerifyEmail` resend; the token goes to Supabase as `captchaToken` and is reset after every attempt; retry button if it fails or takes >15 s; empty site key = check off. The secret key lives only in Supabase Auth -> Attack Protection (captcha, provider Turnstile). Switched ON 2026-12-14 (APK built after commit 15e54da carries the check; older APKs cannot sign in). Edge functions answer browsers only from `ALLOWED_ORIGINS` (rozanapay.app, www, workers.dev, `https://localhost` = Android, `http://localhost:8080` = dev) via `withCors()`; add a new domain there in every function. Unused packages/files removed (86643da).
- Logo (2026-12-15, owner's choice): an R made of a white stick + a rupee sign on a purple tile (#7c3bed → #c623e7). Source SVGs in `docs/store-assets/` (also Play icon 512). Web: `public/favicon.ico|svg`, `icon-192/512`, `icon-maskable-512`, `apple-touch-icon`, `og-image.png` (share image); in-app white mark `src/assets/rozanapay-logo.png`. Android launcher icons + splash live in `native-res/android/res/` and are copied over Capacitor's defaults in `android.yml` before `cap sync`. SEO: Hindi + English title/description, canonical, JSON-LD, `public/sitemap.xml`.
- Audit fixes (2026-12-17): `public/sw.js` v2 caches only same-origin app files (never Supabase/AI/other origins; v1 also stored server data) and logout clears all caches (`use-auth.tsx`); app opens in Hindi by default (`getLang()` → 'hi'; `<html lang>` follows the switch, `main.tsx`); every page except Welcome is lazy-loaded (`App.tsx`, main bundle ~222 KB gzip, was 585) and the PDF report library loads only on export; removed vitest/jsdom/jest-dom and the `@lovable.dev/mcp-js` build plugin + `src/lib/mcp` (`supabase/functions/mcp` is a frozen, undeployed copy); `npm test` runs the node:test suite; dev server bound to localhost. Full audit doc: https://claude.ai/artifact/SHkRiAj5zGkBfdNEWgnfzr. Remaining advisories: vite (dev server, needs v6+), react-router (needs v7), zod (needs v4) — plan after the pilot.
- Google sign-in (2026-12-17, LIVE, `FEATURES.googleLogin = true`): web uses `signInWithOAuth`; Android opens Google in the phone's browser (`@capacitor/browser`) and returns via deep link `in.rozanapay.app://login-callback` (`nativeGoogleSignIn` / `listenForAuthRedirect` in `src/lib/native.ts`; intent-filter added to MainActivity by `android.yml`; URL is in the Supabase redirect allow-list). Google Cloud project `project-f20d17ae-550e-4fcc-ae7` (shalurao321@gmail.com): Auth Platform "RozanaPay", External, In production, scopes email+profile only, no logo uploaded (a logo would need Google verification); Web client "RozanaPay web" (origins rozanapay.app + www, redirect https://pgwhilwdivniwzrwimae.supabase.co/auth/v1/callback). Client ID + secret live only in Supabase Auth → Google; the first secret (…31ZA) is disabled. A Google sign-in with an email that already has an account links to it (tested: shalurao321 got providers email+google). Privacy policy lists Google (name, email, photo).
- Play Store prep (2026-12-17): public `/delete-account` page (LegalPage kind "delete", text in `src/lib/legal.ts`, in sitemap) = the web deletion link Play requires. Listing text, data-safety answers and financial-features declaration: https://claude.ai/artifact/JsPbR4NpTiMTXso2rPntdc. Any build sent to Play must keep `FEATURES.lending` false (Play only accepts Indian loan apps on the RBI's digital lending apps list).
- Google Search Console (2026-12-18): Domain property `sc-domain:rozanapay.app` on shalurao321@gmail.com, verified by a Cloudflare TXT record on `@` (`google-site-verification=vKhS…`; never delete it). Sitemap https://rozanapay.app/sitemap.xml submitted.
- Admin "Pilot" tab (2026-12-18, first tab of `/admin`, `src/pages/admin/PilotTab.tsx` + `src/lib/pilot-stats.ts`): sign-ups, active / income-logging / habit users (income on 3+ days) in the last 7 days, 14-day bars, feature use from `app_events`; team (admin) accounts hidden by default. English only (staff screen, like the rest of admin).
- Growth bits (2026-12-17): Income page "This week by work" (`src/lib/week-by-work.ts`, split by kind of work; entries have no company/platform field), Services "Tell a friend" WhatsApp link (`wa.me`, event `invite_tap`), not-yet-live services folded into one "Coming later" list. Dashboard `FirstStepsCard` (`src/lib/first-steps.ts`): income → expense → savings goal, ticks off from real entries, hidden when all done or closed (`rozanapay_firststeps_v1`), events `first_steps_tap`/`first_steps_close`.
- AI functions (`chat`, `smart-nudges`) need the `AI_API_KEY` secret (any OpenAI-compatible API; defaults to Gemini). `chat` requires a signed-in user's token.

## Rules
1. Keep the look identical; compare with `docs/screenshots/` and the live demo.
2. Every new table: GRANTs + RLS enabled + policies in the same migration.
3. Never commit private keys. `.env` only holds public values (URL, publishable key, project id). Secrets go into Supabase function secrets.
4. Do not hand-edit `src/integrations/supabase/types.ts` — regenerate it.
5. Keep every user-visible string in both Hindi and English via `src/lib/i18n.ts`.
6. AI never approves or denies credit on its own. Credit decisions stay reviewable and with a human or the licensed lending partner; AI may only explain or organise information.
7. Never claim the app is production-ready, secure or compliant based only on a code review; say what was and was not verified.
8. Money flows must show clear states to the user: pending, successful, failed, reversed (and "needs attention" where relevant). No silent failures.
9. End every implementation task with a short report: what changed, how it works, tests/checks run and results, security/data risks considered, and what still needs manual verification.
10. Before any change that touches lending, credit scoring, payments, balances, KYC, UPI/bank access, consent or personal data, run the checklist in `docs/COMPLIANCE_REVIEW.md` and include its output (entity role, sources checked with dates, open questions for counsel/partner, safe interim scope). Never write "RBI approved" or "fully compliant". Balances in the app are the user's own record; RozanaPay holds no funds.
11. For any code that handles money amounts or transaction states, follow `docs/FINANCIAL_DATA_INTEGRITY.md`. Income/expense entries are whole rupees 1–1,00,000 (DB CHECKs + `validAmount` in `src/lib/dates.ts`); savings deposits go only through `add_to_savings()` (atomic, idempotent by transaction id); compare days with `localDayKey()` (IST), never UTC date strings.
12. For any AI/ML feature that can affect someone's money (RozanaPay Score, Safe to Spend, savings suggestions, AI tips), follow `docs/RESPONSIBLE_AI.md`. The score is experimental (trained on simulated data, self-reported inputs): always say so, never call it a CIBIL/bureau score or a loan decision, and never let AI output move money.

## Known gaps (next work)
Done since the move: honest landing stats, Privacy/Terms (`/privacy`, `/terms`, content in `src/lib/legal.ts`), account deletion (`delete-account` function), real Transactions page, honest loan KFS (no fake lender/grievance contacts), Capacitor appId `in.rozanapay.app` with no Lovable `server` block.
On hold (owner, 2026-12-18): optional "which app?" field on income entries (Swiggy/Zomato/Uber/Rapido/Other) so "This week by work" can split by platform; remind the owner when pilot users work for several apps. Also the admin Overview loan pie chart uses made-up numbers.
Still open: real payment rails (Razorpay/Cashfree + webhooks into ledger, then set `simulated_repayments` off), real KYC provider (DigiLocker/Digio), SMS provider for phone OTP, Play Store assets (see the launch guide), UI tests, demo-only screens on `src/lib/store.ts` (Gold, Insurance, Bills, Group Savings, UPI QR), real NBFC partner in the KFS.

## When to bring in outside code (owner's rule, 2026-12-12)
Do not swap working parts for other repos before the pilot. Revisit only when:
- Users ask for something we don't have (e.g. shared family savings) → look at simpleBudget's sharing idea.
- Offline sync loses or duplicates entries in real use → study actualbudget/actual.
- More languages are added (e.g. Marathi, Tamil) → consider moving to react-i18next.
