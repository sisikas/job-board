import { NextResponse } from "next/server";
import { sendAdRequestEmail } from "@/lib/email";
import { createJobRequest, parseJobRequest } from "@/lib/job-requests";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const input = parseJobRequest(body);
  if (!input) {
    return NextResponse.json({ error: "Check the form and try again." }, { status: 400 });
  }

  let id: string;
  try {
    ({ id } = await createJobRequest(input));
  } catch {
    return NextResponse.json({ error: "That didn't send. Try again." }, { status: 500 });
  }

  try {
    await sendAdRequestEmail(input);
  } catch (error) {
    console.error("Ad request notification failed", error);
  }

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
