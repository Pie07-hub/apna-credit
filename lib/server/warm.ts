// GET ?warm=1 (Phase 5.1 A6): wakes the function so the first real turn never pays a cold start.
// No provider call, no body.
export function warmGet(req: Request): Response {
  const warm = new URL(req.url).searchParams.get("warm") === "1";
  return warm ? new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }) : Response.json({ error: "use POST" }, { status: 405 });
}
