// RepForge: writes a short motivational summary of one workout with a free OpenRouter model.
//
// - Reads the OpenRouter key from the OPENROUTER_API_KEY secret. The key never leaves the
//   server: the browser calls this function, never OpenRouter.
// - Signed-in users only: Supabase checks the token (verify_jwt), then this function asks
//   Supabase Auth who the caller is and refuses anyone who isn't a signed-in user.
// - Input:  { unit: "kg" | "lb", workout: { name, date, exercises: [{ name, sets: [{ reps, weight }] }] } }
//           weights in kg (how RepForge stores them).
// - Output: { summary, category, model }  or  { error } with a 4xx/5xx status.

const MODELS = [
  "google/gemma-4-31b-it:free",
  "z-ai/glm-5.3:free",
  "nvidia/nemotron-3.5-lightning:free",
];
const CATEGORIES = ["Strength", "Hypertrophy", "Power", "Endurance", "Mixed"] as const;
const LB_PER_KG = 2.20462;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

type SetIn = { reps: number; weight: number };
type ExerciseIn = { name: string; sets: SetIn[] };
type WorkoutIn = { name: string; date: string; exercises: ExerciseIn[] };

/** Keeps only the fields we need, with sane limits, or returns null if the input is unusable. */
function cleanWorkout(raw: unknown): WorkoutIn | null {
  const w = raw as Partial<WorkoutIn> | null;
  if (!w || !Array.isArray(w.exercises)) return null;
  const exercises = w.exercises.slice(0, 20).flatMap((ex) => {
    const name = String(ex?.name ?? "").trim().slice(0, 60);
    const sets = (Array.isArray(ex?.sets) ? ex.sets : []).slice(0, 30).map((s) => ({
      reps: Math.max(0, Math.min(1000, Math.round(Number(s?.reps) || 0))),
      weight: Math.max(0, Math.min(10000, Number(s?.weight) || 0)),
    }));
    return name && sets.length ? [{ name, sets }] : [];
  });
  if (!exercises.length) return null;
  return {
    name: String(w.name ?? "").trim().slice(0, 60) || "Workout",
    date: String(w.date ?? "").slice(0, 10),
    exercises,
  };
}

function describe(w: WorkoutIn, unit: "kg" | "lb"): string {
  const fmt = (kg: number) =>
    kg === 0 ? "bodyweight" : `${Math.round((unit === "kg" ? kg : kg * LB_PER_KG) * 10) / 10} ${unit}`;
  const lines = w.exercises.map(
    (ex) => `- ${ex.name}: ${ex.sets.map((s) => `${s.reps} reps × ${fmt(s.weight)}`).join(", ")}`,
  );
  return `Workout "${w.name}" on ${w.date}:\n${lines.join("\n")}`;
}

/** Pulls {summary, category} out of the model's reply, even if it adds extra text. */
function parseAnswer(text: string): { summary: string; category: string | null } | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const j = JSON.parse(match[0]);
      const summary = String(j.summary ?? "").trim();
      const category = CATEGORIES.find((c) => c.toLowerCase() === String(j.category ?? "").toLowerCase()) ?? null;
      if (summary) return { summary: summary.slice(0, 600), category };
    } catch {
      // fall through to plain text
    }
  }
  const plain = text.replace(/```[a-z]*|```/g, "").trim();
  return plain ? { summary: plain.slice(0, 600), category: null } : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  // 1. Signed-in users only.
  const auth = req.headers.get("Authorization") ?? "";
  const userRes = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: req.headers.get("apikey") ?? "" },
  });
  if (!userRes.ok) return reply({ error: "Please sign in to get a summary." }, 401);

  // 2. The workout.
  let body: { unit?: string; workout?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply({ error: "Send the workout as JSON." }, 400);
  }
  const workout = cleanWorkout(body.workout);
  if (!workout) return reply({ error: "Add at least one exercise with a set first." }, 400);
  const unit = body.unit === "lb" ? "lb" : "kg";

  // 3. Ask a free OpenRouter model (with free fallbacks).
  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) return reply({ error: "The AI isn't set up (missing OPENROUTER_API_KEY)." }, 500);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "RepForge",
      },
      body: JSON.stringify({
        model: MODELS[0],
        models: MODELS,
        max_tokens: 1200,
        // Free models that "think" first can use up the tokens before answering: keep thinking short.
        reasoning: { effort: "low", exclude: true },
        temperature: 0.7,
        messages: [
          {
            role: "system",
            content:
              "You are an upbeat strength coach. Given one gym session, reply with JSON only: " +
              `{"category": one of ${CATEGORIES.join(", ")}, "summary": "2-3 short sentences"}. ` +
              "The summary is a motivational recap of this session: mention the main lifts and " +
              "numbers, praise the effort, no medical advice, no emojis, under 60 words.",
          },
          { role: "user", content: describe(workout, unit) },
        ],
      }),
    });
    if (!res.ok) {
      return reply({ error: `The AI service answered ${res.status}. Try again later.` }, 502);
    }
    const data = await res.json();
    const choice = data?.choices?.[0];
    const answer = parseAnswer(String(choice?.message?.content ?? ""));
    if (!answer) {
      console.error("empty answer", { model: data?.model, finish: choice?.finish_reason, error: data?.error });
      return reply({ error: "The AI sent an empty answer. Try again." }, 502);
    }
    return reply({ ...answer, model: data?.model ?? null });
  } catch (e) {
    const timedOut = (e as Error).name === "AbortError";
    return reply(
      { error: timedOut ? "The AI took too long. Try again." : "Couldn't reach the AI service." },
      timedOut ? 504 : 502,
    );
  } finally {
    clearTimeout(timer);
  }
});
