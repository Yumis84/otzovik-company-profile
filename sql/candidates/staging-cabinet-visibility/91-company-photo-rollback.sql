BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DROP FUNCTION public.unpublish_my_company_media_v2(uuid,text) RESTRICT;
COMMIT;
