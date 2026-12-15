// RepForge: checks that the OPENROUTER_API_KEY secret works, without using any credit.
// It asks OpenRouter about the key itself (GET /api/v1/key); no AI model is run.
// The key is never returned: the reply only says whether OpenRouter accepted it.
// Supabase checks the caller's JWT before this code runs (verify_jwt), so requests
// without the app's key or a signed-in user's token are rejected.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) {
    return reply({ ok: false, message: "OPENROUTER_API_KEY is not set in Edge Function secrets." }, 500);
  }

  try {
    const res = await fetch("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      return reply(
        { ok: false, openrouter_status: res.status, message: "OpenRouter rejected the key." },
        502,
      );
    }
    const { data } = await res.json();
    // Only harmless facts about the key: never the key or its label.
    return reply({
      ok: true,
      message: "OpenRouter accepted the key.",
      is_free_tier: data?.is_free_tier ?? null,
      credit_limit: data?.limit ?? null,
      limit_remaining: data?.limit_remaining ?? null,
      usage: data?.usage ?? null,
    });
  } catch (e) {
    return reply({ ok: false, message: `Couldn't reach OpenRouter: ${(e as Error).message}` }, 502);
  }
});
