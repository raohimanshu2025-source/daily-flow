-- The audit log is written only by SECURITY DEFINER functions and read by admins (RLS).
-- Signed-in users never need to change it, so remove those table permissions. RLS already
-- blocked INSERT/UPDATE/DELETE; RLS does not cover TRUNCATE, so the grant itself must go.
REVOKE ALL ON public.audit_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_log TO authenticated;
