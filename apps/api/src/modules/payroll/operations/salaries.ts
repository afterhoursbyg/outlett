import { z } from "zod";

import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext } from "../../auth/session";
import { addSalaryAdvance, decideSalaryRequest, deleteSalaryAdvance, editSalaryAdvance, getMySalaryLogs, getStaffSalaryHistory, markSalaryUnpaid, setMonthlySalary, settleSalary } from "../services/salaries";
import { advanceEditSchema, advanceSchema, monthlySalarySchema, monthSchema, settleSalarySchema } from "@outlett/validators/salaries";

import type { ActionState } from "../../../server/action-state";

async function run(fn: () => Promise<string>): Promise<ActionState> {
  try {
    const message = await fn();
    return { ok: true, message, at: Date.now() };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error(error);
    return { ok: false, message: "Something went wrong. Nothing was saved.", at: Date.now() };
  }
}

const fail = (message: string): ActionState => ({ ok: false, message, at: Date.now() });

/** Your own salary logs for one month (YYYY-MM), for the Salary tab. */
export async function loadMySalaryLogsAction(outletSlug: string, month: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!monthSchema.safeParse(month).success) return { ok: false as const, message: "Invalid month." };
  try {
    const history = await getMySalaryLogs(ctx, month);
    if (!history) return { ok: false as const, message: "No salary records for you here." };
    return { ok: true as const, history };
  } catch (error) {
    return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load salary logs." };
  }
}

export async function loadSalaryLogsAction(outletSlug: string, userId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!z.uuid().safeParse(userId).success) return { ok: false as const, message: "Invalid staff member." };
  try {
    const history = await getStaffSalaryHistory(ctx, userId);
    if (!history) return { ok: false as const, message: "Staff member not found." };
    return { ok: true as const, history };
  } catch (error) {
    return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load salary logs." };
  }
}

export async function setMonthlySalaryAction(outletSlug: string, userId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = monthlySalarySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(`Salary: ${parsed.error.issues[0]?.message}`);
  return run(async () => {
    const outcome = await setMonthlySalary(ctx, userId, parsed.data.monthlySalary);
    return outcome === "requested" ? "Sent to the accountant for approval. The salary changes once they approve." : "Monthly salary saved.";
  });
}

export async function settleSalaryAction(outletSlug: string, userId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = settleSalarySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  return run(async () => {
    const outcome = await settleSalary(ctx, userId, parsed.data);
    return outcome === "requested" ? "Payment sent to the accountant for approval. The month stays unpaid until it is approved." : "Salary marked as paid.";
  });
}

export async function markSalaryUnpaidAction(outletSlug: string, userId: string, month: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!monthSchema.safeParse(month).success) return fail("Choose a month.");
  return run(async () => {
    await markSalaryUnpaid(ctx, userId, month);
    return "Salary marked as unpaid.";
  });
}

export async function addAdvanceAction(outletSlug: string, userId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = advanceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  return run(async () => {
    const outcome = await addSalaryAdvance(ctx, userId, parsed.data);
    return outcome === "requested" ? "Advance sent to the accountant for approval." : "Advance logged.";
  });
}

export async function editAdvanceAction(outletSlug: string, advanceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = advanceEditSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  return run(async () => {
    const outcome = await editSalaryAdvance(ctx, advanceId, parsed.data);
    return outcome === "requested" ? "Edit sent to the accountant for approval." : "Advance updated.";
  });
}

export async function deleteAdvanceAction(outletSlug: string, advanceId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => {
    const outcome = await deleteSalaryAdvance(ctx, advanceId);
    return outcome === "requested" ? "Removal sent to the accountant for approval." : "Advance removed.";
  });
}

export async function decideRequestAction(outletSlug: string, requestId: string, decision: "APPROVE" | "REJECT", note: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (decision !== "APPROVE" && decision !== "REJECT") return fail("Choose approve or reject.");
  return run(async () => {
    await decideSalaryRequest(ctx, requestId, decision, note.trim().slice(0, 300) || undefined);
    return decision === "APPROVE" ? "Approved and applied." : "Rejected.";
  });
}
