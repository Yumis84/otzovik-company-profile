CREATE TABLE private.company_notification_preferences (
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  preferences jsonb NOT NULL,
  PRIMARY KEY (company_id, user_id)
);
ALTER TABLE private.company_notification_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.company_notification_preferences FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.my_company_notification_preferences_v1(
  p_company_id uuid, p_preferences jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $rpc$
DECLARE
  actor uuid := auth.uid();
  defaults constant jsonb := '{"profile":true,"reviews":true,"billing":true,"system":true,"assistant":true}';
  saved jsonb;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Company unavailable' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.company_memberships
  WHERE company_id = p_company_id AND user_id = actor
    AND role = 'owner' AND verification_status = 'verified'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company unavailable' USING ERRCODE = '42501';
  END IF;

  IF p_preferences IS NULL THEN
    SELECT preferences INTO saved FROM private.company_notification_preferences
    WHERE company_id = p_company_id AND user_id = actor;
    RETURN coalesce(saved, defaults);
  END IF;

  IF jsonb_typeof(p_preferences) <> 'object' THEN
    RAISE EXCEPTION 'Invalid notification preferences' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT FROM jsonb_each(p_preferences) AS setting(key, value)
             WHERE NOT (defaults ? key) OR jsonb_typeof(value) <> 'boolean')
     OR NOT (p_preferences ?& ARRAY['profile','reviews','billing','system','assistant']) THEN
    RAISE EXCEPTION 'Invalid notification preferences' USING ERRCODE = '22023';
  END IF;
  INSERT INTO private.company_notification_preferences (company_id, user_id, preferences)
  VALUES (p_company_id, actor, p_preferences)
  ON CONFLICT (company_id, user_id) DO UPDATE SET preferences = EXCLUDED.preferences;
  RETURN p_preferences;
END
$rpc$;
REVOKE ALL ON FUNCTION public.my_company_notification_preferences_v1(uuid,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_company_notification_preferences_v1(uuid,jsonb) TO authenticated;
