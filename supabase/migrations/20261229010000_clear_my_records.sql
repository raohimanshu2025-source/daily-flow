-- "Delete all my records" (My account screen): the signed-in person removes every income, expense,
-- savings and trash entry at once and keeps the account. Permanent, nothing goes to Trash.
-- Not touched: profile, KYC, Coins (awards are once per day, so clearing cannot earn them again),
-- loans and the loan ledger, and loan transactions.
CREATE OR REPLACE FUNCTION public.clear_my_records()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  n_income int; n_expense int; n_goals int; n_trash int;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'NOT_SIGNED_IN'; END IF;

  DELETE FROM public.income_logs WHERE user_id = uid;
  GET DIAGNOSTICS n_income = ROW_COUNT;
  DELETE FROM public.expenses WHERE user_id = uid;
  GET DIAGNOSTICS n_expense = ROW_COUNT;
  DELETE FROM public.savings_goals WHERE user_id = uid;
  GET DIAGNOSTICS n_goals = ROW_COUNT;
  DELETE FROM public.trash WHERE user_id = uid;
  GET DIAGNOSTICS n_trash = ROW_COUNT;
  DELETE FROM public.transactions WHERE user_id = uid AND type IN ('income', 'expense', 'savings');
  DELETE FROM public.notifications WHERE user_id = uid; -- tips can mention amounts
  DELETE FROM public.credit_score_history WHERE user_id = uid;

  -- The Score is an estimate from these records, so work it out again without them.
  IF EXISTS (SELECT 1 FROM public.profiles WHERE user_id = uid) THEN
    PERFORM public.compute_credit_score(uid);
  END IF;

  PERFORM set_config('rozanapay.internal', 'on', true);
  PERFORM public.log_audit_event('records.cleared', 'user', uid::text,
    jsonb_build_object('income', n_income, 'expenses', n_expense, 'goals', n_goals, 'trash', n_trash));
  PERFORM set_config('rozanapay.internal', 'off', true);

  RETURN jsonb_build_object('ok', true, 'income', n_income, 'expenses', n_expense, 'goals', n_goals, 'trash', n_trash);
END;
$$;

REVOKE ALL ON FUNCTION public.clear_my_records() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_my_records() TO authenticated;
