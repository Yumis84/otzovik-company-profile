# Staging delivery reconstruction

Apply 40, 41, 42 and 43 together after 20 and 30. 40 and 41 implement the route and receipt contracts used by the existing inactive shell and discovery query. This is a reconstruction from those consumers. Route entries and receipts are private and empty at install. Only a trusted operator may record a receipt after checking the published revision, bytes and canonical HTTPS route through the existing delivery path. Keep the delivery flag off until that check succeeds. The company activity RPC requires a matching route receipt and preserves the publication, slug and related content.

Rollback before adding routes or receipts: drop the activity RPC and verified URL helper with RESTRICT, restore the public company getter from step 20, then drop receipts and routes with RESTRICT. Stop if either table contains data. Keep the earlier 20 and 30 rollback independent.

The discovery queries consume current active records. Verify membership against the live publisher before updating its sitemap. Keep the staging preview noindex.
