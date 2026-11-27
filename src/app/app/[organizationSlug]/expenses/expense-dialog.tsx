"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus } from "lucide-react";
import { createExpenseAction, updateExpenseAction } from "@/features/expenses/actions";

const METHODS = ["CASH", "CREDIT_CARD", "DEBIT_CARD", "BANK_TRANSFER", "CHECK", "OTHER"];
/** Radix Select items can't have an empty value, so "none" uses a sentinel. */
const NONE = "__none";

export interface EditableExpense {
  id: string;
  description: string;
  amount: number;
  /** yyyy-MM-dd */
  date: string;
  categoryId: string | null;
  paymentMethod: string;
  vendorName: string | null;
  clientId: string | null;
  projectId: string | null;
  taxDeductible: boolean;
  isPersonal: boolean;
  notes: string | null;
}

/**
 * Records a new expense, or edits an existing one when `expense` is passed.
 * In edit mode the dialog is controlled (`open`/`onOpenChange`) and renders
 * no trigger button.
 */
export function ExpenseDialog({
  organizationSlug,
  categories,
  clients,
  projects,
  defaultOpen,
  expense,
  open: controlledOpen,
  onOpenChange,
}: {
  organizationSlug: string;
  categories: { id: string; name: string }[];
  clients: { id: string; companyName: string }[];
  projects: { id: string; name: string; clientId: string }[];
  defaultOpen?: boolean;
  expense?: EditableExpense;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const isEdit = Boolean(expense);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen ?? false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (v: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(v);
    onOpenChange?.(v);
  };
  const [categoryId, setCategoryId] = useState(expense ? expense.categoryId ?? "" : categories[0]?.id ?? "");
  const [clientId, setClientId] = useState(expense?.clientId ?? "");
  const [projectId, setProjectId] = useState(expense?.projectId ?? "");
  const [method, setMethod] = useState(expense?.paymentMethod ?? "CREDIT_CARD");
  const [taxDeductible, setTaxDeductible] = useState(expense?.taxDeductible ?? true);
  const [isPersonal, setIsPersonal] = useState(expense?.isPersonal ?? false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const filteredProjects = clientId ? projects.filter((p) => p.clientId === clientId) : projects;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {isEdit ? null : (
        <DialogTrigger asChild>
          <Button><Plus className="h-4 w-4" /> New expense</Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit expense" : "New expense"}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            if (categoryId) fd.set("categoryId", categoryId);
            if (clientId) fd.set("clientId", clientId);
            if (projectId) fd.set("projectId", projectId);
            fd.set("paymentMethod", method);
            fd.set("taxDeductible", taxDeductible ? "on" : "");
            fd.set("isPersonal", isPersonal ? "on" : "");
            start(async () => {
              const res = expense
                ? await updateExpenseAction(organizationSlug, expense.id, fd)
                : await createExpenseAction(organizationSlug, fd);
              if (!res.success) { toast.error(res.error.message); return; }
              toast.success(isEdit ? "Expense updated" : "Expense recorded");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Description" required className="md:col-span-2">
              <Input name="description" defaultValue={expense?.description} required />
            </Field>
            <Field label="Amount" required>
              <Input name="amount" type="number" step="0.01" min="0.01" defaultValue={expense?.amount} required />
            </Field>
            <Field label="Date" required>
              <Input name="date" type="date" defaultValue={expense?.date ?? today} required />
            </Field>
            <Field label="Category">
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Payment method">
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Vendor (optional)">
              <Input name="vendorName" defaultValue={expense?.vendorName ?? undefined} />
            </Field>
            <Field label="Client (optional)">
              <Select
                value={clientId || NONE}
                onValueChange={(v) => { setClientId(v === NONE ? "" : v); setProjectId(""); }}
              >
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.companyName}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Project (optional)">
              <Select value={projectId || NONE} onValueChange={(v) => setProjectId(v === NONE ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  {filteredProjects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <div className="text-sm font-medium">Tax deductible</div>
                <div className="text-xs text-muted-foreground">Counted against operating profit.</div>
              </div>
              <Switch checked={taxDeductible} onCheckedChange={setTaxDeductible} />
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <div className="text-sm font-medium">Personal</div>
                <div className="text-xs text-muted-foreground">Excluded from business totals.</div>
              </div>
              <Switch checked={isPersonal} onCheckedChange={setIsPersonal} />
            </div>
            <Field label="Notes" className="md:col-span-2">
              <Textarea name="notes" rows={2} defaultValue={expense?.notes ?? undefined} />
            </Field>
          </div>
          <DialogFooter className="mt-4">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : isEdit ? "Save changes" : "Save expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
