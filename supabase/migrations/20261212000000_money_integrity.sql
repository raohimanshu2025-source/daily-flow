-- Money integrity (2026-12-12)
-- 1. Server-side amount limits: no zero/negative or absurd amounts, so nobody can inflate
--    income (and with it the credit score) by writing to the API directly.
--    Amounts are whole rupees (integer columns). Existing rows were checked first: none violate.
-- 2. add_to_savings(): one atomic, idempotent step for "add money to a savings goal",
--    replacing the client's read-then-write (which could lose or double an amount).

ALTER TABLE public.income_logs
  ADD CONSTRAINT income_logs_amount_range CHECK (amount > 0 AND amount <= 100000);
ALTER TABLE public.expenses
  ADD CONSTRAINT expenses_amount_range CHECK (amount > 0 AND amount <= 100000);
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_amount_range CHECK (amount > 0 AND amount <= 10000000);
ALTER TABLE public.savings_goals
  ADD CONSTRAINT savings_goals_amounts_range CHECK (
    current_amount >= 0 AND current_amount <= 10000000
    AND target_amount > 0 AND target_amount <= 10000000
    AND auto_save_amount >= 0 AND auto_save_amount <= 100000
  );

-- Runs as the caller (SECURITY INVOKER): row-level security still decides which goal
-- and transaction rows the user may touch. The whole function is one transaction.
CREATE OR REPLACE FUNCTION public.add_to_savings(p_goal_id uuid, p_amount integer, p_tx_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_new integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'Amount must be between 1 and 100000';
  END IF;

  -- Already recorded (a retry of the same tap): do nothing, return the current total.
  IF EXISTS (SELECT 1 FROM public.transactions WHERE id = p_tx_id) THEN
    SELECT current_amount INTO v_new FROM public.savings_goals WHERE id = p_goal_id AND user_id = v_uid;
    RETURN v_new;
  END IF;

  UPDATE public.savings_goals
     SET current_amount = current_amount + p_amount
   WHERE id = p_goal_id AND user_id = v_uid
  RETURNING current_amount, name INTO v_new, v_name;
  IF NOT FOUND THEN RAISE EXCEPTION 'Goal not found'; END IF;

  INSERT INTO public.transactions (id, user_id, type, amount, description)
  VALUES (p_tx_id, v_uid, 'savings', p_amount, 'Saved to ' || v_name);

  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.add_to_savings(uuid, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_to_savings(uuid, integer, uuid) TO authenticated;
