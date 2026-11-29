-- Staging discovery input only. Keep this output within the noindex staging deployment.
SELECT r.kind, r.slug, verified.public_url AS canonical
FROM private.public_delivery_routes r
JOIN public.company_profile_publications p
  ON p.company_id = r.profile_id AND p.slug = r.slug
CROSS JOIN LATERAL (
  SELECT private.verified_company_public_url(r.slug, r.profile_id, p.artifact_revision) AS public_url
) verified
WHERE r.kind = 'company' AND p.status = 'published'
  AND verified.public_url LIKE 'https://salmcnhexlftrgtiryyo.supabase.co/functions/v1/company-public-profile/%'
ORDER BY r.slug COLLATE "C";
