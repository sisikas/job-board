"use server";

import { revalidatePath } from "next/cache";
import { isAuthed } from "@/lib/auth";
import { isDay, saveCommentDayNote, toggleCommentSentDay } from "@/lib/comment-calendar";

export async function toggleCommentDay(day: string): Promise<boolean | null> {
  if (!(await isAuthed())) return null;
  if (!isDay(day)) return null;
  const sent = await toggleCommentSentDay(day);
  revalidatePath("/admin/comments-calendar");
  return sent;
}

export async function saveCommentNote(day: string, note: string): Promise<string | null> {
  if (!(await isAuthed())) return null;
  if (!isDay(day)) return null;
  const saved = await saveCommentDayNote(day, note);
  revalidatePath("/admin/comments-calendar");
  return saved;
}
