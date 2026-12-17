-- Batch A / Feature B (2026-12-18): Trash for income and expense entries.
-- Owner decisions: 30 days, only the owner sees their Trash, no instant permanent delete.
-- Design: a trashed entry is MOVED out of income_logs / expenses into public.trash (with its
-- matching activity row from public.transactions), so every existing total, chart, the Score
-- and Coins skip it without any extra filter. Restore moves it back with the same id.
-- Users can no longer DELETE entries directly; every removal goes through trash_entry() and is
-- written to audit_log (kind + ids only, never amounts).

CREATE TABLE IF NOT EXISTS public.trash (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('income', 'expense')),
  entry_id uuid NOT NULL UNIQUE,
  entry jsonb NOT NULL,           -- the original row, exactly as it was
  tx jsonb,                       -- its matching activity row, when one was found
  trashed_at timestamptz NOT NULL DEFAULT now(),
  purge_after timestamptz NOT NULL DEFAULT now() + interval '30 days'
);
CREATE INDEX IF NOT EXISTS trash_user_time ON public.trash (user_id, trashed_at DESC);
CREATE INDEX IF NOT EXISTS trash_purge ON public.trash (purge_after);

ALTER TABLE public.trash ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trash FROM anon, authenticated;
GRANT SELECT ON public.trash TO authenticated;
GRANT ALL ON public.trash TO service_role;
DROP POLICY IF EXISTS "Users view own trash" ON public.trash;
CREATE POLICY "Users view own trash" ON public.trash FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);
-- No insert/update/delete policies: only the functions below change this table.

-- Move one of the caller's entries to Trash. Safe to call twice.
CREATE OR REPLACE FUNCTION public.trash_entry(_kind text, _id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  v_row jsonb;
  v_tx jsonb;
  v_trash uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  IF _kind NOT IN ('income', 'expense') THEN RAISE EXCEPTION 'BAD_KIND'; END IF;

  IF _kind = 'income' THEN
    DELETE FROM public.income_logs WHERE id = _id AND user_id = uid RETURNING to_jsonb(income_logs.*) INTO v_row;
  ELSE
    DELETE FROM public.expenses WHERE id = _id AND user_id = uid RETURNING to_jsonb(expenses.*) INTO v_row;
  END IF;

  IF v_row IS NULL THEN
    SELECT id INTO v_trash FROM public.trash WHERE entry_id = _id AND user_id = uid;
    IF v_trash IS NOT NULL THEN
      RETURN jsonb_build_object('status', 'already', 'trash_id', v_trash);
    END IF;
    RAISE EXCEPTION 'NOT_FOUND';
  END IF;

  -- The app writes the activity row with the same user, type, amount and timestamp.
  DELETE FROM public.transactions
   WHERE id = (SELECT t.id FROM public.transactions t
                WHERE t.user_id = uid AND t.type = _kind
                  AND t.amount = (v_row->>'amount')::int
                  AND t.date = (v_row->>'date')::timestamptz
                ORDER BY t.created_at LIMIT 1)
  RETURNING to_jsonb(transactions.*) INTO v_tx;

  INSERT INTO public.trash (user_id, kind, entry_id, entry, tx)
  VALUES (uid, _kind, _id, v_row, v_tx)
  RETURNING id INTO v_trash;

  PERFORM set_config('rozanapay.internal', 'on', true);
  PERFORM public.log_audit_event('entry.trashed', _kind, _id::text, jsonb_build_object('trash_id', v_trash));
  PERFORM set_config('rozanapay.internal', 'off', true);

  RETURN jsonb_build_object('status', 'trashed', 'trash_id', v_trash);
END;
$$;

-- Bring an entry back from Trash with its original id, date, amount and details. Safe to call twice.
CREATE OR REPLACE FUNCTION public.restore_entry(_trash_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  t public.trash%ROWTYPE;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;
  SELECT * INTO t FROM public.trash WHERE id = _trash_id AND user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'gone'); END IF;

  -- Restored entries keep their original date, which may be older than the 14-day entry rule.
  PERFORM set_config('rozanapay.internal', 'on', true);
  IF t.kind = 'income' THEN
    INSERT INTO public.income_logs SELECT * FROM jsonb_populate_record(NULL::public.income_logs, t.entry)
    ON CONFLICT (id) DO NOTHING;
  ELSE
    INSERT INTO public.expenses SELECT * FROM jsonb_populate_record(NULL::public.expenses, t.entry)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  IF t.tx IS NOT NULL THEN
    INSERT INTO public.transactions SELECT * FROM jsonb_populate_record(NULL::public.transactions, t.tx)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  DELETE FROM public.trash WHERE id = t.id;
  PERFORM public.log_audit_event('entry.restored', t.kind, t.entry_id::text, jsonb_build_object('trash_id', t.id));
  PERFORM set_config('rozanapay.internal', 'off', true);

  RETURN jsonb_build_object('status', 'restored', 'kind', t.kind, 'entry_id', t.entry_id);
END;
$$;

-- Nightly: remove entries that have been in Trash for 30 days.
CREATE OR REPLACE FUNCTION public.purge_trash()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE n integer;
BEGIN
  DELETE FROM public.trash WHERE purge_after < now();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.trash_entry(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.restore_entry(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.purge_trash() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trash_entry(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_entry(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.purge_trash() TO service_role;

-- Every removal now goes through Trash (the app never deleted entries directly).
DROP POLICY IF EXISTS "Users can delete own income" ON public.income_logs;
DROP POLICY IF EXISTS "Users can delete own expenses" ON public.expenses;

-- 02:30 IST (21:00 UTC), after the nightly Score job.
DO $$ BEGIN
  PERFORM cron.unschedule('trash-purge-nightly') FROM cron.job WHERE jobname = 'trash-purge-nightly';
  PERFORM cron.schedule('trash-purge-nightly', '0 21 * * *', 'SELECT public.purge_trash();');
END $$;
