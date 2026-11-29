import { createCompanyPublicHandler } from "./staging-company-public-profile.js";

const staging = "https://salmcnhexlftrgtiryyo.supabase.co";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const handler = Deno.env.get("SUPABASE_URL") === staging && serviceKey
  ? createCompanyPublicHandler({ serviceKey })
  : () => new Response("Profile unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
    });

Deno.serve(handler);
