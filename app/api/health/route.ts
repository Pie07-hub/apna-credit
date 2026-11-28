import { connection } from "next/server";
import { health } from "@/lib/server/env";

export async function GET() {
  // Read env at request time, never at build time, so keys added later are picked up.
  await connection();
  return Response.json(health(), { headers: { "Cache-Control": "no-store" } });
}
