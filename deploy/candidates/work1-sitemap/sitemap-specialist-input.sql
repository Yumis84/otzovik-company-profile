-- Same registry and public projection used by the existing specialist delivery.
SELECT g.profile_kind AS kind, g.slug, 'https://'||g.slug||'.xn--b1ajuq0c.com/' AS canonical
FROM public.profile_slug_registry g
JOIN public.specialist_publication_state s ON s.specialist_id=g.profile_id
WHERE g.profile_kind='specialist' AND s.state='published' AND s.is_active
 AND public.get_public_specialist_v1(g.slug) IS NOT NULL
ORDER BY g.slug COLLATE "C";
