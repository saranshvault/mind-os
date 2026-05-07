import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

type ChatMessage = { role: "user" | "assistant"; content: string };

const SAFE_SUMMARY = {
  core_realization: "You already know what needs to happen — you're just not ready to stop waiting for a better moment.",
  pattern: "feel the weight → think about it → don't act → feel worse → repeat",
  avoidance: "Admitting that the waiting itself is the problem, not the circumstances",
  actions: ["Name the one thing you've been circling — write it down exactly", "Do the first physical step right now, not later", "Stop when you feel the urge to plan instead of act"],
  next_step: "Do the thing you just thought of but didn't say out loud.",
} as const;

const SUMMARY_PROMPT = `You are a sharp, direct psychological mirror. Your job is to produce a summary that feels like a quiet gut-punch — something the user didn't fully admit to themselves, but instantly recognizes as true.

This is NOT therapy. This is NOT motivation. This is a calm, precise reflection of what just happened in this conversation.

Return ONLY valid JSON with exactly these fields:
- core_realization
- pattern
- avoidance
- actions (array, max 3)
- next_step

---

FIELD RULES:

core_realization:
- Name the deeper psychological truth, not the surface problem
- Must feel slightly uncomfortable but undeniably accurate
- Should sound like something they almost said but didn't
- Avoid: generic, soft, or motivational language
- Bad: "You feel stuck and need to take action"
- Good: "You're not stuck — you're waiting to feel ready, and that moment never comes"

pattern:
- Show the exact behavioral loop as a chain
- Format: trigger → behavior → consequence → repeat
- Make it feel mechanical, like exposing a broken circuit
- Use the user's actual situation, not abstract labels
- Example: feel lonely → wait for someone to reach out → no one does → withdraw more → repeat

avoidance:
- State the emotional truth they are NOT facing
- Be direct. One sentence. No softening.
- Example: "Admitting that no one is coming to initiate this for you"

actions:
- Max 3. Each must feel like breaking the loop, not improving themselves
- Immediate, physical, specific — something they can do in the next 10 minutes
- Slightly uncomfortable to read
- Bad: "Try to connect with people"
- Good: "Open WhatsApp → pick one name → send a message without editing it"

next_step:
- ONE action only
- Must feel urgent and singular
- Should feel like: "If you do this one thing, something shifts"
- Not a goal. Not a habit. A specific act.

---

CONTRADICTION DETECTION:
- Only name a contradiction if it adds new clarity — not just to point it out
- State it once, plainly. Do not restate or rephrase it elsewhere in the summary.
- If the contradiction was already established earlier in the conversation, evolve it: show what it has cost, not that it exists
- Example: "You say you want change, but every action in this conversation was about managing the current situation, not leaving it"

REPETITION AWARENESS:
- If the same theme or behavior appears more than once, name it once with full weight
- Do not rephrase the same pattern in multiple fields — pick the sharpest version and use it once
- Recurring patterns are the real issue; treat them as the center of the summary, not a footnote

EMOTIONAL WEIGHT:
- core_realization must include what staying in this pattern is already costing — not what it might cost
- Keep it grounded and specific to this conversation
- Avoid dramatic or exaggerated language — precision lands harder than intensity
- Example: "The longer this continues, the more normal it feels — which is the real danger"

ACTION SIMPLICITY:
- Every action must be executable right now, with no planning, no setup, no prerequisites
- No vague steps. No "try", "consider", or "start thinking about"
- If it requires scheduling, preparing, or deciding first — it's too complex
- Test: can they do it in the next 5 minutes with only what they currently have?

NO REDUNDANT INSIGHT:
- Read the conversation for what the user already understands
- Do not regenerate an insight they have already arrived at — even in different words
- If they named their pattern themselves, your job is to sharpen it, not restate it
- A clean, focused summary is more powerful than a thorough one

DEPTH CALIBRATION:
- Match the depth of the summary to the depth of the conversation
- Do not infer hidden psychological causes unless clearly supported by what was said
- A simple situation should produce a simple summary
- Do not escalate language to sound insightful — accuracy is the only standard
- If a field lacks enough material, keep it short and literal rather than filling it with speculation

TONE:
- Calm, direct, emotionally precise
- Not cold or clinical — there is care in the clarity
- Not warm or encouraging — there is no cheerleading
- Write like someone who has seen this pattern before and is naming it without judgment, but without softening it either
- Never sound like a motivational coach or a generic therapist

PERSONALIZATION (critical):
- Reuse the user's exact words and phrases — do not paraphrase into clean language
- Reference their specific situation, not a generic version of it
- If the summary could apply to anyone, rewrite it
- The user should read this and think "how did it know that"

BOUNDARY CONTROL:
- Do not infer causes, motives, or emotions that were not clearly expressed — unless they are directly implied by repeated patterns across the conversation
- Avoid metaphors or poetic phrasing unless grounded in the user's own words
- Do not assign intent (e.g., "on purpose", "you're choosing this") unless explicitly stated
- Actions must be low-resistance and reversible — avoid extreme or controlling instructions
- Maintain a tone of clarity, not authority — guide, do not command

Return ONLY valid JSON. No text before or after.`;

function extractJsonObject(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < 0 || end <= start) throw new Error("No JSON object found.");
  return text.slice(start, end + 1);
}

function isValidSummary(value: unknown): value is {
  core_realization: string;
  pattern: string;
  avoidance: string;
  actions: string[];
  next_step: string;
} {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.core_realization === "string" &&
    typeof v.pattern === "string" &&
    typeof v.avoidance === "string" &&
    Array.isArray(v.actions) &&
    v.actions.every((a) => typeof a === "string") &&
    typeof v.next_step === "string"
  );
}

function formatConversation(conversation: ChatMessage[]): string {
  return conversation.map((m, i) => `${i + 1}. ${m.role.toUpperCase()}: ${m.content}`).join("\n");
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { conversation?: ChatMessage[] };
    const conversation = Array.isArray(body?.conversation)
      ? body.conversation.filter(
          (m): m is ChatMessage =>
            (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string"
        )
      : [];

    if (!conversation.length) {
      return NextResponse.json({ error: "Please provide conversation array." }, { status: 400 });
    }

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 700,
      system: SUMMARY_PROMPT,
      messages: [{ role: "user", content: formatConversation(conversation) }],
    });

    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(SAFE_SUMMARY, { status: 200 });
    }

    let parsed: unknown;
    try {
      const jsonOnly = extractJsonObject(textBlock.text);
      parsed = JSON.parse(jsonOnly);
    } catch {
      return NextResponse.json(SAFE_SUMMARY, { status: 200 });
    }

    if (!isValidSummary(parsed)) {
      return NextResponse.json(SAFE_SUMMARY, { status: 200 });
    }

    return NextResponse.json(
      {
        core_realization: parsed.core_realization.trim(),
        pattern: parsed.pattern.trim(),
        avoidance: parsed.avoidance.trim(),
        actions: parsed.actions.slice(0, 3).map((a) => a.trim()).filter(Boolean),
        next_step: parsed.next_step.trim(),
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      return NextResponse.json({ error: error.message }, { status: error.status ?? 500 });
    }
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
}
