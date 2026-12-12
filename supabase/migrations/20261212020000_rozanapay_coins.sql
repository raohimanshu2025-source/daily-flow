-- RozanaPay Coins (2026-12-12): points for good money habits.
-- Coins have NO cash value: they cannot be bought, sold, transferred, withdrawn or turned into
-- money, and they do not affect the RozanaPay Score. They reward habits, never amounts, so
-- typing a bigger income earns nothing extra.
--
--   Income logged on a day (today or yesterday, so offline entries count)  10 / day
--   Every 7 days in a row with income (day 7, 14, 21, ...)                  25 bonus
--   Money lesson finished (5 lessons)                                       10 each, once
--   Says they have their e-Shram card                                       50 once
--   Profile complete (name, age, work, city)                                20 once
--   KYC verified by an admin                                                50 once
--
-- Users cannot write coin rows themselves; only the functions below can, and each award has a
-- unique key so it is given at most once.

CREATE TABLE IF NOT EXISTS public.coin_ledger (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('income_day','streak_7','lesson','eshram','profile','kyc')),
  amount integer NOT NULL CHECK (amount > 0 AND amount <= 100),
  award_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, award_key)
);
CREATE INDEX IF NOT EXISTS coin_ledger_user_time ON public.coin_ledger (user_id, created_at DESC);

ALTER TABLE public.coin_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own coins" ON public.coin_ledger FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins view all coins" ON public.coin_ledger FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
REVOKE ALL ON public.coin_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coin_ledger TO authenticated;
GRANT ALL ON public.coin_ledger TO service_role;

-- Internal: give one award (no-op if already given). Not callable by users.
CREATE OR REPLACE FUNCTION public._grant_coins(_user uuid, _reason text, _amount integer, _key text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  INSERT INTO public.coin_ledger (user_id, reason, amount, award_key)
  VALUES (_user, _reason, _amount, _key)
  ON CONFLICT (user_id, award_key) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n > 0 THEN _amount ELSE 0 END;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public._grant_coins(uuid, text, integer, text) FROM PUBLIC, anon, authenticated;

-- Days in a row (IST) with income, ending on _day.
CREATE OR REPLACE FUNCTION public._income_streak(_user uuid, _day date)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d date := _day; n integer := 0;
BEGIN
  WHILE n < 3660 AND EXISTS (
    SELECT 1 FROM public.income_logs
     WHERE user_id = _user AND (date AT TIME ZONE 'Asia/Kolkata')::date = d
  ) LOOP
    n := n + 1; d := d - 1;
  END LOOP;
  RETURN n;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public._income_streak(uuid, date) FROM PUBLIC, anon, authenticated;

-- After an income entry: 10 coins for that day, +25 on every 7th day in a row.
-- Only for entries dated today or yesterday (IST), so back-dated entries earn nothing.
-- Never blocks the income entry itself.
CREATE OR REPLACE FUNCTION public.coins_on_income()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE day date := (NEW.date AT TIME ZONE 'Asia/Kolkata')::date;
        today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
        streak integer;
BEGIN
  BEGIN
    IF day BETWEEN today - 1 AND today THEN
      PERFORM public._grant_coins(NEW.user_id, 'income_day', 10, 'income:' || day);
      streak := public._income_streak(NEW.user_id, day);
      IF streak > 0 AND streak % 7 = 0 THEN
        PERFORM public._grant_coins(NEW.user_id, 'streak_7', 25, 'streak7:' || day);
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'coins_on_income skipped: %', SQLERRM;
  END;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.coins_on_income() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS coins_on_income ON public.income_logs;
CREATE TRIGGER coins_on_income AFTER INSERT ON public.income_logs
  FOR EACH ROW EXECUTE FUNCTION public.coins_on_income();

-- Called by the app. The server checks every condition itself.
--   'lesson' + lesson id, 'eshram', or 'check' (profile + KYC). Returns coins just given and the balance.
CREATE OR REPLACE FUNCTION public.claim_coins(_reason text, _ref text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); given integer := 0; p record;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF _reason = 'lesson' THEN
    IF _ref IN ('emergency','interest','scams','upi','invest') THEN
      given := given + public._grant_coins(uid, 'lesson', 10, 'lesson:' || _ref);
    END IF;
  ELSIF _reason = 'eshram' THEN
    given := given + public._grant_coins(uid, 'eshram', 50, 'eshram');
  ELSIF _reason = 'check' THEN
    SELECT name, age, occupation, city, kyc_status INTO p FROM public.profiles WHERE user_id = uid;
    IF FOUND THEN
      IF coalesce(trim(p.name),'') <> '' AND p.age IS NOT NULL AND coalesce(trim(p.occupation),'') <> '' AND coalesce(trim(p.city),'') <> '' THEN
        given := given + public._grant_coins(uid, 'profile', 20, 'profile');
      END IF;
      IF p.kyc_status = 'verified' THEN
        given := given + public._grant_coins(uid, 'kyc', 50, 'kyc');
      END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object(
    'given', given,
    'balance', (SELECT coalesce(sum(amount), 0) FROM public.coin_ledger WHERE user_id = uid)
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.claim_coins(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_coins(text, text) TO authenticated;
