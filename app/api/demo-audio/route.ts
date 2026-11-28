import { readdir } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

/** Lists pre-generated demo clips in public/audio, so the demo knows whether to play files or use browser TTS. */
export async function GET() {
  await connection();
  let files: string[] = [];
  try {
    files = (await readdir(path.join(process.cwd(), "public", "audio"))).filter((f) => /^[\w-]+\.mp3$/.test(f));
  } catch {
    files = [];
  }
  return Response.json({ files }, { headers: { "Cache-Control": "no-store" } });
}
