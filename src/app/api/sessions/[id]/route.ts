import { NextResponse } from "next/server";

const backendBase = () => process.env.BACKEND_URL?.replace(/\/+$/, "") || "";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } },
) {
  const base = backendBase();
  if (!base) {
    return NextResponse.json({ error: "BACKEND_URL not configured." }, { status: 503 });
  }
  const res = await fetch(`${base}/api/sessions/${encodeURIComponent(params.id)}`, {
    cache: "no-store",
  });
  return NextResponse.json(await res.json(), { status: res.status });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } },
) {
  const base = backendBase();
  if (!base) {
    return NextResponse.json({ error: "BACKEND_URL not configured." }, { status: 503 });
  }
  const res = await fetch(`${base}/api/sessions/${encodeURIComponent(params.id)}`, {
    method: "DELETE",
  });
  return NextResponse.json(await res.json(), { status: res.status });
}
