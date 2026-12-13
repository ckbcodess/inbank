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
import { FillGuide, ListProblems, ListRow, ListRows, ListSection } from "./ListReview";
import {
  ACCOUNT_LIST_ACCEPT,
  accountFillGuide,
  downloadAccountTemplate,
  parseAccountRows,
  readAccountFile,
  type AccountListResult,
} from "@/lib/account-list";

export function UploadAccountsDialog({
  onClose,
  onAdd,
  initial,
}: {
  onClose: () => void;
  /** Called with the good accounts, in file order. The caller adds them to the form. */
  onAdd: (accounts: { number: string; name: string }[]) => void;
  /** Opens on a file already read, or refused. The upload sandbox (`/sandbox/upload-modals`) uses it; the app does not. */
  initial?: { result?: AccountListResult; problem?: string };
}) {
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<AccountListResult | null>(initial?.result ?? null);
  const [problem, setProblem] = useState<string | null>(initial?.problem ?? null);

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
  const another = (
    <button
      type="button"
      onClick={() => setResult(null)}
      className="shrink-0 cursor-pointer text-caption text-foreground underline underline-offset-4"
    >
      Choose Another File
    </button>
  );

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Upload a List"
      bodyClassName={result ? "gap-8" : "gap-4"}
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
              // A 2px dashed control stroke, so the drop area reads as one before anything is dragged over it.
              "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-hover",
              dragging
                ? "border-primary bg-primary/10"
                : "border-control-border hover:border-muted-foreground hover:bg-muted/50",
            )}
          >
            <span className="mb-1 flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
              <FileSpreadsheet size={18} aria-hidden="true" />
            </span>
            <span className="text-body font-medium text-foreground">Upload a CSV File</span>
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
              Download the CSV template
            </button>
          </p>
          <FillGuide rows={accountFillGuide()} />
        </>
      )}

      {result && (
        <>
          {count > 0 ? (
            <ListSection
              title={count === 1 ? "1 Account Ready to Add" : `${count} Accounts Ready to Add`}
              aside={another}
            >
              <ListRows>
                {result.accounts.map((a) => (
                  <ListRow key={a.number}>
                    <span className="tabular text-body text-foreground">{a.number}</span>
                    <span className={cn("min-w-0 truncate text-right text-body", a.name ? "text-foreground" : "text-muted-foreground")}>
                      {a.name || "No name given"}
                    </span>
                  </ListRow>
                ))}
              </ListRows>
              {unnamed > 0 && (
                <p className="text-caption text-muted-foreground">
                  {unnamed === 1
                    ? "1 account has no name. You can enter it on the next screen."
                    : `${unnamed} accounts have no name. You can enter them on the next screen.`}
                </p>
              )}
            </ListSection>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-body text-muted-foreground">No account in this file can be added yet.</p>
              {another}
            </div>
          )}
          <ListProblems problems={result.problems} />
        </>
      )}
    </Modal>
  );
}
