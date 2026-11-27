"use server";
import { parseDateOnly } from "@/lib/dates/dates";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { fail, fromZodError, ok, type ActionResult } from "@/lib/validation/result";
import { formBoolean } from "@/lib/validation/form";
import { ExpensePaymentMethod } from "@prisma/client";
import { recordActivity, recordAudit } from "@/lib/audit/audit";

const expenseSchema = z.object({
  categoryId: z.string().optional().nullable(),
  vendorName: z.string().max(120).optional().nullable(),
  clientId: z.string().optional().nullable(),
  projectId: z.string().optional().nullable(),
  description: z.string().min(1).max(1000),
  amount: z.coerce.number().positive(),
  date: z.string().min(1),
  paymentMethod: z.nativeEnum(ExpensePaymentMethod).default("OTHER"),
  taxDeductible: formBoolean,
  reimbursable: formBoolean,
  isPersonal: formBoolean,
  notes: z.string().max(2000).optional().nullable(),
});

type ExpenseInput = z.infer<typeof expenseSchema>;

function parseExpenseForm(formData: FormData) {
  const raw = Object.fromEntries(formData);
  raw.taxDeductible = raw.taxDeductible ? "true" : "false";
  raw.reimbursable = raw.reimbursable ? "true" : "false";
  raw.isPersonal = raw.isPersonal ? "true" : "false";
  return expenseSchema.safeParse(raw);
}

/**
 * Checks that referenced category/client/project belong to the org, resolves
 * (or creates) the vendor by name, and returns the expense's column values.
 */
async function buildExpenseData(
  organizationId: string,
  data: ExpenseInput,
): Promise<ActionResult<{
  categoryId: string | null;
  vendorId: string | null;
  clientId: string | null;
  projectId: string | null;
  description: string;
  amount: string;
  date: Date;
  paymentMethod: ExpensePaymentMethod;
  taxDeductible: boolean;
  reimbursable: boolean;
  isPersonal: boolean;
  notes: string | null;
}>> {
  if (data.categoryId) {
    const cat = await prisma.expenseCategory.findFirst({
      where: { id: data.categoryId, organizationId },
      select: { id: true },
    });
    if (!cat) return fail("NOT_FOUND", "Category not found.");
  }
  if (data.clientId) {
    const client = await prisma.client.findFirst({
      where: { id: data.clientId, organizationId },
      select: { id: true },
    });
    if (!client) return fail("NOT_FOUND", "Client not found.");
  }
  if (data.projectId) {
    const project = await prisma.project.findFirst({
      where: { id: data.projectId, organizationId },
      select: { id: true },
    });
    if (!project) return fail("NOT_FOUND", "Project not found.");
  }

  let vendorId: string | null = null;
  if (data.vendorName && data.vendorName.trim().length > 0) {
    const existing = await prisma.vendor.findFirst({
      where: { organizationId, name: data.vendorName.trim() },
    });
    vendorId = existing
      ? existing.id
      : (
          await prisma.vendor.create({
            data: { organizationId, name: data.vendorName.trim() },
          })
        ).id;
  }

  return ok({
    categoryId: data.categoryId || null,
    vendorId,
    clientId: data.clientId || null,
    projectId: data.projectId || null,
    description: data.description.trim(),
    amount: data.amount.toString(),
    date: parseDateOnly(data.date),
    paymentMethod: data.paymentMethod,
    taxDeductible: data.taxDeductible,
    reimbursable: data.reimbursable,
    isPersonal: data.isPersonal,
    notes: data.notes || null,
  });
}

export async function createExpenseAction(
  organizationSlug: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireOrgAccess(organizationSlug, "expenses:write");
  const parsed = parseExpenseForm(formData);
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;

  const built = await buildExpenseData(ctx.organizationId, data);
  if (!built.success) return built;

  const created = await prisma.expense.create({
    data: {
      ...built.data,
      organizationId: ctx.organizationId,
      createdByUserId: ctx.userId,
    },
  });
  await recordActivity({
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    action: "expense.create",
    entityType: "Expense",
    entityId: created.id,
    message: `Expense of ${data.amount.toFixed(2)} recorded`,
  });
  await recordAudit({
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    action: "CREATE",
    entityType: "Expense",
    entityId: created.id,
    after: { amount: data.amount.toString(), description: data.description },
  });
  revalidatePath(`/app/${organizationSlug}/expenses`);
  revalidatePath(`/app/${organizationSlug}/dashboard`);
  return ok({ id: created.id });
}

export async function updateExpenseAction(
  organizationSlug: string,
  expenseId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireOrgAccess(organizationSlug, "expenses:write");
  const parsed = parseExpenseForm(formData);
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;

  const existing = await prisma.expense.findFirst({
    where: { id: expenseId, organizationId: ctx.organizationId },
  });
  if (!existing) return fail("NOT_FOUND", "Expense not found.");

  const built = await buildExpenseData(ctx.organizationId, data);
  if (!built.success) return built;

  await prisma.expense.update({ where: { id: expenseId }, data: built.data });
  await recordActivity({
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    action: "expense.update",
    entityType: "Expense",
    entityId: expenseId,
    message: `Expense "${built.data.description}" updated`,
  });
  await recordAudit({
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    action: "UPDATE",
    entityType: "Expense",
    entityId: expenseId,
    before: {
      amount: existing.amount.toString(),
      description: existing.description,
      taxDeductible: existing.taxDeductible,
      isPersonal: existing.isPersonal,
    },
    after: {
      amount: built.data.amount,
      description: built.data.description,
      taxDeductible: built.data.taxDeductible,
      isPersonal: built.data.isPersonal,
    },
  });
  revalidatePath(`/app/${organizationSlug}/expenses`);
  revalidatePath(`/app/${organizationSlug}/dashboard`);
  return ok({ id: expenseId });
}

export async function deleteExpenseAction(
  organizationSlug: string,
  expenseId: string,
): Promise<ActionResult<{ ok: true }>> {
  const ctx = await requireOrgAccess(organizationSlug, "expenses:write");
  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, organizationId: ctx.organizationId },
  });
  if (!expense) return fail("NOT_FOUND", "Expense not found.");
  await prisma.expense.delete({ where: { id: expenseId } });
  await recordAudit({
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    action: "DELETE",
    entityType: "Expense",
    entityId: expenseId,
    before: { amount: expense.amount.toString() },
  });
  revalidatePath(`/app/${organizationSlug}/expenses`);
  return ok({ ok: true });
}
