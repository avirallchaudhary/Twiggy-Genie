import { NextResponse } from "next/server";
import { getPool } from "@/lib/store";

export async function GET() {
  let pool = null;
  try {
    pool = getPool();
  } catch {
    return NextResponse.json(
      { ok: false, status: "degraded", database: "unavailable" },
      { status: 503 }
    );
  }

  if (!pool) {
    return NextResponse.json({
      ok: true,
      status: "healthy",
      database: "in-memory",
    });
  }

  try {
    await pool.query("SELECT 1");
    return NextResponse.json({
      ok: true,
      status: "healthy",
      database: "connected",
    });
  } catch {
    return NextResponse.json(
      { ok: false, status: "degraded", database: "unavailable" },
      { status: 503 }
    );
  }
}
