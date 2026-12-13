import { connection } from "next/server";

// GET /api/version → { build } of the deployment answering. Never cached: the app compares it with its own build.
export async function GET() {
  await connection();
  return Response.json({ build: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev" }, { headers: { "cache-control": "no-store" } });
}
