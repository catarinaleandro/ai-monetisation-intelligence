"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./welcome.module.css";

export default function Welcome() {
  const router = useRouter();
  const submission = useRef<{ name: string; id: string } | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || pending) return;
    setPending(true);
    setError("");
    if (submission.current?.name !== trimmedName) {
      submission.current = { name: trimmedName, id: crypto.randomUUID() };
    }
    try {
      const response = await fetch("/api/welcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmedName, submissionId: submission.current.id }),
      });
      const data = await response.json();
      if (!response.ok || typeof data.message !== "string") {
        setError(data.error || "The welcome screen is temporarily unavailable.");
        return;
      }
      setMessage(data.message);
      window.setTimeout(() => router.refresh(), 2400);
    } catch {
      setError("We couldn’t connect. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className={styles.screen}>
      <header className={styles.brand}>
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        AI Monetisation Intelligence
      </header>
      <section className={styles.content} aria-labelledby="welcome-title">
        <h1 id="welcome-title" role={message ? "status" : undefined}>{message || "Welcome."}</h1>
        {message ? (
          <button className={styles.button} onClick={() => router.refresh()}>Open dashboard</button>
        ) : (
          <form className={styles.form} onSubmit={enter}>
            <label htmlFor="visitor-name">Your name</label>
            <div className={styles.controls}>
              <input id="visitor-name" autoComplete="given-name" maxLength={120}
                required value={name} onChange={event => setName(event.target.value)}
                aria-describedby="visitor-notice" />
              <button className={styles.button} disabled={pending || !name.trim()}>
                {pending ? "Opening…" : "Continue"}
              </button>
            </div>
            <p id="visitor-notice">Your name and arrival time are saved in a private visitor log.</p>
            {error && <p role="alert">{error}</p>}
            <a href="/?skip=1">Continue without saving my name</a>
          </form>
        )}
      </section>
    </main>
  );
}
