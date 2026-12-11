-- Security audit fixes (2026-12-12).

-- 1. A user's KYC document must be one of their own files (kyc-documents/<user id>/...).
--    Before this, a user could point kyc_doc_url at someone else's file and an admin
--    would open that file as this user's KYC.
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_kyc_doc_own_folder
  CHECK (kyc_doc_url IS NULL OR kyc_doc_url LIKE user_id::text || '/%');

-- 2. KYC bucket: only images/PDF, at most 5 MB (the app already checks this; now the server does too).
UPDATE storage.buckets
   SET file_size_limit = 5242880,
       allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','application/pdf']
 WHERE id = 'kyc-documents';

-- 3. Audit log: app users may add events, but cannot write events that look like
--    server/admin actions. Their entries are prefixed with "client." and metadata is capped.
CREATE OR REPLACE FUNCTION public.log_audit_event(_action text, _entity_type text DEFAULT NULL::text, _entity_id text DEFAULT NULL::text, _metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE new_id uuid; v_action text := left(coalesce(_action, ''), 100); v_meta jsonb := coalesce(_metadata, '{}'::jsonb);
BEGIN
  IF auth.uid() IS NOT NULL
     AND current_setting('rozanapay.internal', true) IS DISTINCT FROM 'on'
     AND NOT public.has_role(auth.uid(), 'admin') THEN
    v_action := 'client.' || v_action;
    IF length(v_meta::text) > 2000 THEN v_meta := jsonb_build_object('truncated', true); END IF;
  END IF;
  INSERT INTO public.audit_log (user_id, action, entity_type, entity_id, metadata)
  VALUES (auth.uid(), v_action, left(_entity_type, 50), left(_entity_id, 100), v_meta)
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$function$;

-- 4. Phone OTP is switched off (FEATURES.phoneLogin = false). The rate-limit functions were
--    callable by anyone, so a stranger could fill the table or lock a phone number out.
--    When an SMS provider is added, call these from an edge function (service role) instead.
REVOKE EXECUTE ON FUNCTION public.check_otp_rate_limit(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_otp_attempt(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_otp_rate_limit(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_otp_attempt(text) TO service_role;

-- 5. Tidy grants: signed-out visitors never need to write these (RLS already blocked it).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.app_settings FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.scorecard_bins FROM anon;
REVOKE ALL ON public.pilot_daily_engagement FROM anon;

-- 6. AI usage limit per user (protects the AI key from being drained by one account).
CREATE TABLE IF NOT EXISTS public.ai_usage (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fn text NOT NULL,
  used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_user_fn_time ON public.ai_usage (user_id, fn, used_at DESC);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own AI usage" ON public.ai_usage FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON public.ai_usage FROM PUBLIC, anon;
GRANT SELECT ON public.ai_usage TO authenticated;
GRANT ALL ON public.ai_usage TO service_role;

-- Returns true and records one use if the caller is under the hourly limit for that function.
CREATE OR REPLACE FUNCTION public.use_ai_quota(_fn text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_uid uuid := auth.uid(); v_limit int; v_used int;
BEGIN
  IF v_uid IS NULL THEN RETURN false; END IF;
  v_limit := CASE _fn WHEN 'chat' THEN 60 WHEN 'voice-log' THEN 60 WHEN 'smart-nudges' THEN 10 ELSE 0 END;
  IF v_limit = 0 THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text || _fn));
  DELETE FROM public.ai_usage WHERE user_id = v_uid AND used_at < now() - interval '1 day';
  SELECT count(*) INTO v_used FROM public.ai_usage
   WHERE user_id = v_uid AND fn = _fn AND used_at > now() - interval '1 hour';
  IF v_used >= v_limit THEN RETURN false; END IF;
  INSERT INTO public.ai_usage (user_id, fn) VALUES (v_uid, _fn);
  RETURN true;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.use_ai_quota(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.use_ai_quota(text) TO authenticated, service_role;
