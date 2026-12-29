"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { humanize, streamChat, type Health, type Message, type Topic } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import Icon from "./Icons";
import Reply from "./Reply";
import SilkBackground from "./SilkBackground";

const STARTERS = [
  { label: "Track an order", text: "Where is my order? My order number is 12345." },
  { label: "Get a refund", text: "I want to request a refund for my recent purchase." },
  { label: "Payment problem", text: "My payment was declined. What should I do?" },
  { label: "Cancel an order", text: "How can I cancel an order?" },
];
const STORAGE_KEY = "conversation";

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<Health | null | "offline">(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [drawer, setDrawer] = useState(false);
  const [restored, setRestored] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const online = health !== null && health !== "offline";

  const connect = useCallback(async () => {
    try {
      const [h, t] = await Promise.all([fetch("/api/health"), fetch("/api/topics")]);
      if (!h.ok || !t.ok) throw new Error();
      setHealth(await h.json());
      setTopics(await t.json());
    } catch {
      setHealth("offline");
    }
  }, []);

  useEffect(() => {
    connect();
    try {
      setMessages(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]"));
    } catch {
      /* ignore a corrupt or unavailable store */
    }
    setRestored(true);
  }, [connect]);

  // Keep retrying while the API is still starting up
  useEffect(() => {
    if (health !== "offline") return;
    const timer = setTimeout(connect, 4000);
    return () => clearTimeout(timer);
  }, [health, connect]);

  useEffect(() => {
    if (!restored || busy) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      /* storage may be blocked */
    }
  }, [messages, busy, restored]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* the choice just will not persist */
    }
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const history: Message[] = [...messages, { role: "user", content }];
    let reply: Message = { role: "assistant", content: "" };
    const update = (patch: Partial<Message>) => {
      reply = { ...reply, ...patch };
      setMessages([...history, reply]);
    };

    setMessages([...history, reply]);
    setDraft("");
    setDrawer(false);
    setBusy(true);
    controller.current = new AbortController();
    try {
      await streamChat(history, controller.current.signal, (event) => {
        if (event.type === "route") {
          const { intent, category, confidence } = event;
          update({ route: { intent, category, confidence } });
        } else if (event.type === "token") {
          update({ content: reply.content + event.text });
        } else if (event.type === "error") {
          update({ error: event.message });
        }
      });
    } catch {
      if (controller.current.signal.aborted) {
        if (!reply.content) update({ error: "Stopped before a reply was written." });
      } else {
        update({ error: "Could not reach the assistant. Check that the API is running, then try again." });
        setDraft(content);
        setHealth("offline");
      }
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  function reset() {
    controller.current?.abort();
    setMessages([]);
    setDraft("");
    setDrawer(false);
  }

  const status =
    health === null ? "Connecting…" : health === "offline" ? "API offline" : health.label;

  return (
    <div className="app">
      <SilkBackground />
      <aside className={drawer ? "rail open" : "rail"}>
        <div className="rail-head">
          <div className="brand">
            <img src="/icon.svg" alt="" width={32} height={32} />
            <div>
              <strong>{BRAND.name}</strong>
              <span>{BRAND.tagline}</span>
            </div>
          </div>
          <button className="ghost mobile-only" onClick={() => setDrawer(false)} aria-label="Close topics">
            <Icon name="close" />
          </button>
        </div>

        <button className="new" onClick={reset} disabled={busy}>
          <Icon name="plus" /> New conversation
        </button>

        <nav aria-label="Topics">
          <h2>Where it can route you</h2>
          {topics.map((topic) => (
            <details key={topic.category} name="topic" data-category={topic.category}>
              <summary>
                <i className="dot" />
                {humanize(topic.category)}
                <small>{topic.intents.length}</small>
              </summary>
              {topic.intents.map(({ intent, examples }) => (
                <button key={intent} disabled={busy || !examples[0]} onClick={() => send(examples[0])} title={examples[0]}>
                  {humanize(intent)}
                </button>
              ))}
            </details>
          ))}
          {!topics.length && <p className="muted">Topics appear once the API is connected.</p>}
        </nav>
      </aside>
      {drawer && <div className="scrim" onClick={() => setDrawer(false)} />}

      <main>
        <header>
          <button className="ghost mobile-only" onClick={() => setDrawer(true)} aria-label="Open topics">
            <Icon name="menu" />
          </button>
          <span className={online ? "status on" : "status"} role="status">
            <i />
            {status}
          </span>
          <button className="ghost" onClick={toggleTheme} aria-label="Switch between light and dark">
            <span className="for-light">
              <Icon name="moon" />
            </span>
            <span className="for-dark">
              <Icon name="sun" />
            </span>
          </button>
        </header>

        <section className="thread" aria-live="polite">
          {!messages.length ? (
            <div className="hero">
              <p className="eyebrow">Customer support, any hour</p>
              <h1>
                Tell us what went wrong.
                <br />
                <em>We&rsquo;ll route it.</em>
              </h1>
              <p className="muted">{BRAND.description}</p>
              <div className="starters">
                {STARTERS.map((s) => (
                  <button key={s.label} onClick={() => send(s.text)}>
                    <strong>{s.label}</strong>
                    <span>{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message, i) =>
                message.role === "user" ? (
                  <p className="mine" key={i}>
                    {message.content}
                  </p>
                ) : (
                  <Reply key={i} message={message} pending={busy && i === messages.length - 1} />
                ),
              )}
              <div ref={bottom} />
            </div>
          )}
        </section>

        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <div className="field">
            <textarea
              ref={input}
              value={draft}
              rows={1}
              maxLength={4000}
              placeholder="Describe your problem…"
              aria-label="Your message"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send(draft);
                }
              }}
            />
            {busy ? (
              <button type="button" className="send" onClick={() => controller.current?.abort()} aria-label="Stop">
                <Icon name="stop" />
              </button>
            ) : (
              <button className="send" disabled={!draft.trim()} aria-label="Send">
                <Icon name="send" />
              </button>
            )}
          </div>
          <p className="muted">
            {BRAND.name} cannot see your account or orders. Don&rsquo;t share card numbers or passwords.
          </p>
        </form>
      </main>
    </div>
  );
}
