"use client";

/**
 * Upload sandbox (`/sandbox/upload-modals`): every "upload a file" modal, opened in each of its states, to see and
 * restyle them in one place. Each button opens the real component, so an edit to it shows here and in the app at once.
 * The contents come from sample rows put through the real readers (`parseAccountRows`, `parsePeopleCsv`), so every
 * message is one the app would show. Development only.
 */

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { UploadAccountsDialog } from "@/components/corporate/onboarding/UploadAccountsDialog";
import { ReviewListDialog, UploadListDialog } from "@/components/corporate/onboarding/RequestPeople";
import { parseAccountRows, type AccountListResult } from "@/lib/account-list";
import { parsePeopleCsv, type PeopleListResult } from "@/lib/corporate/people-list";
import { typedAccount } from "@/lib/corporate-enrolment";
import { SHOW_DEMO_TOOLS } from "@/lib/demo-tools";
import { switchTheme } from "@/lib/theme-transition";
import type { SheetRow } from "@/lib/xlsx";

/** The two accounts the sample request lists; the people list's Accounts column points at them by their last digits. */
const ACCOUNTS = [
  typedAccount("1001234567890", "Adinkra Textiles Ltd"),
  typedAccount("1001234577100", "Adinkra Textiles Ltd - Payroll"),
];

const sheet = (rows: string[][]): SheetRow[] => rows.map((cells, i) => ({ row: i + 1, cells }));

/** A file with good rows, one without a name, and rows the reader refuses. */
const ACCOUNTS_MIXED = sheet([
  ["Account Number", "Account Name"],
  ["1001234567890", "Adinkra Textiles Ltd"],
  ["1001234577100", "Adinkra Textiles Ltd - Payroll"],
  ["1001234588211", ""],
  ["10012345", "Adinkra Textiles Ltd - Savings"],
  ["1001234567890", "Adinkra Textiles Ltd"],
]);

/** A file without the Account Number column. */
const ACCOUNTS_REFUSED = sheet([["Number on account", "Name"], ["1001234567890", "Adinkra Textiles Ltd"]]);

const PEOPLE_HEADER = "Full Name,Email Address,Mobile Number,Date of Birth,Role,Limit for One Payment (GHS),Accounts";

/** Three good users and three rows the reader refuses. */
const PEOPLE_MIXED = [
  PEOPLE_HEADER,
  "Adwoa Mensah,adwoa.mensah@adinkratextiles.com,024 430 0420,14 March 1988,Initiator,50000,7890",
  "Kofi Boateng,kofi.boateng@adinkratextiles.com,020 555 0188,2 June 1979,Authorizer,250000,All",
  "Esi Owusu,esi.owusu@adinkratextiles.com,055 210 3344,30 November 1992,Viewer,,All",
  "Yaw Darko,yaw.darko@adinkratextiles.com,0244,5 January 1990,Initiator,,7890",
  "Ama Serwaa,ama.serwaa@adinkratextiles.com,024 111 2222,9 April 1991,Manager,,All",
  "Kwame Asante,kwame.asante@adinkratextiles.com,027 333 4444,1 January 1985,Initiator,,1234",
].join("\n");

/** Only rows the reader refuses: nobody to add. */
const PEOPLE_NONE = [PEOPLE_HEADER, "Yaw Darko,yaw.darko@adinkratextiles.com,0244,5 January 1990,Initiator,,7890"].join("\n");

/** A file missing required columns; the app says this in a toast, not a modal. */
const PEOPLE_REFUSED = ["Full Name,Email Address", "Adwoa Mensah,adwoa.mensah@adinkratextiles.com"].join("\n");

type Open =
  | { kind: "accounts"; initial?: { result?: AccountListResult; problem?: string } }
  | { kind: "people-upload"; problem?: string }
  | { kind: "people-review"; review: PeopleListResult }
  | null;

export default function UploadModalsSandboxPage() {
  if (!SHOW_DEMO_TOOLS) notFound();
  return <Sandbox />;
}

function Sandbox() {
  const { resolvedTheme, setTheme } = useTheme();
  // The server doesn't know the theme, so the switch shows only once the page is running in the browser.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const theme = resolvedTheme === "dark" ? "dark" : "light";
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  const accountsMixed = useMemo(() => parseAccountRows(ACCOUNTS_MIXED), []);
  const accountsRefused = useMemo(() => parseAccountRows(ACCOUNTS_REFUSED), []);
  const peopleMixed = useMemo(() => parsePeopleCsv(PEOPLE_MIXED, ACCOUNTS, []), []);
  const peopleNone = useMemo(() => parsePeopleCsv(PEOPLE_NONE, ACCOUNTS, []), []);
  const peopleRefused = useMemo(() => parsePeopleCsv(PEOPLE_REFUSED, ACCOUNTS, []), []);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-10 px-3 py-6 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-h2">Upload modals</h1>
          {mounted && (
            <SegmentedControl
              aria-label="Theme"
              value={theme}
              onChange={(v) => switchTheme(v as "light" | "dark", () => setTheme(v))}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          )}
        </header>

        <Group title="Accounts" file="components/corporate/onboarding/UploadAccountsDialog.tsx">
          <Button type="button" variant="outline" size="md" onClick={() => setOpen({ kind: "accounts" })}>
            Choose a File
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => setOpen({ kind: "accounts", initial: "problem" in accountsRefused ? { problem: accountsRefused.problem } : undefined })}
          >
            File Refused
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => setOpen({ kind: "accounts", initial: "problem" in accountsMixed ? undefined : { result: accountsMixed } })}
          >
            Ready to Add, With Problems
          </Button>
        </Group>

        <Group title="Authorised Users" file="components/corporate/onboarding/RequestPeople.tsx (UploadListDialog, ReviewListDialog)">
          <Button type="button" variant="outline" size="md" onClick={() => setOpen({ kind: "people-upload" })}>
            Choose a File
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => {
              if (!("problem" in peopleMixed)) setOpen({ kind: "people-review", review: peopleMixed });
            }}
          >
            Review, With Problems
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => {
              if (!("problem" in peopleNone)) setOpen({ kind: "people-review", review: peopleNone });
            }}
          >
            Review, Nobody to Add
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => {
              if ("problem" in peopleRefused) setOpen({ kind: "people-upload", problem: peopleRefused.problem });
            }}
          >
            File Refused
          </Button>
        </Group>
      </div>

      {open?.kind === "accounts" && (
        <UploadAccountsDialog
          initial={open.initial}
          onClose={close}
          onAdd={(list) => toast.success(`Would add ${list.length} accounts`)}
        />
      )}
      {open?.kind === "people-upload" && (
        <UploadListDialog
          accounts={ACCOUNTS}
          initialProblem={open.problem}
          onClose={close}
          onFile={async (file) => {
            close();
            toast.success(`Would read ${file.name}`);
            return undefined;
          }}
        />
      )}
      {open?.kind === "people-review" && (
        <ReviewListDialog
          review={open.review}
          onClose={close}
          onAdd={(people) => {
            close();
            toast.success(`Would add ${people.length} users`);
          }}
        />
      )}
    </div>
  );
}

function Group({ title, file, children }: { title: string; file: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-h4">{title}</h2>
        <p className="text-caption text-muted-foreground">{file}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}
