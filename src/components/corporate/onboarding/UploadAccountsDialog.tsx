"use client";

/**
 * "Upload a List" on the Accounts step: a spreadsheet of GCB accounts (number and name), checked and shown before any
 * are added.
 * Same drop zone and template as the people list. Nothing reaches the form until the person confirms here.
 */

import { useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import {
  ACCOUNT_LIST_ACCEPT,
  downloadAccountTemplate,
  parseAccountRows,
  readAccountFile,
  type AccountListResult,
} from "@/lib/account-list";

export function UploadAccountsDialog({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  /** Called with the good accounts, in file order. The caller adds them to the form. */
  onAdd: (accounts: { number: string; name: string }[]) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<AccountListResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function handleFile(file: File) {
    const read = await readAccountFile(file);
    if ("problem" in read) {
      setResult(null);
      setProblem(read.problem);
      return;
    }
    const parsed = parseAccountRows(read.rows);
    if ("problem" in parsed) {
      setResult(null);
      setProblem(parsed.problem);
      return;
    }
    setProblem(null);
    setResult(parsed);
  }

  const count = result?.accounts.length ?? 0;
  const unnamed = result?.accounts.filter((a) => !a.name).length ?? 0;

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Upload a List"
      bodyClassName="gap-4"
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose}>
            Cancel
          </Button>
          {result && count > 0 && (
            <Button
              size="md"
              onClick={() => {
                onAdd(result.accounts);
                onClose();
              }}
            >
              {count === 1 ? "Add Account" : `Add ${count} Accounts`}
            </Button>
          )}
        </>
      }
    >
      {!result && (
        <>
          <p className="text-body leading-relaxed text-muted-foreground">
            Put one account per row: its number under &ldquo;Account Number&rdquo; and the name shown on it under
            &ldquo;Account Name&rdquo;.
          </p>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const dropped = e.dataTransfer.files[0];
              if (dropped) void handleFile(dropped);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center transition-colors duration-hover",
              dragging ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50",
            )}
          >
            <span className="mb-1 flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
              <FileSpreadsheet size={18} aria-hidden="true" />
            </span>
            <span className="text-body font-medium text-foreground">Upload Excel or CSV</span>
            <span className="text-caption text-muted-foreground">Drag a file here or click to browse</span>
            <input
              type="file"
              accept={ACCOUNT_LIST_ACCEPT}
              aria-label="Choose a list of accounts"
              className="sr-only"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                e.target.value = "";
                if (chosen) void handleFile(chosen);
              }}
            />
          </label>
          {problem && (
            <p role="alert" className="text-body leading-relaxed text-warning-text">
              {problem}
            </p>
          )}
          <p className="text-center text-caption">
            <button
              type="button"
              onClick={downloadAccountTemplate}
              className="cursor-pointer text-foreground underline underline-offset-4"
            >
              Download the Excel template
            </button>
          </p>
        </>
      )}

      {result && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-body text-foreground">
              {count === 1 ? "1 Account Ready to Add" : `${count} Accounts Ready to Add`}
            </p>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="shrink-0 cursor-pointer text-caption text-foreground underline underline-offset-4"
            >
              Choose Another File
            </button>
          </div>

          {count > 0 && (
            <ul className="custom-scrollbar flex max-h-60 flex-col gap-1 overflow-y-auto">
              {result.accounts.map((a) => (
                <li key={a.number} className="flex items-baseline justify-between gap-4 text-body">
                  <span className="tabular text-foreground">{a.number}</span>
                  <span className="min-w-0 truncate text-muted-foreground">{a.name || "No name given"}</span>
                </li>
              ))}
            </ul>
          )}
          {unnamed > 0 && (
            <p className="text-caption text-muted-foreground">
              {unnamed === 1
                ? "1 account has no name. You can enter it on the next screen."
                : `${unnamed} accounts have no name. You can enter them on the next screen.`}
            </p>
          )}

          {result.problems.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-body font-medium text-foreground">
                {result.problems.length === 1
                  ? "1 Row Will Not Be Added"
                  : `${result.problems.length} Rows Will Not Be Added`}
              </h3>
              <ul className="flex flex-col gap-1">
                {result.problems.map((p) => (
                  <li key={p.row} className="text-body text-warning-text">
                    {`Row ${p.row}: ${p.reason}`}
                  </li>
                ))}
              </ul>
              <p className="text-caption text-muted-foreground">
                Correct these rows in the file and upload it again, or add them one at a time.
              </p>
            </section>
          )}
        </>
      )}
    </Modal>
  );
}
