import { NextResponse } from "next/server";

const backendBase = () => process.env.BACKEND_URL?.replace(/\/+$/, "") || "";

export async function GET() {
  const base = backendBase();
  if (!base) {
    return NextResponse.json(
      { error: "BACKEND_URL is not configured (start via docker compose)." },
      { status: 503 },
    );
  }
  try {
    const res = await fetch(`${base}/api/sessions`, { cache: "no-store" });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { error: `Backend unreachable: ${(err as Error).message}` },
      { status: 502 },
    );
  }
}

export async function POST(req: Request) {
  const base = backendBase();
  if (!base) {
    return NextResponse.json(
      { error: "BACKEND_URL is not configured (start via docker compose)." },
      { status: 503 },
    );
  }
  try {
    const body = await req.json();
    const res = await fetch(`${base}/api/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { error: `Backend unreachable: ${(err as Error).message}` },
      { status: 502 },
    );
  }
}
