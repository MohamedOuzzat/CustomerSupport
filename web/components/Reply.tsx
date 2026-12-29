"use client";

import { useState } from "react";
import { humanize, type Message, type Route } from "@/lib/api";
import Icon from "./Icons";

/** The dataset writes unknown details as {{Order Number}}; show them as blanks to fill in. */
function withSlots(text: string) {
  return text.split(/(\{\{[^{}]*\}\})/g).map((part, i) => {
    if (part.startsWith("{{") && part.endsWith("}}")) {
      return (
        <span className="slot" key={i} title="A detail the assistant does not have">
          {part.slice(2, -2).toLowerCase()}
        </span>
      );
    }
    return part.split(/(\*\*[^*]+\*\*)/g).map((chunk, j) =>
      chunk.startsWith("**") && chunk.endsWith("**") ? (
        <strong key={`${i}-${j}`}>{chunk.slice(2, -2)}</strong>
      ) : (
        chunk
      ),
    );
  });
}

/** Ticket stub showing where the message was routed. */
function Slip({ route }: { route: Route }) {
  if (!route.intent || !route.category) {
    return (
      <div className="slip slip-unrouted">
        <span>Not routed</span>
      </div>
    );
  }
  const percent = Math.round((route.confidence ?? 0) * 100);
  return (
    <div className="slip" data-category={route.category}>
      <span className="slip-category">{humanize(route.category)}</span>
      <span>{humanize(route.intent)}</span>
      <span className="meter" role="img" aria-label={`${percent}% confidence`}>
        <i style={{ width: `${percent}%` }} />
      </span>
      <span className="slip-percent">{percent}%</span>
    </div>
  );
}

export default function Reply({ message, pending }: { message: Message; pending: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <article className="reply">
      {message.route && <Slip route={message.route} />}
      <div className="reply-body">
        {message.content ? (
          withSlots(message.content)
        ) : pending ? (
          <span className="typing" aria-label="Writing a reply">
            <i />
            <i />
            <i />
          </span>
        ) : null}
        {pending && message.content && <span className="caret" aria-hidden />}
      </div>
      {message.error && <p className="error">{message.error}</p>}
      {!pending && message.content && (
        <button className="ghost small" onClick={copy}>
          <Icon name="copy" /> {copied ? "Copied" : "Copy"}
        </button>
      )}
    </article>
  );
}
