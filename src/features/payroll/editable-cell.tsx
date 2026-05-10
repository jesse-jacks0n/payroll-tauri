/**
 * EditableCell — inline-editable table cell for payroll values.
 *
 * States: idle → editing → saving → saved/error → idle
 *
 * Click to edit, Enter/blur to save, Escape to cancel.
 * Shows subtle visual feedback for each state.
 */

import { useState, useRef, useEffect, useCallback } from "react";
import { TableCell } from "@/components/ui/table";
import { Loader2, Check, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type CellStatus = "idle" | "editing" | "saving" | "saved" | "error";

interface EditableCellProps {
  value: number;
  onSave: (newValue: number) => Promise<void>;
  disabled?: boolean;
  className?: string;
}

const fmtKE = (n: number) =>
  n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function EditableCell({ value, onSave, disabled, className }: EditableCellProps) {
  const [status, setStatus] = useState<CellStatus>("idle");
  const [editValue, setEditValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus + select on edit start
  useEffect(() => {
    if (status === "editing" && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [status]);

  // Auto-clear success/error feedback
  useEffect(() => {
    if (status === "saved" || status === "error") {
      const timer = setTimeout(() => setStatus("idle"), 1200);
      return () => clearTimeout(timer);
    }
  }, [status]);

  const startEdit = () => {
    if (disabled || status !== "idle") return;
    setEditValue(String(value || 0));
    setStatus("editing");
  };

  const cancelEdit = () => setStatus("idle");

  const commitEdit = useCallback(async () => {
    if (status !== "editing") return;
    const num = parseFloat(editValue);
    if (isNaN(num) || num < 0) {
      setStatus("error");
      return;
    }
    if (num === value) {
      setStatus("idle");
      return;
    }
    setStatus("saving");
    try {
      await onSave(num);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }, [status, editValue, value, onSave]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); commitEdit(); }
    else if (e.key === "Escape") { cancelEdit(); }
    else if (e.key === "Tab") { commitEdit(); }
  };

  // ── Editing mode ──
  if (status === "editing") {
    return (
      <TableCell className={cn("p-0", className)}>
        <input
          ref={inputRef}
          type="number"
          step="0.01"
          min="0"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={handleKeyDown}
          className="w-full h-7 px-1.5 text-right text-xs font-mono bg-primary/5 border border-primary/50 outline-none focus:ring-1 focus:ring-primary/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />
      </TableCell>
    );
  }

  // ── Display mode ──
  const statusIcon =
    status === "saving" ? <Loader2 className="h-3 w-3 animate-spin text-primary shrink-0" /> :
    status === "saved"  ? <Check className="h-3 w-3 text-emerald-500 shrink-0" /> :
    status === "error"  ? <AlertCircle className="h-3 w-3 text-destructive shrink-0" /> :
    null;

  return (
    <TableCell
      className={cn(
        "text-right font-mono relative transition-colors duration-150",
        !disabled && status === "idle" && "cursor-pointer hover:bg-primary/[0.06] group",
        status === "saving" && "opacity-60",
        status === "saved" && "bg-emerald-500/10",
        status === "error" && "bg-destructive/10",
        className
      )}
      onClick={startEdit}
    >
      <span className="inline-flex items-center justify-end gap-1 w-full">
        {statusIcon}
        <span>{fmtKE(value)}</span>
      </span>
      {/* Editable indicator on hover */}
      {!disabled && status === "idle" && (
        <span className="absolute bottom-0 left-1 right-1 h-[1.5px] bg-primary/30 scale-x-0 group-hover:scale-x-100 transition-transform origin-left" />
      )}
    </TableCell>
  );
}
