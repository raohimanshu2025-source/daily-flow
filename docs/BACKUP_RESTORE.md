# Database backup and restore

The Supabase free plan keeps no backups. `.github/workflows/backup.yml` makes one every Sunday night (and on demand from the Actions tab → "Database backup" → Run workflow).

## What is in it
- Schemas `public` (all app tables), `auth` (accounts, including password hashes) and `storage` (file records only; the files themselves are not included — the KYC bucket is empty during the pilot).
- Encrypted with AES-256 using the `BACKUP_PASSPHRASE` secret before it is uploaded. The repository is public, so an unencrypted dump must never be uploaded.
- Kept as a GitHub Actions artifact for 90 days.

## One-time setup (owner)
1. Supabase → Project Settings → Database → reset the database password if you don't know it, and copy it. (Host and user are in the workflow file: Session pooler `aws-0-ap-south-1.pooler.supabase.com:5432`, user `postgres.pgwhilwdivniwzrwimae`.)
2. GitHub → repository Settings → Secrets and variables → Actions → New repository secret:
   - `SUPABASE_DB_PASSWORD` = that password
   - `BACKUP_PASSPHRASE` = a long passphrase (16+ characters). Keep a copy in your password manager: without it a backup cannot be opened.
3. Actions → "Database backup" → Run workflow, and check it ends green.

## Restore (only with the owner's go-ahead)
1. Download the artifact zip from the workflow run and unzip it.
2. Decrypt:
   `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in rozanapay-db-YYYY-MM-DD.dump.enc -out db.dump -pass pass:'<passphrase>'`
3. Look inside first: `pg_restore --list db.dump | less`
4. Prefer restoring into a NEW Supabase project, or restoring single tables (`pg_restore --data-only --table=income_logs ...`), over overwriting the live database. Restoring over live data cannot be undone.
5. Delete the decrypted `db.dump` when done.
