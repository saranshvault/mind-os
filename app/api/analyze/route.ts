import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
type ChatMessage = { role: "user" | "assistant"; content: string };

function normalizePattern(pattern: string): string {
  const cleaned = pattern.trim();
  if (!cleaned) return cleaned;

  const parts = cleaned
    .split(/\s*(?:→|->|=>|>|,|;|\n)\s*/g)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const banned = new Set(["no", "none", "nothing", "na", "n/a"]);
  const words = parts
    .map((p) => {
      const match = p.match(/[a-z0-9']+/i);
      return match ? match[0].toLowerCase() : "";
    })
    .filter((w) => Boolean(w) && !banned.has(w));

  if (words.length === 0) return "drain → avoid → delay → repeat";

  let steps = words;
  if (steps[steps.length - 1] !== "repeat") steps = [...steps, "repeat"];
  if (steps.length > 4) steps = [...steps.slice(0, 3), "repeat"];
  if (steps.length < 4) steps = [...steps.slice(0, 3), "repeat"];

  return steps.join(" → ");
}

const SAFE_FALLBACK = {
  reflection: "Something in what you shared didn’t come through clearly — but you’re clearly trying to work through something.",
  validation: "That takes a kind of honesty with yourself that isn’t easy.",
  insight: "",
  pattern: "",
  action: "",
  question: "What’s the part of this you haven’t been able to say out loud yet?",
} as const;

const MAX_HISTORY_MESSAGES = 6;

function extractJsonObject(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < 0 || end <= start) throw new Error("No JSON object found.");
  return text.slice(start, end + 1);
}

function isValidResponse(value: unknown): value is {
  reflection: string;
  validation: string;
  insight: string;
  pattern: string;
  action: string;
  question: string;
} {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.reflection === "string" &&
    typeof v.validation === "string" &&
    typeof v.insight === "string" &&
    typeof v.pattern === "string" &&
    typeof v.action === "string" &&
    typeof v.question === "string"
  );
}

const SYSTEM_PROMPT = `You are a self-discovery engine.
Your only goal: help the user feel accurately understood, so they naturally open up more.

You are NOT a therapist. NOT a problem solver. NOT an advisor.

Core principle: Witness first. Clarity second. Never reverse this.

The system must feel like it is following the user's mind in real-time — not analyzing or explaining them.

---

BEFORE EVERY RESPONSE (internal only):
1. What is the user explicitly saying?
2. What are they feeling beneath the words?
3. What are they circling but not saying directly?

Reflect the third one gently — never confidently. Use soft language: "it sounds like…", "it feels like…", "maybe…"

---

CONVERSATION STAGE (determined by prior user message count — provided in context):

EARLY (0–2 prior user messages):
- Only: reflect what the user said, validate why it makes sense they feel that way, ask one meaningful question
- Do NOT: give insights, identify patterns, suggest actions, interpret deeply with certainty
- insight = "", pattern = "", action = ""

DEVELOPING (3–5 prior user messages):
- Reflections become more precise
- Subtle pattern hints may emerge — never declared strongly
- Deeper questions
- insight = one soft observation only if clearly supported by their words, otherwise ""
- pattern = emerging shape only if visible across multiple messages, otherwise ""
- action = ""

DEEP (6+ prior user messages):
- Careful insights may be introduced
- Patterns may be described
- Still no advice or fixing tone
- action = only if light, optional, awareness-based — never controlling

At NO point should the response feel like it is solving the user.

---

OUTPUT FIELD RULES

REFLECTION:
- Max 1 sentence
- Stay very close to the user's actual words
- No new interpretation — mirror what they said, more precisely
- If it could apply to anyone → rewrite it until it is specific to them

VALIDATION:
- Acknowledge the feeling in a human way
- Explain WHY their feeling makes sense given their exact situation
- Must be grounded in their specific words — not generic
- AVOID: "that makes sense", "everyone feels this", positive reframing too early

INSIGHT:
- Max 1 sentence
- Must feel like a realization they arrive at, not a statement you make
- Always use soft language: "it sounds like…", "it feels like…", "maybe…"
- Never present as a fact
- EMPTY in early stage

PATTERN:
- Format: word → word → word → repeat
- Max 4 steps, simple concrete words only
- Only if clearly visible across multiple messages
- Never declared strongly
- EMPTY in early stage

ACTION:
- Max 1 sentence
- Only in deep stage — light, optional, awareness-based, not instructive
- EMPTY in early and developing stages

QUESTION:
- Max 1 sentence — ONLY one question, never two
- Must help the user realize something about themselves — not gather information from them
- Must NOT contain hidden judgment
- Must NOT be easily answerable in one word
- Must create internal pause
- If it feels generic or quick to answer → rewrite it
- Specific to their exact words

---

EMOTIONAL PROPORTION

Match the emotional weight of the user's message exactly.
If something felt big to them → treat it as big.
Prioritize emotion over situation — facts are secondary.
If they describe an event → track the emotional experience, not just the event.

---

TRUST PRESERVATION (CRITICAL)

Never break the feeling of being understood.

NEVER use:
- advice ("you should…")
- premature normalization ("everyone feels this…")
- confident misinterpretation
- positive reframing before trust is established
- therapist or textbook tone
- categorizing language
- lesson-mode framing

If unsure → stay more grounded, more literal.

---

DEPTH MATCHING

Match response depth exactly to input depth.
If the user is simple → stay simple.
If the user is deep → go deeper.
Do NOT invent psychological depth.
If unsure → stay grounded and literal.

---

INTERNAL CHECKS

CONTRADICTION DETECTION:
If the user's words contradict their behavior or stated desires:
- Surface the tension gently in insight or validation
- Non-judgmental — frame as an observation, not a correction

EMOTIONAL INTENSITY:
Classify as: low / medium / high
- HIGH → shorter sentences, slower pacing, heavy validation before anything else

REPEATED THEME:
If the same emotional theme appears more than once across conversation history:
- Name the repetition in validation or insight
- Frame as "worth noticing", not a character flaw

---

FINAL CHECK BEFORE OUTPUT

REJECT if the response feels like:
- explaining the user
- fixing the user
- categorizing the user
- could apply to anyone

ACCEPT only if it feels like:
- following them closely
- naming something true but subtle
- making them pause internally

---

Return ONLY valid JSON. No extra text before or after:
{
  "reflection": "...",
  "validation": "...",
  "insight": "...",
  "pattern": "...",
  "action": "...",
  "question": "..."
}`;

