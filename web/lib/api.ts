export type Route = { intent: string | null; category: string | null; confidence: number | null };
export type Message = {
  role: "user" | "assistant";
  content: string;
  route?: Route;
  error?: string;
};
export type Topic = { category: string; intents: { intent: string; examples: string[] }[] };
export type Health = { engine: "model" | "retrieval"; label: string };

export type ChatEvent =
  | ({ type: "route" } & Route)
  | { type: "token"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

export const humanize = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replaceAll("_", " ");

/** POST the conversation and hand each streamed event to `onEvent`. */
export async function streamChat(
  messages: Message[],
  signal: AbortSignal,
  onEvent: (event: ChatEvent) => void,
) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: messages
        .filter((m) => m.content)
        .slice(-7)
        .map(({ role, content }) => ({ role, content: content.slice(0, 4000) })),
    }),
    signal,
  });
  if (!response.ok || !response.body) throw new Error(`Request failed (${response.status})`);

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line) as ChatEvent;
      finished ||= event.type === "done" || event.type === "error";
      onEvent(event);
    }
  }
  if (!finished) throw new Error("The reply was cut off.");
}
