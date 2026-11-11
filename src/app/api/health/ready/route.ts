import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sessionSecret } from "@/lib/security-secret";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    // Readiness requires the signing secret and a live database connection.
    sessionSecret();
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ready", service: "framewise" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Do not expose PostgreSQL credentials or environment values.
    return NextResponse.json({ status: "unavailable", service: "framewise" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
