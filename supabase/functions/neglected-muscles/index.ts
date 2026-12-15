// RepForge: "Which muscle group have you neglected?" from the user's last 7 days.
//
// - Signed-in users only. The function reads the caller's own sets from
//   public.workout_sets with the caller's token, so row-level security returns only
//   their rows. The browser sends no workout data, only today's date.
// - Each exercise is sorted into a muscle group with fixed rules (below), so the answer
//   doesn't depend on the AI. A free OpenRouter model then writes a short tip; if the
//   AI is busy or fails, a built-in tip is used instead.
// - Reads the OpenRouter key from the OPENROUTER_API_KEY secret; it never leaves the server.
// - Input:  { today?: "YYYY-MM-DD" }  (the user's local date; defaults to the server's)
// - Output: { from, to, totalSets, workouts, groups: [{ group, sets, exercises }],
//             neglected: [group, ...], unmatched: [exercise, ...],
//             tip, tipSource: "ai" | "built-in", model }
//           or { error } with a 4xx/5xx status.

const GROUPS = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Core"] as const;
type Group = (typeof GROUPS)[number];

// First matching rule wins, so the specific ones ("leg curl", "leg raise") come first.
const RULES: [RegExp, Group[]][] = [
  [/leg (curl|extension|press)|hamstring curl/, ["Legs"]],
  [/leg raise|knee raise|plank|crunch|sit-?up|\babs?\b|core|russian twist|ab wheel|rollout|hollow|dead ?bug|wood ?chop|pallof/, ["Core"]],
  [/face pull|upright row|lateral raise|side raise|front raise|rear delt|reverse fly|overhead press|shoulder|military|arnold|\bohp\b|push press|landmine press/, ["Shoulders"]],
  [/deadlift|good ?morning/, ["Back", "Legs"]],
  [/\brdl\b|romanian|squat|lunge|leg|calf|calves|hip thrust|glute|step-?up|hamstring|quad|split squat|bridge/, ["Legs"]],
  [/bench|chest|push-?up|press-?up|\bfl(y|ye|yes|ies)\b|pec|\bdips?\b|incline press|decline press/, ["Chest"]],
  [/\brows?\b|pull-?up|chin-?up|\blat\b|lats|pulldown|pull-?down|shrug|back extension|hyperextension|pullover/, ["Back"]],
  [/curl|tricep|pushdown|push-down|skull ?crusher|kickback|close-grip|hammer|bicep|forearm|wrist/, ["Arms"]],
];

const BUILT_IN_TIPS: Record<Group, string> = {
  Chest: "Add 3 sets of bench press or push-ups next session to bring your chest back into the week.",
  Back: "Add 3 sets of rows or pull-ups next session: a strong back balances all your pressing.",
  Shoulders: "Add 3 sets of overhead press or lateral raises next session to keep your shoulders strong.",
  Arms: "Finish your next session with 2-3 sets of curls and triceps pushdowns.",
  Legs: "Make your next session a leg day: squats or lunges, 3-4 sets each.",
  Core: "Add a few sets of planks or hanging knee raises at the end of your next workout.",
};

// Free models, tried in this order: free models are often busy (429) or slow.
const MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "z-ai/glm-5.3:free",
  "meta/muse-ember-1.1:free",
  "nvidia/nemotron-3.5-lightning:free",
];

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

function groupsFor(exercise: string): Group[] {
  const name = exercise.toLowerCase();
  for (const [pattern, groups] of RULES) if (pattern.test(name)) return groups;
  return [];
}

/** "YYYY-MM-DD" n days before the given date. */
function minusDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

type Row = { workout_id: string; workout_date: string; exercise: string; reps: number };

