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
    console.log("SUMMARY TRIGGERED");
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
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: trimmed, history }),
      });

      const data = (await res.json()) as AnalyzeResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to analyze input.");
      }

      setResult({
        reflection: data.reflection,
        validation: data.validation,
        insight: data.insight,
        pattern: data.pattern,
        action: data.action,
        question: data.question,
      });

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
      headers: {
        "Content-Type": "application/json",
      },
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

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        background: "#0b0b0d",
        color: "#f2f2f2",
        padding: "24px",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "680px",
          background: "#121216",
          border: "1px solid #262631",
          borderRadius: "14px",
          padding: "20px",
        }}
      >
        <h1 style={{ marginTop: 0, marginBottom: "10px" }}>Mind OS</h1>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type what is on your mind..."
          style={{
            width: "100%",
            minHeight: "140px",
            borderRadius: "10px",
            border: "1px solid #313141",
            background: "#0f0f14",
            color: "#f2f2f2",
            padding: "12px",
            resize: "vertical",
            marginBottom: "12px",
          }}
        />
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={loading || !input.trim()}
          style={{
            border: 0,
            borderRadius: "10px",
            padding: "10px 16px",
            background: "#d7e6ff",
            color: "#101526",
            fontWeight: 600,
            cursor: loading || !input.trim() ? "not-allowed" : "pointer",
            opacity: loading || !input.trim() ? 0.6 : 1,
          }}
        >
          {loading ? "Analyzing..." : "Analyze"}
        </button>
        <button
          type="button"
          onClick={handleSummarizeClick}
          disabled={loadingSummary || conversation.length < 2}
          style={{
            marginLeft: "10px",
            border: "1px solid #2b3140",
            borderRadius: "10px",
            padding: "10px 16px",
            background: "#141823",
            color: "#dbe6ff",
            fontWeight: 600,
            cursor: loadingSummary || conversation.length < 2 ? "not-allowed" : "pointer",
            opacity: loadingSummary || conversation.length < 2 ? 0.6 : 1,
          }}
        >
          {loadingSummary ? "Summarizing..." : "Summarize Session"}
        </button>

        {error ? <p style={{ color: "#ff9c9c", marginTop: "12px" }}>{error}</p> : null}
        {summaryError ? <p style={{ color: "#ff9c9c", marginTop: "8px" }}>{summaryError}</p> : null}

        {result ? (
          <div style={{ marginTop: "18px", display: "grid", gap: "10px" }}>
            <OutputCard title="Reflection" value={result.reflection} />
            <OutputCard title="Validation" value={result.validation} />
            <OutputCard title="Insight" value={result.insight} />
            <OutputCard title="Pattern" value={result.pattern} />
            <OutputCard title="Action" value={result.action} />
            <OutputCard title="Question" value={result.question} />
            <button
              type="button"
              onClick={() => setShowAnswerBox((v) => !v)}
              style={{
                border: "1px solid #2b3140",
                borderRadius: "10px",
                padding: "8px 12px",
                background: "#151a24",
                color: "#dbe6ff",
                cursor: "pointer",
                justifySelf: "start",
              }}
            >
              Answer this
            </button>
            {showAnswerBox ? (
              <div style={{ display: "grid", gap: "8px" }}>
                <textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Write your answer..."
                  style={{
                    width: "100%",
                    minHeight: "90px",
                    borderRadius: "10px",
                    border: "1px solid #313141",
                    background: "#0f0f14",
                    color: "#f2f2f2",
                    padding: "10px",
                    resize: "vertical",
                  }}
                />
                <button
                  type="button"
                  onClick={handleAnswerSubmit}
                  disabled={loading || !answer.trim()}
                  style={{
                    border: 0,
                    borderRadius: "10px",
                    padding: "9px 14px",
                    background: "#d7e6ff",
                    color: "#101526",
                    fontWeight: 600,
                    cursor: loading || !answer.trim() ? "not-allowed" : "pointer",
                    opacity: loading || !answer.trim() ? 0.6 : 1,
                    justifySelf: "start",
                  }}
                >
                  Go deeper
                </button>
              </div>
            ) : null}
            <div style={{ display: "flex", gap: "10px", marginTop: "6px" }}>
              <button
                type="button"
                onClick={() => handleFeedback("hit")}
                style={{
                  border: "1px solid #2b3140",
                  borderRadius: "10px",
                  padding: "8px 12px",
                  background: "#121722",
                  color: "#d9e4ff",
                  cursor: "pointer",
                }}
              >
                👍 This hit
              </button>
              <button
                type="button"
                onClick={() => handleFeedback("miss")}
                style={{
                  border: "1px solid #2b3140",
                  borderRadius: "10px",
                  padding: "8px 12px",
                  background: "#1a1114",
                  color: "#ffd5d5",
                  cursor: "pointer",
                }}
              >
                👎 This missed
              </button>
              <button
                type="button"
                onClick={() => handleFeedback("generic")}
                style={{
                  border: "1px solid #2b3140",
                  borderRadius: "10px",
                  padding: "8px 12px",
                  background: "#1a1720",
                  color: "#efe1ff",
                  cursor: "pointer",
                }}
              >
                ⚠️ Too generic
              </button>
            </div>
          </div>
        ) : null}

        {summary ? (
          <div
            style={{
              marginTop: "18px",
              display: "grid",
              gap: "10px",
              borderTop: "1px solid #2b3140",
              paddingTop: "16px",
            }}
          >
            <OutputCard title="🧠 Core Realization" value={summary.core_realization} />
            <OutputCard title="🔁 Pattern" value={summary.pattern} />
            <OutputCard title="🚧 Avoidance" value={summary.avoidance} />
            <OutputCard title="⚡ Actions (max 3)" value={summary.actions.join(" | ")} />
            <OutputCard title="👉 Next Step" value={summary.next_step} />
          </div>
        ) : null}
      </section>
    </main>
  );
}

function OutputCard({ title, value }: { title: string; value: string }) {
  return (
    <article
      style={{
        background: "#0f1118",
        border: "1px solid #2b3140",
        borderRadius: "10px",
        padding: "12px",
      }}
    >
      <div
        style={{
          fontSize: "12px",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: "#95a8c7",
          marginBottom: "6px",
        }}
      >
        {title}
      </div>
      <div style={{ lineHeight: 1.5 }}>{value}</div>
    </article>
  );
}
