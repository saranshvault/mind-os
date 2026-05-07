"use client";

import { useState } from "react";

type AnalyzeResponse = {
  reflection: string;
  validation: string;
  insight: string;
  pattern: string;
  action: string;
  question: string;
};

type ConversationMessage = {
  role: "user" | "assistant";
  content: string;
};

type SessionSummary = {
  core_realization: string;
  pattern: string;
  avoidance: string;
  actions: string[];
  next_step: string;
};

type MemoryEntry = {
  pattern: string;
  theme: string;
  createdAt: string;
};

const font = "Inter, system-ui, -apple-system, sans-serif";

const RETURN_PHRASES = [
  "Notice when this feeling shows up again.",
  "Pay attention to when this pattern returns.",
  "You might recognize this feeling again later.",
  "Come back if this feeling resurfaces.",
  "This may make more sense the next time it appears.",
];

const MEMORY_HINTS = [
  "This feels similar to something that came up before.",
  "You seem to return to this feeling when things slow down.",
  "This pattern feels familiar for you.",
];

const MEMORY_KEY = "mindos_memory";
const MEMORY_LIMIT = 5;

function loadMemory(): MemoryEntry[] {
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    return raw ? (JSON.parse(raw) as MemoryEntry[]) : [];
  } catch {
    return [];
  }
}

function saveMemory(pattern: string, insight: string): void {
  if (!pattern && !insight) return;
  const theme = (insight || pattern).trim().slice(0, 60);
  const entry: MemoryEntry = { pattern, theme, createdAt: new Date().toISOString() };
  const existing = loadMemory();
  const updated = [...existing, entry].slice(-MEMORY_LIMIT);
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(updated));
  } catch {
    // storage unavailable
  }
}

