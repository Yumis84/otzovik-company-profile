BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
CREATE FUNCTION public.unpublish_my_company_media_v2(p_company_id uuid,p_storage_object_name text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $rpc$
DECLARE media_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Company unavailable'; END IF;
 PERFORM 1 FROM public.company_memberships
 WHERE company_id=p_company_id AND user_id=auth.uid() AND verification_status='verified' AND role IN ('owner','admin')
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Company unavailable'; END IF;
 UPDATE public.company_media SET status='archived',updated_at=now()
 WHERE company_id=p_company_id AND storage_object_name=p_storage_object_name AND status='published'
 RETURNING id INTO media_id;
 IF media_id IS NULL THEN
  SELECT id INTO media_id FROM public.company_media WHERE company_id=p_company_id AND storage_object_name=p_storage_object_name AND status='archived';
 END IF;
 IF media_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0002', MESSAGE='Published photo unavailable'; END IF;
 RETURN jsonb_build_object('id',media_id,'company_id',p_company_id,'object_name',p_storage_object_name,'status','archived');
END $rpc$;
REVOKE ALL ON FUNCTION public.unpublish_my_company_media_v2(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.unpublish_my_company_media_v2(uuid,text) TO authenticated;
COMMIT;
