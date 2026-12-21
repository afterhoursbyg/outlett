import { ServiceError } from "@outlett/auth/context";
import type { z } from "zod";

export type ActionState = { ok: boolean; message: string; at: number };
export const initialActionState: ActionState = { ok: false, message: "", at: 0 };

export function zodMessage(error: z.ZodError) {
  const issue = error.issues[0];
  const field = issue?.path.filter((p) => typeof p !== "number").join(" ");
  return issue ? `${field ? `${field}: ` : ""}${issue.message}` : "Check the form and try again.";
}

export async function runAction(fn: () => Promise<string>): Promise<ActionState> {
  try {
    const message = await fn();
    return { ok: true, message, at: Date.now() };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error(error);
    return { ok: false, message: "Something went wrong. Nothing was saved.", at: Date.now() };
  }
}
