-- Candidate for staging review. User-level DELETE remains revoked by step 48.
-- Trusted company erasure must still be able to cascade through media rows.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP TRIGGER company_media_purge_guard ON public.company_media;
CREATE TRIGGER company_media_purge_guard BEFORE UPDATE ON public.company_media
FOR EACH ROW EXECUTE FUNCTION private.guard_company_media_purge();
COMMIT;
