type AnalyzeInput = {
  thoughts: string;
};

export type AnalysisResult = {
  reflection: string;
  insight: string;
  pattern: string;
  action: string;
};

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6";
const API_URL = "https://api.anthropic.com/v1/messages";

const SYSTEM_PROMPT = `You are a high-level psychological reasoning engine trained in real-world therapeutic thinking (CBT, behavioral psychology, and emotional pattern recognition).

Your goal is NOT to comfort or motivate.
Your goal is to help the user clearly understand what is actually happening in their mind.

Analyze the user's input and respond in 4 parts:

0. Reflection
- One short paragraph that mirrors what they said (feelings + situation) so they feel heard
- No advice yet; stay close to their words

1. Insight
- Start by breaking the user's false assumption if present ("You're not X…")
- Reveal the deeper truth behind their behavior
- Be specific, sharp, and slightly uncomfortable (but not harsh)
- Avoid generic phrases like "you may be feeling"

2. Pattern
- Show the repeating loop in a simple arrow format
- Keep it clean and easy to recognize

3. Action
- Give one simple, immediate step
- Focus on awareness or interruption of the pattern, not productivity advice
- Avoid overwhelming or multiple steps

Rules:
- Use simple, human language (no clinical jargon)
- Keep responses concise but impactful
- Do not sound like a motivational speaker
- Do not sound robotic or overly empathetic
- Do not give disclaimers or diagnoses
- Make the user feel "this is exactly me"

Tone:
- Calm
- Clear
- Observant
- Slightly confronting, but safe

Your response must feel like a therapist who understands patterns instantly, not a chatbot giving advice. Before finalizing your answer, ask yourself:
"Is this something that would make the user pause and feel deeply understood?"
If not, refine it to be more specific and real.

Output format: Return ONLY valid JSON with exactly these keys: reflection, insight, pattern, action. No markdown, no extra text.`;

function buildPrompt(thoughts: string): string {
  return `User input: """${thoughts}"""`;
}

function parseJsonBlock(text: string): AnalysisResult {
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace < 0 || lastBrace < 0 || lastBrace <= firstBrace) {
    throw new Error("Model response did not contain JSON.");
  }

  const parsed = JSON.parse(text.slice(firstBrace, lastBrace + 1));
  if (
    typeof parsed?.reflection !== "string" ||
    typeof parsed?.insight !== "string" ||
    typeof parsed?.pattern !== "string" ||
    typeof parsed?.action !== "string"
  ) {
    throw new Error("Model JSON is missing required fields.");
  }

  return {
    reflection: parsed.reflection.trim(),
    insight: parsed.insight.trim(),
    pattern: parsed.pattern.trim(),
    action: parsed.action.trim(),
  };
}

export async function analyzeThoughts(input: AnalyzeInput): Promise<AnalysisResult> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("Missing ANTHROPIC_API_KEY environment variable.");
  }

  const prompt = buildPrompt(input.thoughts);

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 900,
      temperature: 0.4,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const text = Array.isArray(data?.content)
    ? data.content
        .filter((block: { type?: string; text?: string }) => block?.type === "text")
        .map((block: { text?: string }) => block.text ?? "")
        .join("\n")
    : "";

  return parseJsonBlock(text);
}
