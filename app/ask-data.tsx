"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Filters = { month: string; plan: string; segment: string };
type Message = { role: "user" | "assistant"; text: string };

const suggested = [
  ["Contribution margin", "What was the contribution margin for the selected month?"],
  ["AI serving cost", "What was the estimated AI serving cost for the selected month?"],
  ["Active AI users", "How many monthly active AI users were there in the selected month?"],
] as const;

export default function AskData({ filters }: { filters: Filters }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (open) title.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div className="ask-widget" onKeyDown={event => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        close();
      }
    }}>
      <button className="ask-launcher" type="button" ref={trigger}
        aria-label={open ? "Close Ask your data" : "Open Ask your data"}
        aria-expanded={open} aria-controls="ask-data-panel"
        onClick={() => open ? close() : setOpen(true)}>
        <span className={open ? "ask-close-icon" : "ask-bubble-icon"} aria-hidden="true" />
      </button>
      <section id="ask-data-panel" className="ask-data panel" aria-labelledby="ask-data-title" hidden={!open}>
        <h2 id="ask-data-title" ref={title} tabIndex={-1}>Ask your data</h2>
        <p>Ask about the KPIs for your selected plan and customer segment.</p>
        <ChatContent key={JSON.stringify(filters)} filters={filters} open={open} />
      </section>
    </div>
  );
}

function ChatContent({ filters, open }: { filters: Filters; open: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, open]);

  function chooseQuestion(value: string) {
    setQuestion(value);
    input.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending) return;

    setQuestion("");
    setError("");
    setPending(true);
    setMessages([...messages, { role: "user", text }]);
    try {
      const response = await fetch("/api/ask-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...filters, question: text, history: messages.slice(-3) }),
      });
      const data = await response.json();
      if (!response.ok || typeof data.answer !== "string") {
        setMessages(messages);
        setQuestion(text);
        setError(typeof data.error === "string" ? data.error : "Could not answer the question. Try again.");
        return;
      }
      setMessages([...messages, { role: "user", text }, { role: "assistant", text: data.answer }]);
    } catch {
      setMessages(messages);
      setQuestion(text);
      setError("Could not answer the question. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="ask-suggestions" aria-label="Suggested questions">
        {suggested.map(([label, value]) => <button type="button" key={label} onClick={() => chooseQuestion(value)} disabled={pending}>{label}</button>)}
        {messages.some(message => message.role === "assistant") &&
          <button type="button" onClick={() => chooseQuestion("And last month?")} disabled={pending}>And last month?</button>}
      </div>
      <div className="ask-log" ref={log} role="log" aria-label="Conversation" aria-live="polite">
        {messages.map((message, index) => <div className="ask-turn" key={index}>
          <span>{message.role === "user" ? "You" : "AI"}</span><p>{message.text}</p>
        </div>)}
      </div>
      <form className="ask-form" onSubmit={submit}>
        <label htmlFor="ask-question">Your question</label>
        <div><input id="ask-question" ref={input} maxLength={400} value={question}
          onChange={event => setQuestion(event.target.value)} disabled={pending} />
          <button type="submit" disabled={pending || !question.trim()}>Ask</button></div>
      </form>
      {pending && <p role="status">Looking up the figures…</p>}
      {error && <p className="watch" role="alert">{error}</p>}
    </>
  );
}
