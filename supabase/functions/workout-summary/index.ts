// RepForge: AI help for workouts, with a free OpenRouter model. Two modes:
//   - "summary" (default): a short motivational summary + category of one workout.
//   - "suggest": today's suggested workout, based on the user's recent workouts, with a
//     short motivational summary of it.
//
// - Reads the OpenRouter key from the OPENROUTER_API_KEY secret. The key never leaves the
//   server: the browser calls this function, never OpenRouter.
// - Signed-in users only: Supabase checks the token (verify_jwt), then this function asks
//   Supabase Auth who the caller is and refuses anyone who isn't a signed-in user.
// - Input:  { unit: "kg" | "lb", workout: { name, date, exercises: [{ name, sets: [{ reps, weight }] }] } }
//           weights in kg (how RepForge stores them).
// - Output: { summary, category, model }  or  { error } with a 4xx/5xx status.
// - Suggest input:  { mode: "suggest", unit, today: "YYYY-MM-DD", history: [workout, ...] }
//   Suggest output: { name, category, summary, exercises: [{ name, sets: [{ reps, weight }] }], model }
//                   weights in kg.

// Free models, tried in this order: free models are often busy (429) or slow.
const MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "z-ai/glm-5.3:free",
  "meta/muse-ember-1.1:free",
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

type AiResult = { text: string; model: string | null } | { error: string; status: number };

