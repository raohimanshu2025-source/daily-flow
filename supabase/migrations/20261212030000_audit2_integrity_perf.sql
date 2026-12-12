-- Full audit, 2026-12-12 evening: score-integrity guards + RLS speed-ups.

-- 1. Savings totals change only through add_to_savings() (rule 11).
--    Before: a user calling the API directly could create a goal that already says "₹1 crore saved"
--    or edit current_amount, which also feeds the RozanaPay Score (savings_balance).
CREATE OR REPLACE FUNCTION public.guard_savings_goal()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR current_setting('rozanapay.internal', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.current_amount := 0;
  ELSIF NEW.current_amount IS DISTINCT FROM OLD.current_amount THEN
    RAISE EXCEPTION 'Savings can only be added with add_to_savings';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS guard_savings_goal ON public.savings_goals;
CREATE TRIGGER guard_savings_goal BEFORE INSERT OR UPDATE ON public.savings_goals
  FOR EACH ROW EXECUTE FUNCTION public.guard_savings_goal();

CREATE OR REPLACE FUNCTION public.add_to_savings(p_goal_id uuid, p_amount integer, p_tx_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_new integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'Amount must be between 1 and 100000';
  END IF;

  IF EXISTS (SELECT 1 FROM public.transactions WHERE id = p_tx_id) THEN
    SELECT current_amount INTO v_new FROM public.savings_goals WHERE id = p_goal_id AND user_id = v_uid;
    RETURN v_new;
  END IF;

  PERFORM set_config('rozanapay.internal', 'on', true);
  UPDATE public.savings_goals
     SET current_amount = current_amount + p_amount
   WHERE id = p_goal_id AND user_id = v_uid
  RETURNING current_amount, name INTO v_new, v_name;
  PERFORM set_config('rozanapay.internal', 'off', true);
  IF NOT FOUND OR v_new IS NULL THEN RAISE EXCEPTION 'Goal not found'; END IF;

  INSERT INTO public.transactions (id, user_id, type, amount, description)
  VALUES (p_tx_id, v_uid, 'savings', p_amount, 'Saved to ' || v_name);

  RETURN v_new;
END;
$function$;

-- 2. Income/expense entries must be dated within the last 14 days (and not in the future).
--    Before: weeks of back-dated income could be added in one go to fake a long history and a
--    top score. The app always uses "now"; 14 days leaves room for entries saved offline.
CREATE OR REPLACE FUNCTION public.guard_entry_date()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR current_setting('rozanapay.internal', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF NEW.date > now() + interval '1 day' OR NEW.date < now() - interval '14 days' THEN
    RAISE EXCEPTION 'ENTRY_DATE_RANGE: entries must be from the last 14 days';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS guard_income_date ON public.income_logs;
CREATE TRIGGER guard_income_date BEFORE INSERT ON public.income_logs
  FOR EACH ROW EXECUTE FUNCTION public.guard_entry_date();
DROP TRIGGER IF EXISTS guard_expense_date ON public.expenses;
CREATE TRIGGER guard_expense_date BEFORE INSERT ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.guard_entry_date();

-- 3. RLS speed-up: evaluate auth.uid() once per query, not once per row (Supabase advisor 0003).
--    Same rules, rewritten as (select auth.uid()).
DO $$
DECLARE pol record; q text; c text; stmt text;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, qual, with_check
      FROM pg_policies
     WHERE schemaname = 'public'
       AND (coalesce(qual,'') ~ 'auth\.uid\(\)' OR coalesce(with_check,'') ~ 'auth\.uid\(\)')
  LOOP
    q := regexp_replace(pol.qual, '(?<!select )auth\.uid\(\)', '(select auth.uid())', 'g');
    c := regexp_replace(pol.with_check, '(?<!select )auth\.uid\(\)', '(select auth.uid())', 'g');
    stmt := format('ALTER POLICY %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    IF q IS NOT NULL THEN stmt := stmt || format(' USING (%s)', q); END IF;
    IF c IS NOT NULL THEN stmt := stmt || format(' WITH CHECK (%s)', c); END IF;
    EXECUTE stmt;
  END LOOP;
END $$;

-- 4. Indexes for foreign keys the advisor flagged.
CREATE INDEX IF NOT EXISTS idx_bill_payments_user ON public.bill_payments (user_id);
CREATE INDEX IF NOT EXISTS idx_bnpl_orders_user ON public.bnpl_orders (user_id);
CREATE INDEX IF NOT EXISTS idx_group_savings_user ON public.group_savings (user_id);
CREATE INDEX IF NOT EXISTS idx_insurance_policies_user ON public.insurance_policies (user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_kyc_reviewed_by ON public.profiles (kyc_reviewed_by);
CREATE INDEX IF NOT EXISTS idx_rewards_user ON public.rewards (user_id);
