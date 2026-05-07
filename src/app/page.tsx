"use client";

import { useState } from "react";

type AnalysisResult = {
  reflection: string;
  insight: string;
  pattern: string;
  action: string;
};

export default function HomePage() {
  const [thoughts, setThoughts] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [feedback, setFeedback] = useState<"hit" | "missed" | null>(null);

  async function onAnalyze() {
    setLoading(true);
    setError("");
    setResult(null);
    setFeedback(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ thoughts }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error ?? "Request failed.");
      }

      setResult(data as AnalysisResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <section className="shell">
        <h1>Mind OS</h1>
        <p className="tagline">Messy thoughts in. Reflection, insight, pattern, action out.</p>

        <textarea
          placeholder="I keep procrastinating right before important work, then I panic at night..."
          value={thoughts}
          onChange={(e) => setThoughts(e.target.value)}
        />
        <button type="button" className="btn-primary" disabled={loading || !thoughts.trim()} onClick={onAnalyze}>
          {loading ? "Analyzing..." : "Analyze"}
        </button>

        {error ? <div className="error">{error}</div> : null}

        {result ? (
          <div className="output">
            <div className="cards">
              <article className="card">
                <div className="label">Reflection</div>
                <div className="body">{result.reflection}</div>
              </article>
              <article className="card">
                <div className="label">Insight</div>
                <div className="body">{result.insight}</div>
              </article>
              <article className="card">
                <div className="label">Pattern</div>
                <div className="body">{result.pattern}</div>
              </article>
              <article className="card">
                <div className="label">Action</div>
                <div className="body">{result.action}</div>
              </article>
            </div>
            <div className="feedback-row">
              <button type="button" className="btn-secondary" onClick={() => setFeedback("hit")}>
                This hit
              </button>
              <button type="button" className="btn-secondary" onClick={() => setFeedback("missed")}>
                This missed
              </button>
            </div>
            {feedback ? (
              <p className="feedback-note">{feedback === "hit" ? "Noted — glad it landed." : "Noted — thanks for the signal."}</p>
            ) : null}
          </div>
        ) : null}
      </section>
    </main>
  );
}