/** One chat call to one OpenRouter model. Never returns the key. */
async function askModel(key: string, model: string, system: string, user: string, ms: number): Promise<AiResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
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
        model,
        max_tokens: 2500,
        // Free models that "think" first can use up all the tokens before answering:
        // cap the thinking and leave the rest for the answer.
        reasoning: { max_tokens: 500, exclude: true },
        temperature: 0.7,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) {
      console.error("model failed", { model, status: res.status });
      return { error: `The AI service answered ${res.status}. Try again later.`, status: 502 };
    }
    const data = await res.json();
    const choice = data?.choices?.[0];
    const text = String(choice?.message?.content ?? "").trim();
    if (!text) {
      console.error("empty answer", { model: data?.model, finish: choice?.finish_reason, error: data?.error });
      return { error: "The AI sent an empty answer. Try again.", status: 502 };
    }
    return { text, model: data?.model ?? model };
  } catch (e) {
    const timedOut = (e as Error).name === "AbortError";
    console.error("model error", { model, timedOut });
    return timedOut
      ? { error: "The AI took too long. Try again.", status: 504 }
      : { error: "Couldn't reach the AI service.", status: 502 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks the free models one after another until one gives a usable answer
 * (free models are often busy). Gives up after about 50 seconds in total.
 */
async function askAi(
  key: string,
  system: string,
  user: string,
  usable: (text: string) => boolean = () => true,
): Promise<AiResult> {
  const deadline = Date.now() + 50_000;
  let last: AiResult = { error: "The AI didn't answer. Try again.", status: 502 };
  for (const model of MODELS) {
    const left = deadline - Date.now();
    if (left < 5_000) break;
    const result = await askModel(key, model, system, user, Math.min(15_000, left));
    if ("text" in result && usable(result.text)) return result;
    if ("text" in result) {
      console.error("unusable answer", { model, start: result.text.slice(0, 200) });
      last = { error: "The AI's answer couldn't be read. Try again.", status: 502 };
    } else {
      last = result;
    }
  }
  return last;
}

/** Turns the model's suggested workout into clean data (weights converted to kg). */
function parseSuggestion(text: string, unit: "kg" | "lb") {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(match[0]);
  } catch {
    return null;
  }
  const toKg = (n: number) => Math.round((unit === "lb" ? n / LB_PER_KG : n) * 1000) / 1000;
  const exercises = (Array.isArray(j.exercises) ? j.exercises : []).slice(0, 8).flatMap((ex) => {
    const e = ex as { name?: unknown; sets?: unknown; reps?: unknown; weight?: unknown };
    const name = String(e?.name ?? "").trim().slice(0, 60);
    let sets = Array.isArray(e?.sets) ? e.sets : [];
    // Accept {sets: 3, reps: 8, weight: 60} as well as a list of sets.
    if (!sets.length && Number(e?.sets) > 0) {
      sets = Array.from({ length: Math.min(6, Number(e.sets)) }, () => ({ reps: e.reps, weight: e.weight }));
    }
    const clean = sets.slice(0, 6).map((s) => {
      const x = s as { reps?: unknown; weight?: unknown };
      return {
        reps: Math.max(1, Math.min(100, Math.round(Number(x?.reps) || 8))),
        weight: Math.max(0, Math.min(10000, toKg(Number(x?.weight) || 0))),
      };
    });
    return name && clean.length ? [{ name, sets: clean }] : [];
  });
  if (!exercises.length) return null;
  const category = CATEGORIES.find((c) => c.toLowerCase() === String(j.category ?? "").toLowerCase()) ?? null;
  return {
    name: String(j.name ?? "").trim().slice(0, 60) || "Today's workout",
    category,
    summary: String(j.summary ?? "").trim().slice(0, 600),
    exercises,
  };
}

async function suggest(key: string, body: { unit?: string; today?: string; history?: unknown }) {
  const unit = body.unit === "lb" ? "lb" : "kg";
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today)) ? String(body.today) : new Date().toISOString().slice(0, 10);
  const history = (Array.isArray(body.history) ? body.history : [])
    .slice(0, 6)
    .map(cleanWorkout)
    .filter((w): w is WorkoutIn => w !== null);
  const historyText = history.length
    ? history.map((w) => describe(w, unit)).join("\n\n")
    : "No workouts logged yet: this is a beginner's first session.";

  const ai = await askAi(
    key,
    "You are an upbeat strength coach. Suggest ONE gym workout for today based on the user's " +
      "recent sessions: train muscle groups that rested longest, use exercises they already do " +
      "where it makes sense, and add a small, safe progression (about 2.5% more weight or 1 more rep) " +
      "on lifts they did recently. 3 to 5 exercises, 2 to 4 sets each. Bodyweight exercises use weight 0. " +
      `Weights are in ${unit}. Reply with JSON only: ` +
      `{"name": "short workout name", "category": one of ${CATEGORIES.join(", ")}, ` +
      `"summary": "2 short motivational sentences on what today is about and why", ` +
      `"exercises": [{"name": "Exercise", "sets": [{"reps": 8, "weight": 60}, {"reps": 8, "weight": 60}, {"reps": 8, "weight": 60}]}]}. ` +
      "\"sets\" lists every set separately: 2 to 4 entries per exercise. " +
      "No medical advice, no emojis.",
    `Today is ${today}. Recent workouts (newest first):\n\n${historyText}`,
    (text) => parseSuggestion(text, unit) !== null,
  );
  if ("error" in ai) return reply({ error: ai.error }, ai.status);
  const suggestion = parseSuggestion(ai.text, unit);
  if (!suggestion) return reply({ error: "The AI's suggestion couldn't be read. Try again." }, 502);
  return reply({ ...suggestion, model: ai.model });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  // 1. Signed-in users only.
  const auth = req.headers.get("Authorization") ?? "";
  const userRes = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: req.headers.get("apikey") ?? "" },
  });
  if (!userRes.ok) return reply({ error: "Please sign in to use the AI." }, 401);

  // 2. The workout.
  let body: { mode?: string; unit?: string; workout?: unknown; today?: string; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply({ error: "Send the workout as JSON." }, 400);
  }
  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) return reply({ error: "The AI isn't set up (missing OPENROUTER_API_KEY)." }, 500);

  // 3a. Today's suggestion.
  if (body.mode === "suggest") return await suggest(key, body);

  // 3b. Summary of one workout.
  const workout = cleanWorkout(body.workout);
  if (!workout) return reply({ error: "Add at least one exercise with a set first." }, 400);
  const unit = body.unit === "lb" ? "lb" : "kg";

  const ai = await askAi(
    key,
    "You are an upbeat strength coach. Given one gym session, reply with JSON only: " +
      `{"category": one of ${CATEGORIES.join(", ")}, "summary": "2-3 short sentences"}. ` +
      "The summary is a motivational recap of this session: mention the main lifts and " +
      "numbers, praise the effort, no medical advice, no emojis, under 60 words.",
    describe(workout, unit),
  );
  if ("error" in ai) return reply({ error: ai.error }, ai.status);
  const answer = parseAnswer(ai.text);
  if (!answer) return reply({ error: "The AI sent an empty answer. Try again." }, 502);
  return reply({ ...answer, model: ai.model });
});
