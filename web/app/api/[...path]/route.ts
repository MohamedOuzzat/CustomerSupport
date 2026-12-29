// Same-origin proxy to the Python API, so the browser never needs CORS or the API address.
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8010";
const ALLOWED = new Set(["health", "topics", "chat"]);

export const dynamic = "force-dynamic";

async function proxy(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  if (!ALLOWED.has(path)) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const upstream = await fetch(`${API_URL}/${path}`, {
      method: request.method,
      headers: { "Content-Type": "application/json" },
      body: request.method === "POST" ? await request.text() : undefined,
      cache: "no-store",
      signal: request.signal,
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch {
    return Response.json({ error: "The assistant API is unreachable." }, { status: 502 });
  }
}

export { proxy as GET, proxy as POST };
