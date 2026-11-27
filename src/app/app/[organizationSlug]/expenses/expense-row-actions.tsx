"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { deleteExpenseAction } from "@/features/expenses/actions";
import { ExpenseDialog, type EditableExpense } from "./expense-dialog";

export function ExpenseRowActions({
  organizationSlug,
  categories,
  clients,
  projects,
  expense,
  clientName,
  projectName,
}: {
  organizationSlug: string;
  categories: { id: string; name: string }[];
  clients: { id: string; companyName: string }[];
  projects: { id: string; name: string; clientId: string }[];
  expense: EditableExpense;
  clientName: string | null;
  projectName: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editOpen, setEditOpen] = useState(false);

  // The page only lists active clients and open projects; keep the expense's
  // current ones selectable even if they've since been archived or completed.
  const clientOptions =
    expense.clientId && clientName && !clients.some((c) => c.id === expense.clientId)
      ? [...clients, { id: expense.clientId, companyName: clientName }]
      : clients;
  const projectOptions =
    expense.projectId && projectName && !projects.some((p) => p.id === expense.projectId)
      ? [...projects, { id: expense.projectId, name: projectName, clientId: expense.clientId ?? "" }]
      : projects;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" disabled={pending} aria-label="Expense actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => setEditOpen(true)}>
            <Pencil className="mr-2 h-4 w-4" /> Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive"
            onClick={() => {
              if (!confirm(`Delete the expense "${expense.description}"? This is recorded in the audit log.`)) return;
              start(async () => {
                const res = await deleteExpenseAction(organizationSlug, expense.id);
                if (!res.success) { toast.error(res.error.message); return; }
                toast.success("Expense deleted");
                router.refresh();
              });
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Mounted only while open so the form re-initialises from the row each time. */}
      {editOpen ? (
        <ExpenseDialog
          organizationSlug={organizationSlug}
          categories={categories}
          clients={clientOptions}
          projects={projectOptions}
          expense={expense}
          open
          onOpenChange={setEditOpen}
        />
      ) : null}
    </>
  );
}
