-- Review-only input for sitemap and promotion. Keep output unpublished while noindex is enabled.
SELECT r.kind,r.slug,'https://'||r.slug||'.xn--b1ajuq0c.com/' AS canonical
FROM private.public_delivery_routes r
JOIN private.public_delivery_receipts receipt USING(slug)
JOIN public.company_profile_publications p ON p.company_id=r.profile_id AND p.slug=r.slug
WHERE r.kind='company' AND p.status='published'
 AND private.verified_company_public_url(r.slug,r.profile_id,p.artifact_revision) IS NOT NULL
 AND private.resolve_company_artifact_candidate(r.slug) IS NOT NULL
ORDER BY r.slug COLLATE "C";