export default function Page() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [error, setError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [conversation, setConversation] = useState<ConversationMessage[]>([]);
  const [showAnswerBox, setShowAnswerBox] = useState(false);
  const [answer, setAnswer] = useState("");
  const [footerText, setFooterText] = useState<string | null>(null);
  const [memoryHint, setMemoryHint] = useState<string | null>(null);

  function toAssistantMessage(data: AnalyzeResponse): string {
    return [
      `reflection: ${data.reflection}`,
      `validation: ${data.validation}`,
      `insight: ${data.insight}`,
      `pattern: ${data.pattern}`,
      `action: ${data.action}`,
      `question: ${data.question}`,
    ].join("\n");
  }

  async function summarizeSession(conv: ConversationMessage[]) {
    if (conv.length < 2) return;
    setLoadingSummary(true);
    setSummaryError("");

    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation: conv }),
      });

      const data = (await res.json()) as SessionSummary & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to summarize session.");

      setSummary({
        core_realization: data.core_realization,
        pattern: data.pattern,
        avoidance: data.avoidance,
        actions: data.actions.slice(0, 3),
        next_step: data.next_step,
      });
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "Summary failed.");
    } finally {
      setLoadingSummary(false);
    }
  }

  async function analyzeText(text: string) {
    setLoading(true);
    setError("");

    try {
      const trimmed = text.trim();
      const history = conversation.slice(-6);
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, history }),
      });

      const data = (await res.json()) as AnalyzeResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to analyze input.");

      setResult({
        reflection: data.reflection,
        validation: data.validation,
        insight: data.insight,
        pattern: data.pattern,
        action: data.action,
        question: data.question,
      });

      const priorMemory = loadMemory();
      if (data.pattern || data.insight) {
        saveMemory(data.pattern ?? "", data.insight ?? "");
      }
      setFooterText(RETURN_PHRASES[Math.floor(Math.random() * RETURN_PHRASES.length)]);
      setMemoryHint(
        priorMemory.length > 0
          ? MEMORY_HINTS[Math.floor(Math.random() * MEMORY_HINTS.length)]
          : null
      );

      const nextConversation: ConversationMessage[] = [
        ...conversation,
        { role: "user", content: trimmed },
        { role: "assistant", content: toAssistantMessage(data) },
      ];
      setConversation(nextConversation);

      setShowAnswerBox(false);
      setAnswer("");
      setInput(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleAnalyze() {
    await analyzeText(input);
  }

  async function handleAnswerSubmit() {
    if (!answer.trim()) return;
    await analyzeText(answer.trim());
  }

  async function handleSummarizeClick() {
    await summarizeSession(conversation);
  }

  async function handleFeedback(feedback: "hit" | "miss" | "generic") {
    if (!result) return;

    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input,
        output: {
          reflection: result.reflection,
          validation: result.validation,
          insight: result.insight,
          pattern: result.pattern,
          action: result.action,
          question: result.question,
        },
        feedback,
      }),
    });
  }

  function buildMainText(data: AnalyzeResponse): string {
    return [data.reflection, data.validation, data.insight]
      .filter(Boolean)
      .join("\n\n");
  }

  const mainText = result ? buildMainText(result) : "";

  return (
    <main style={{ minHeight: "100vh", background: "#F5F5F3", padding: "48px 24px 80px", fontFamily: font }}>
      <div style={{ maxWidth: "768px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "20px" }}>

        {/* Header */}
        <p style={{ margin: 0, fontSize: "13px", fontWeight: 500, color: "#9A9A9A", letterSpacing: "0.08em" }}>
          mind os
        </p>

        {/* Input card */}
        <div style={{ background: "#FFFFFF", borderRadius: "16px", padding: "16px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="What's on your mind..."
            style={{
              width: "100%",
              minHeight: "120px",
              border: "none",
              background: "transparent",
              color: "#1C1C1C",
              padding: "4px 4px 8px",
              resize: "vertical",
              fontSize: "15px",
              lineHeight: "1.75",
              fontFamily: font,
              outline: "none",
              boxSizing: "border-box",
            }}
          />

          <div style={{ display: "flex", gap: "10px", paddingTop: "8px", borderTop: "1px solid #F0EDE8" }}>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={loading || !input.trim()}
              style={{
                border: 0,
                borderRadius: "10px",
                padding: "8px 18px",
                background: "#5A67D8",
                color: "#FFFFFF",
                fontWeight: 600,
                fontSize: "14px",
                cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                opacity: loading || !input.trim() ? 0.45 : 1,
                fontFamily: font,
              }}
            >
              {loading ? "Analyzing..." : "Analyze"}
            </button>
            <button
              type="button"
              onClick={handleSummarizeClick}
              disabled={loadingSummary || conversation.length < 2}
              style={{
                border: "none",
                borderRadius: "10px",
                padding: "8px 18px",
                background: "transparent",
                color: "#5A67D8",
                fontSize: "14px",
                cursor: loadingSummary || conversation.length < 2 ? "not-allowed" : "pointer",
                opacity: loadingSummary || conversation.length < 2 ? 0.35 : 1,
                fontFamily: font,
              }}
            >
              {loadingSummary ? "Summarizing..." : "Summarize Session"}
            </button>
          </div>
        </div>

        {error ? (
          <p style={{ color: "#D14343", margin: 0, fontSize: "14px" }}>{error}</p>
        ) : null}
        {summaryError ? (
          <p style={{ color: "#D14343", margin: 0, fontSize: "14px" }}>{summaryError}</p>
        ) : null}

        {/* Analysis result — pastel blocks */}
        {result ? (
          <>
            {/* Memory hint — shown only when prior sessions exist */}
            {memoryHint ? (
              <p style={{ margin: 0, fontSize: "12px", color: "#B0ADA8", fontStyle: "italic" }}>
                {memoryHint}
              </p>
            ) : null}

            {/* Purple — thought (reflection + validation + insight) */}
            {mainText ? (
              <div style={{ background: "#EDE9FE", borderRadius: "16px", padding: "20px 24px" }}>
                <p style={{ margin: 0, fontSize: "16px", lineHeight: "1.7", color: "#2D2D2D", whiteSpace: "pre-line" }}>
                  {mainText}
                </p>
              </div>
            ) : null}

            {/* Green — pattern */}
            {result.pattern ? (
              <div style={{ background: "#E6F4EA", borderRadius: "16px", padding: "16px 20px" }}>
                <p style={{ margin: 0, fontSize: "14px", lineHeight: "1.6", color: "#2F6F4F" }}>
                  {String(result.pattern).toLowerCase()}
                </p>
              </div>
            ) : null}

            {/* Beige — action */}
            {result.action ? (
              <div style={{ background: "#FBEEDC", borderRadius: "16px", padding: "16px 20px" }}>
                <p style={{ margin: 0, fontSize: "14px", lineHeight: "1.65", color: "#8A5A2B" }}>
                  {result.action}
                </p>
              </div>
            ) : null}

            {/* White — question (primary focus) */}
            {result.question ? (
              <div style={{ background: "#FFFFFF", borderRadius: "16px", padding: "20px 24px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
                <p style={{ margin: 0, fontSize: "18px", fontWeight: 500, lineHeight: "1.6", color: "#1C1C1C" }}>
                  {result.question}
                </p>
              </div>
            ) : null}

            {/* Return trigger footer */}
            {footerText ? (
              <p style={{ margin: 0, marginTop: "8px", fontSize: "12px", color: "#B0ADA8" }}>
                {footerText}
              </p>
            ) : null}

            {/* Answer this */}
            <div>
              <button
                type="button"
                onClick={() => setShowAnswerBox((v) => !v)}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#5A67D8",
                  fontSize: "13px",
                  cursor: "pointer",
                  fontFamily: font,
                  padding: 0,
                }}
              >
                {showAnswerBox ? "Close" : "Answer this →"}
              </button>
            </div>

            {showAnswerBox ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Write your answer..."
                  style={{
                    width: "100%",
                    minHeight: "90px",
                    border: "none",
                    borderRadius: "12px",
                    background: "#FFFFFF",
                    color: "#1C1C1C",
                    padding: "12px 16px",
                    resize: "vertical",
                    fontSize: "15px",
                    lineHeight: "1.75",
                    fontFamily: font,
                    outline: "none",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
                    boxSizing: "border-box",
                  }}
                />
                <button
                  type="button"
                  onClick={handleAnswerSubmit}
                  disabled={loading || !answer.trim()}
                  style={{
                    alignSelf: "flex-start",
                    border: 0,
                    borderRadius: "10px",
                    padding: "8px 18px",
                    background: "#5A67D8",
                    color: "#FFFFFF",
                    fontWeight: 600,
                    fontSize: "14px",
                    cursor: loading || !answer.trim() ? "not-allowed" : "pointer",
                    opacity: loading || !answer.trim() ? 0.45 : 1,
                    fontFamily: font,
                  }}
                >
                  Go deeper
                </button>
              </div>
            ) : null}

            {/* Feedback */}
            <div style={{ display: "flex", gap: "8px" }}>
              {(
                [
                  { key: "hit", label: "👍 This hit" },
                  { key: "miss", label: "👎 This missed" },
                  { key: "generic", label: "⚠️ Too generic" },
                ] as const
              ).map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleFeedback(key)}
                  style={{
                    border: "1px solid #E8E4DE",
                    borderRadius: "8px",
                    padding: "5px 10px",
                    background: "transparent",
                    color: "#6B6B6B",
                    fontSize: "12px",
                    cursor: "pointer",
                    fontFamily: font,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        ) : null}

        {/* Session summary — pastel blocks */}
        {summary ? (
          <>
            <p style={{ margin: 0, fontSize: "11px", color: "#9A9A9A", letterSpacing: "0.1em", textTransform: "uppercase" }}>
              Session
            </p>

            {/* Purple — core realization */}
            {summary.core_realization ? (
              <div style={{ background: "#EDE9FE", borderRadius: "16px", padding: "20px 24px" }}>
                <p style={{ margin: 0, fontSize: "16px", lineHeight: "1.75", color: "#2D2D2D" }}>
                  {summary.core_realization}
                </p>
              </div>
            ) : null}

            {/* Green — pattern */}
            {summary.pattern ? (
              <div style={{ background: "#E6F4EA", borderRadius: "16px", padding: "16px 20px" }}>
                <p style={{ margin: 0, fontSize: "14px", lineHeight: "1.6", color: "#2F6F4F" }}>
                  {String(summary.pattern).toLowerCase()}
                </p>
              </div>
            ) : null}

            {/* Beige — avoidance + actions */}
            {(summary.avoidance || summary.actions.length > 0) ? (
              <div style={{ background: "#FBEEDC", borderRadius: "16px", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "8px" }}>
                {summary.avoidance ? (
                  <p style={{ margin: 0, fontSize: "14px", lineHeight: "1.65", color: "#8A5A2B" }}>
                    {summary.avoidance}
                  </p>
                ) : null}
                {summary.actions.map((act, i) => (
                  <p key={i} style={{ margin: 0, fontSize: "14px", lineHeight: "1.65", color: "#8A5A2B" }}>
                    {act}
                  </p>
                ))}
              </div>
            ) : null}

            {/* White — next step */}
            {summary.next_step ? (
              <div style={{ background: "#FFFFFF", borderRadius: "16px", padding: "20px 24px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
                <p style={{ margin: 0, fontSize: "18px", fontWeight: 500, lineHeight: "1.6", color: "#1C1C1C" }}>
                  {summary.next_step}
                </p>
              </div>
            ) : null}
          </>
        ) : null}

      </div>
    </main>
  );
}
