import { NextResponse } from "next/server";
import { isMethod, reason } from "@/lib/reason/engine";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "拒绝跨站请求" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体必须是 JSON" }, { status: 400 });
  }

  const question = typeof body === "object" && body && "question" in body ? String(body.question ?? "") : "";
  const method = typeof body === "object" && body && "method" in body ? String(body.method ?? "") : "hybrid_calibrated";
  const trimmed = question.trim();
  if (trimmed.length < 2 || trimmed.length > 120) {
    return NextResponse.json({ error: "问题长度需在 2 到 120 个字符之间" }, { status: 400 });
  }
  if (!isMethod(method)) {
    return NextResponse.json({ error: "未知推理方法" }, { status: 400 });
  }

  const result = reason(trimmed, method);
  return NextResponse.json(result);
}
