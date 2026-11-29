-- Preserve the archived row as a tombstone so the path can never be registered again.
ALTER TABLE public.company_media ADD COLUMN purge_requested_at timestamptz;
REVOKE INSERT, UPDATE, DELETE ON public.company_media FROM authenticated, anon;
-- Existing cabinet register/unpublish use their SECURITY DEFINER RPCs.

CREATE FUNCTION media_internal.company_media_purge_path(p_name text, p_pending boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS (SELECT FROM public.company_media m
   WHERE m.storage_object_name=p_name AND m.purge_requested_at IS NOT NULL
   AND (NOT p_pending OR (m.status='archived' AND EXISTS (
     SELECT FROM public.company_memberships u WHERE u.company_id=m.company_id
     AND u.user_id=auth.uid() AND u.role IN ('owner','admin') AND u.verification_status='verified'))))
$$;
REVOKE ALL ON FUNCTION media_internal.company_media_purge_path(text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION media_internal.company_media_purge_path(text,boolean) TO anon,authenticated;
CREATE POLICY company_purge_delete_only ON storage.objects AS RESTRICTIVE FOR DELETE TO anon, authenticated
 USING (bucket_id<>'company-media' OR media_internal.company_media_purge_path(name,true));
CREATE POLICY company_purge_no_path_reuse ON storage.objects AS RESTRICTIVE FOR INSERT TO anon, authenticated
 WITH CHECK (bucket_id<>'company-media' OR NOT media_internal.company_media_purge_path(name,false));
CREATE POLICY company_purge_no_path_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon, authenticated
 USING (bucket_id<>'company-media') WITH CHECK (bucket_id<>'company-media');

CREATE FUNCTION private.guard_company_media_purge() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.purge_requested_at IS NOT NULL THEN
  RAISE EXCEPTION 'Archived deletion path is reserved' USING ERRCODE='55000';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER company_media_purge_guard BEFORE UPDATE OR DELETE ON public.company_media
FOR EACH ROW EXECUTE FUNCTION private.guard_company_media_purge();

CREATE FUNCTION public.prepare_my_company_photo_purge(p_company_id uuid,p_media_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE media public.company_media%ROWTYPE;
BEGIN
 IF NOT EXISTS (SELECT FROM public.company_memberships WHERE company_id=p_company_id
   AND user_id=auth.uid() AND verification_status='verified' AND role IN ('owner','admin')) THEN
  RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM public.companies WHERE id=p_company_id FOR UPDATE;
 PERFORM 1 FROM public.company_memberships WHERE company_id=p_company_id
   AND user_id=auth.uid() AND verification_status='verified' AND role IN ('owner','admin') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO media FROM public.company_media WHERE id=p_media_id AND company_id=p_company_id FOR UPDATE;
 IF NOT FOUND OR media.status<>'archived' THEN
  RAISE EXCEPTION 'Сначала снимите фотографию с публикации.' USING ERRCODE='P0002';
 END IF;
 IF EXISTS (SELECT FROM private.company_publish_attempt_candidate a
   WHERE a.company_id=p_company_id AND a.state IN ('queued','building','published')
   AND (a.snapshot->'media') @> jsonb_build_array(jsonb_build_object('object_name',media.storage_object_name))) THEN
  RAISE EXCEPTION 'Фотография используется в снимке публикации.' USING ERRCODE='PT409';
 END IF;
 IF media.purge_requested_at IS NULL THEN
  UPDATE public.company_media SET purge_requested_at=clock_timestamp() WHERE id=media.id;
 END IF;
 RETURN jsonb_build_object('object_name',media.storage_object_name,'deleted',
   NOT EXISTS(SELECT FROM storage.objects WHERE bucket_id='company-media' AND name=media.storage_object_name));
END $$;
REVOKE ALL ON FUNCTION public.prepare_my_company_photo_purge(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.prepare_my_company_photo_purge(uuid,uuid) TO authenticated;

-- The specialist gateway already serializes delete and publish by profile.
-- Include inactive published revisions because they can be reactivated.
CREATE FUNCTION private.guard_specialist_media_delete_reference() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.state='deleting' AND EXISTS (
  SELECT FROM public.specialist_media m
  JOIN public.specialist_publication_state s ON s.specialist_id=m.specialist_id AND s.state='published'
  JOIN public.specialist_revision_details_v1 d ON d.specialist_id=s.specialist_id AND d.revision_id=s.published_revision_id
  WHERE m.specialist_id=NEW.profile_id AND m.object_name=NEW.object_name
    AND d.items @> jsonb_build_array(jsonb_build_object('type','photo','id',m.id::text))
 ) THEN
  RAISE EXCEPTION 'Remove the photo from the published revision first' USING ERRCODE='PT409';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_specialist_media_delete_reference() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER specialist_media_delete_reference BEFORE INSERT OR UPDATE OF state ON public.specialist_upload_reservations
FOR EACH ROW EXECUTE FUNCTION private.guard_specialist_media_delete_reference();

CREATE FUNCTION public.list_my_company_photo_archive(p_company_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'storage_object_name',m.storage_object_name,
   'media_type',m.media_type,'purge_requested_at',m.purge_requested_at) ORDER BY m.updated_at DESC,m.id),'[]')
 FROM public.company_media m
 WHERE m.company_id=p_company_id AND m.status='archived'
   AND (m.purge_requested_at IS NULL OR EXISTS (
     SELECT FROM storage.objects o WHERE o.bucket_id='company-media' AND o.name=m.storage_object_name))
   AND EXISTS (SELECT FROM public.company_memberships u WHERE u.company_id=p_company_id
       AND u.user_id=auth.uid() AND u.role IN ('owner','admin') AND u.verification_status='verified')
$$;
REVOKE ALL ON FUNCTION public.list_my_company_photo_archive(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.list_my_company_photo_archive(uuid) TO authenticated;