/** One chat call to one OpenRouter model. Returns the text or null. Never returns the key. */
async function askModel(key: string, model: string, system: string, user: string, ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "RepForge" },
      body: JSON.stringify({
        model,
        max_tokens: 1500,
        reasoning: { max_tokens: 400, exclude: true },
        temperature: 0.7,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) {
      console.error("model failed", { model, status: res.status });
      return null;
    }
    const data = await res.json();
    const text = String(data?.choices?.[0]?.message?.content ?? "").trim();
    if (!text) console.error("empty answer", { model, finish: data?.choices?.[0]?.finish_reason });
    return text ? { text, model: String(data?.model ?? model) } : null;
  } catch (e) {
    console.error("model error", { model, timedOut: (e as Error).name === "AbortError" });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Tries the free models in turn for up to ~25 s; null if none answers. */
async function askAi(key: string, system: string, user: string) {
  const deadline = Date.now() + 25_000;
  for (const model of MODELS) {
    const left = deadline - Date.now();
    if (left < 4_000) break;
    const answer = await askModel(key, model, system, user, Math.min(12_000, left));
    if (answer) return answer;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const auth = req.headers.get("Authorization") ?? "";
  const apikey = req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";

  // 1. Signed-in users only.
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
  if (!userRes.ok) return reply({ error: "Please sign in to check your muscle groups." }, 401);

  // 2. The 7-day window, ending on the user's today.
  let body: { today?: string } = {};
  try {
    body = await req.json();
  } catch {
    // no body: use the server's date
  }
  const to = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today ?? ""))
    ? String(body.today)
    : new Date().toISOString().slice(0, 10);
  const from = minusDays(to, 6);

  // 3. The caller's own sets in that window (row-level security applies).
  const params = new URLSearchParams({
    select: "workout_id,workout_date,exercise,reps",
    workout_date: `gte.${from}`,
    order: "workout_date.desc",
    limit: "2000",
  });
  params.append("workout_date", `lte.${to}`);
  const rowsRes = await fetch(`${supabaseUrl}/rest/v1/workout_sets?${params}`, {
    headers: { Authorization: auth, apikey },
  });
  if (!rowsRes.ok) {
    console.error("read failed", { status: rowsRes.status });
    return reply({ error: "Couldn't read your workouts. Try again." }, 502);
  }
  const rows = (await rowsRes.json()) as Row[];

  // 4. Sets per muscle group.
  const sets = new Map<Group, number>(GROUPS.map((g) => [g, 0]));
  const exercises = new Map<Group, Set<string>>(GROUPS.map((g) => [g, new Set<string>()]));
  const unmatched = new Set<string>();
  for (const row of rows) {
    const groups = groupsFor(row.exercise);
    if (!groups.length) unmatched.add(row.exercise);
    for (const g of groups) {
      sets.set(g, sets.get(g)! + 1);
      exercises.get(g)!.add(row.exercise);
    }
  }
  const groups = GROUPS.map((g) => ({ group: g, sets: sets.get(g)!, exercises: [...exercises.get(g)!] }));
  const fewest = Math.min(...groups.map((g) => g.sets));
  const neglected = groups.filter((g) => g.sets === fewest).map((g) => g.group);
  const workouts = new Set(rows.map((r) => r.workout_id)).size;

  // 5. A short tip: from the AI if it answers, else built in.
  let tip = rows.length
    ? BUILT_IN_TIPS[neglected[0]]
    : "No workouts logged in the last 7 days. Start with a full-body session: squat, bench press and rows.";
  let tipSource: "ai" | "built-in" = "built-in";
  let model: string | null = null;
  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (key && rows.length) {
    const ai = await askAi(
      key,
      "You are an encouraging strength coach. Reply with plain text only: 2 short sentences, " +
        "under 45 words, no emojis, no medical advice. Name the neglected muscle group and " +
        "suggest 2 specific exercises with sets and reps for the next session.",
      `Sets per muscle group from ${from} to ${to} (${workouts} workouts):\n` +
        groups.map((g) => `- ${g.group}: ${g.sets} sets${g.exercises.length ? ` (${g.exercises.join(", ")})` : ""}`).join("\n") +
        `\nNeglected: ${neglected.join(", ")}.`,
    );
    if (ai) {
      tip = ai.text.replace(/^["'\s]+|["'\s]+$/g, "").slice(0, 400);
      tipSource = "ai";
      model = ai.model;
    }
  }

  return reply({
    from,
    to,
    totalSets: rows.length,
    workouts,
    groups,
    neglected,
    unmatched: [...unmatched],
    tip,
    tipSource,
    model,
  });
});
