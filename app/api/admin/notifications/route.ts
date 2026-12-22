import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { listPaymentNotifications, NOTIFICATIONS_SEEN_COOKIE } from "@/lib/admin-notifications";
import { isAuthed } from "@/lib/auth";

export async function GET() {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { items, stripeNote } = await listPaymentNotifications();
    const seenAt = (await cookies()).get(NOTIFICATIONS_SEEN_COOKIE)?.value ?? null;
    return NextResponse.json(
      { items, seenAt, stripeNote },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Payment notifications failed", error);
    return NextResponse.json({ error: "Couldn't load payments." }, { status: 500 });
  }
}
