-- Batch A / Feature A (2026-12-18): optional gig-app tag on income entries
-- (Swiggy, Zomato, Uber, ... or a typed name). NULL = no app. Existing rows stay NULL.
-- Same limit as PLATFORM_MAX in src/lib/platforms.ts. Existing RLS policies on
-- income_logs already cover the new column (owner insert/select, admin select).
ALTER TABLE public.income_logs
  ADD COLUMN IF NOT EXISTS platform text;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'income_logs_platform_len') THEN
    ALTER TABLE public.income_logs
      ADD CONSTRAINT income_logs_platform_len
      CHECK (platform IS NULL OR char_length(btrim(platform)) BETWEEN 1 AND 30);
  END IF;
END $$;

COMMENT ON COLUMN public.income_logs.platform IS 'Optional gig app the income came from (user-entered, not verified). NULL = no app.';