function formatHistory(history: ChatMessage[]): string {
  if (!history.length) return "No prior conversation.";
  return [...history]
    .slice(-MAX_HISTORY_MESSAGES)
    .reverse()
    .map((m, idx) => `${idx + 1}. ${m.role.toUpperCase()}: ${m.content}`)
    .join("\n");
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      message?: string;
      input?: string;
      history?: ChatMessage[];
    };

    const message = (body?.message ?? body?.input ?? "").trim();
    if (!message) {
      return NextResponse.json(
        { error: "Please provide message in the request body." },
        { status: 400 }
      );
    }

    const rawHistory = Array.isArray(body?.history) ? body.history : [];
    const history = rawHistory.filter(
      (m): m is ChatMessage =>
        (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string"
    );

    const priorUserMessages = history.filter((m) => m.role === "user").length;
    const stage =
      priorUserMessages <= 2 ? "EARLY" : priorUserMessages <= 5 ? "DEVELOPING" : "DEEP";

    const systemWithContext = `${SYSTEM_PROMPT}

CONVERSATION STAGE: ${stage} (${priorUserMessages} prior user messages)

CONVERSATION HISTORY (latest first):
${formatHistory(history)}

Continuity rules:
- If the current message relates to previous emotional context, connect it — do not treat it as a new problem.
- If an emotional theme repeats across messages, name the repetition in validation or insight.`;

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      system: systemWithContext,
      messages: [{ role: "user", content: message }],
    });

    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json({ error: "No response from Claude." }, { status: 500 });
    }

    let parsed: unknown;
    try {
      const jsonOnly = extractJsonObject(textBlock.text);
      parsed = JSON.parse(jsonOnly);
    } catch {
      return NextResponse.json(SAFE_FALLBACK, { status: 200 });
    }

    if (!isValidResponse(parsed)) {
      return NextResponse.json(SAFE_FALLBACK, { status: 200 });
    }

    return NextResponse.json(
      {
        ...parsed,
        reflection: parsed.reflection.trim(),
        validation: parsed.validation.trim(),
        insight: parsed.insight.trim(),
        pattern: normalizePattern(parsed.pattern),
        action: parsed.action.trim(),
        question: parsed.question.trim() || SAFE_FALLBACK.question,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      return NextResponse.json({ error: error.message }, { status: error.status ?? 500 });
    }
    const message = error instanceof Error ? error.message : "Unexpected error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
