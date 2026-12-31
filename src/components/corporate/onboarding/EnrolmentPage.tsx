"use client";

/**
 * A business that banks with GCB asks for internet banking online: /business/register/company or
 * /business/register/sole-proprietor, which render this page with the kind of business fixed by the route.
 *
 * The bank's paper form (GCB/IBCAF/2014/038) rethought, not copied (designer, 2026-11-26; prototype in
 * prototype/corporate-form-prototype.html), in six steps: your details, the business's details, its address, the account
 * numbers, the authorised users and what each may do, then the letter. The letter is written from the answers; the signatories
 * sign it, each user signs beside their name, and it comes back as an upload. Nothing is looked up online: staff match
 * the account numbers in Flexcube and check the letter against the answers.
 *
 * The request is saved when the letter step opens, because signatures take days. The emailed link
 * (`?upload=<reference>`) opens the upload screen. Model: `lib/corporate-enrolment.ts`.
 *
 * On a wide screen the steps run down the left with the form beside them (`EnrolmentDesktopShell`, layout 2 of the
 * desktop explorations, chosen 2026-11-26); phones and narrow windows keep the onboarding card. Each step's content and
 * button are built once below and placed in either frame. The copy is formal (designer, 2026-11-26).
 */

import { FilePreviewDialog, isPdfName } from "@/components/ui/file-preview";
import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { SuccessCheck } from "@/components/success/SuccessCheck";
import { Download, Eye, FileText, Paperclip, Plus, Upload, X } from "@/components/ui/icons";
import AuthLayout from "@/components/auth/AuthLayout";
import EnrolmentDesktopShell, { type ShellStep } from "@/components/corporate/onboarding/EnrolmentDesktopShell";
import { MAX_FILE_MB, toAttachedFile, withinSizeLimit, type AttachedFile } from "@/components/corporate/onboarding/LetterUpload";
import RequestPeople from "@/components/corporate/onboarding/RequestPeople";
import { UploadAccountsDialog } from "@/components/corporate/onboarding/UploadAccountsDialog";
import EnrolmentLoader from "@/components/corporate/onboarding/EnrolmentLoader";
import TermsDialog from "@/components/corporate/onboarding/TermsDialog";
import {
  downloadRequestForm,
  requestFormBlob,
  letterDataFrom,
  type RequestLetterData,
} from "@/components/corporate/onboarding/request-letter";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { CountryCombobox } from "@/components/ui/country-combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  accountNumberProblem,
  businessAddressReady,
  businessRecord,
  cleanAccountNumber,
  COMPANY_COUNTRIES,
  CORPORATE_BANKING_TEAM,
  CORPORATE_SERVICES,
  ENROLMENT_DEMO,
  ENROLMENT_PROGRESS_STEPS,
  findCorporateEnrolmentScenario,
  GCB_ACCOUNT_DIGITS,
  GHANA_REGIONS,
  ghanaPostalCode,
  isGhanaPostalCode,
  isPaymentService,
  newEnrolmentReference,
  OFFERED_SERVICES,
  roleActs,
  typedAccount,
  usersReady,
  withViewing,
  type BusinessKind,
  type CompanyApplicant,
  type CorporateEnrolmentStep,
  type CorporateService,
  type CorporateUserDraft,
  type EnrolmentApplication,
} from "@/lib/corporate-enrolment";
import { cn } from "@/lib/utils";
import { getEnrolment, submitEnrolment, uploadEnrolmentLetter } from "@/lib/enrolment-store";
import { deliverAcknowledgmentEmail } from "@/lib/corporate/mail-inbox";
import {
  deleteDraft,
  DRAFT_DAYS,
  getDraft,
  newDraftId,
  resumableFor,
  saveDraft,
  type EnrolmentDraft,
} from "@/lib/corporate/enrolment-drafts";
import { displayInternationalPhone, isCompletePhone } from "@/lib/phone";
import { useWideScreen } from "@/lib/use-wide-screen";

const DEMO_REFERENCE = "ENR-2026-0814";

type Step = CorporateEnrolmentStep;

const EMPTY_BUSINESS = {
  name: "",
  email: "",
  phone: "",
  secondaryPhone: "",
  buildingNumber: "",
  street: "",
  postBox: "",
  postalCode: "",
  town: "",
  landmark: "",
  postalAddress: "",
  region: "",
  country: "GH",
};

const noopSubscribe = () => () => {};
/** How long the small loader holds before the form appears (designer, 2026-11-27). */
const LOADER_HOLD_MS = 600;

/** A dropped file skips the picker's filter, so its type is checked here: PDF or Word only, no images. */
const isLetterFile = (file: File) => /\.(pdf|docx?)$/i.test(file.name);

const LETTER_TYPES =
  ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Supporting documents may also be a photo of each page (an ID copy, a certificate). */
const isSupportFile = (file: File) => isLetterFile(file) || /\.(jpe?g|png)$/i.test(file.name);
const SUPPORT_TYPES = `${LETTER_TYPES},.jpg,.jpeg,.png,image/jpeg,image/png`;

/** Which of the two required documents a file is, by its name: the form, the letter, or neither. */
function guessRequired(name: string): "form" | "letter" | "" {
  const n = name.toLowerCase();
  if (/form|ibcaf/.test(n)) return "form";
  if (/letter|request/.test(n)) return "letter";
  return "";
}

function CorporateEnrolmentFlow({ routeKind }: { routeKind: BusinessKind }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const scenarioParam = searchParams.get("scenario");
  const uploadParam = searchParams.get("upload");
  const draftParam = searchParams.get("draft");
  const [kind, setKind] = useState<BusinessKind>(routeKind);
  /** For sole proprietors, only the signed application form is mandatory; the formal letter is optional. */
  const letterRequired = kind !== "sole";

  const [step, setStep] = useState<Step>(uploadParam ? "upload" : "details");
  const [busy, setBusy] = useState(false);

  const [requesterName, setRequesterName] = useState("");
  const [requesterMobile, setRequesterMobile] = useState("");
  // Both phone fields take any country, Ghana first (designer, 2026-11-27).
  const [requesterCountry, setRequesterCountry] = useState("GH");
  const [businessPhoneCountry, setBusinessPhoneCountry] = useState("GH");
  const [businessSecondaryPhoneCountry, setBusinessSecondaryPhoneCountry] = useState("GH");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [business, setBusiness] = useState(EMPTY_BUSINESS);
  const [services, setServices] = useState<CorporateService[]>([]);

  const [accountInputs, setAccountInputs] = useState<string[]>([""]);
  const [accountNames, setAccountNames] = useState<string[]>([""]);
  const [touched, setTouched] = useState<number[]>([]);
  // Account names left empty, said once they leave the field (like the numbers).
  const [namesTouched, setNamesTouched] = useState<number[]>([]);
  const [uploadingAccounts, setUploadingAccounts] = useState(false);

  /** Adds accounts from a spreadsheet after the ones already typed. A number already in the form keeps its row; the
   *  file's name fills it only where none was typed. */
  function addAccounts(list: { number: string; name: string }[]) {
    const fromFile = new Map(list.map((a) => [a.number, a.name]));
    const kept = accountInputs
      .map((number, i) => ({ number, name: accountNames[i] ?? "" }))
      .filter(({ number }) => cleanAccountNumber(number) !== "")
      .map((a) =>
        a.name.trim()
          ? a
          : {
              ...a,
              name: fromFile.get(cleanAccountNumber(a.number)) ?? a.name,
            },
      );
    const have = new Set(kept.map((a) => cleanAccountNumber(a.number)));
    const fresh = list.filter((a) => !have.has(a.number));
    const next = [...kept, ...fresh];
    setAccountInputs(next.length > 0 ? next.map((item) => item.number) : [""]);
    setAccountNames(next.length > 0 ? next.map((item) => item.name) : [""]);
    setTouched([]);
    setNamesTouched([]);
  }
  const [users, setUsers] = useState<CorporateUserDraft[]>([]);

  const [reference, setReference] = useState(uploadParam ?? "");
  /** The saved request, on the upload screen. Undefined while loading, null when the link matches nothing. */
  const [savedRequest, setSavedRequest] = useState<EnrolmentApplication | null | undefined>(undefined);
  const [letter, setLetter] = useState<AttachedFile | null>(null);
  /** The signed application form, the second document (bank call, 2026-12-18). */
  const [form, setForm] = useState<AttachedFile | null>(null);
  const [agreed, setAgreed] = useState(false);
  /** The documents' contents when last downloaded, so a later change to the answers asks for new ones. */
  const [downloadedAs, setDownloadedAs] = useState<string | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);
  const [uploadedOpen, setUploadedOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  /** The prepared application form, as a PDF the person can read before they print it. */
  const [previewForm, setPreviewForm] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  /** The draft this request saves to. Set on the first save after "Your Details", or by the emailed link. */
  const draftId = useRef<string | null>(draftParam);
  /** True when a continue link points at a draft that has gone (expired, or already sent as a request). */
  const [draftGone, setDraftGone] = useState(false);
  /** The title of the upload row a file is dragged over, so only that row lights up. */
  const [dragging, setDragging] = useState<string | null>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const othersInput = useRef<HTMLInputElement>(null);
  /** Which document the next chosen file is for: set by a row's Upload button, empty for Add Another. */
  const pickKind = useRef<"form" | "letter" | "">("");
  /** Any other documents added beside the signed form and letter (a board resolution, ID copies, a certificate). */
  const [others, setOthers] = useState<AttachedFile[]>([]);
  const [otherPreview, setOtherPreview] = useState<AttachedFile | null>(null);

  // Numbers are recorded with their country code ("+233 24 123 4567"), so a number abroad reads right on the letter.
  const requester: CompanyApplicant = {
    name: requesterName.trim(),
    mobile: displayInternationalPhone(requesterMobile, requesterCountry),
    email: requesterEmail.trim(),
    isSignatory: false,
  };
  const businessOut = {
    ...business,
    phone: displayInternationalPhone(business.phone, businessPhoneCountry),
  };
  const requesterMobileError =
    requesterMobile && !isCompletePhone(requesterMobile, requesterCountry) ? "Please enter a complete mobile number." : "";
  const businessPhoneError =
    business.phone && !isCompletePhone(business.phone, businessPhoneCountry) ? "Please enter a complete telephone number." : "";
  const detailsReady = requester.name !== "" && requester.email.includes("@") && isCompletePhone(requesterMobile, requesterCountry);
  const businessReady =
    business.name.trim() !== "" &&
    business.email.includes("@") &&
    isCompletePhone(business.phone, businessPhoneCountry) &&
    business.town.trim() !== "" &&
    business.landmark.trim() !== "";
  const needsBillingAddress = services.includes("trade");
  const servicesReady = services.length > 0;
  const addressReady = businessAddressReady(business);
  const [postalTouched, setPostalTouched] = useState(false);
  const postalError =
    business.country === "GH" && postalTouched && business.postalCode && !isGhanaPostalCode(business.postalCode)
      ? "Enter two letters and three digits, as at the start of your digital address."
      : "";

  /* Accounts: typed numbers, checked for shape only. The field keeps digits and stops at 13, so the only mistake left
     is a short number, said once they leave the field. */
  const accountErrors = accountInputs.map((raw, i) => {
    const problem = accountNumberProblem(raw);
    const clean = cleanAccountNumber(raw);
    if (problem && touched.includes(i)) return problem;
    if (!problem && clean && accountInputs.findIndex((x) => cleanAccountNumber(x) === clean) !== i) {
      return "This account has already been added.";
    }
    return "";
  });
  const filledAccounts = accountInputs.filter((a) => cleanAccountNumber(a));
  // Every account typed needs the name shown on it: staff match the two against the bank's records.
  const nameMissing = (i: number) => Boolean(cleanAccountNumber(accountInputs[i] ?? "")) && !(accountNames[i] ?? "").trim();
  const nameErrors = accountInputs.map((_, i) =>
    nameMissing(i) && namesTouched.includes(i) ? "Enter the name shown on the account." : "",
  );
  const accountsLack =
    filledAccounts.length === 0
      ? "Enter an Account Number"
      : filledAccounts.some((a) => accountNumberProblem(a))
        ? "Correct the Account Numbers"
        : new Set(filledAccounts.map(cleanAccountNumber)).size !== filledAccounts.length
          ? "Remove the Duplicate Account"
          : accountInputs.some((_, i) => nameMissing(i))
            ? "Enter the Account Names"
            : "";
  const accounts = useMemo(
    () =>
      accountInputs
        .map((number, i) => ({
          number: cleanAccountNumber(number),
          name: accountNames[i] ?? "",
        }))
        .filter(({ number }) => number && !accountNumberProblem(number))
        .filter(({ number }, i, all) => all.findIndex((item) => item.number === number) === i)
        .map(({ number, name }) => typedAccount(number, name)),
    [accountInputs, accountNames],
  );

  const peopleLack = usersReady(users, kind);

  /* The letter, from the answers here or from the saved request on the upload screen. */
  const letterData: RequestLetterData | null =
    step === "upload"
      ? savedRequest
        ? letterDataFrom(savedRequest)
        : null
      : {
          reference,
          business: { kind, ...businessOut },
          applicant: requester,
          accounts,
          users,
        };
  const letterKey = letterData ? JSON.stringify(letterData) : "";
  const outOfDate = step === "letter" && downloadedAs !== null && downloadedAs !== letterKey;

  /* The steps down the left on a wide screen, the card otherwise. */
  const wide = useWideScreen();
  // True once in the browser. Until then the width is unknown, so nothing is drawn rather than a card that turns into
  // the wide layout a moment later (designer, 2026-11-26: the card "collapsed" on the way in).
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  // A short beat with the small loader before the form appears, so the way in reads as one step (designer, 2026-11-27).
  const [held, setHeld] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setHeld(false), LOADER_HOLD_MS);
    return () => window.clearTimeout(t);
  }, []);
  const activeSteps = useMemo(
    () => (needsBillingAddress ? ENROLMENT_PROGRESS_STEPS : ENROLMENT_PROGRESS_STEPS.filter((s) => s !== "address")),
    [needsBillingAddress],
  );
  const progress = activeSteps.indexOf(step);
  // The furthest step opened; on a wide screen any step before it can be reopened from the list.
  const [reached, setReached] = useState(0);
  if (progress > reached) setReached(progress);

  // `?scenario=` opens the flow on a given screen (the Demo hub links with it), with the screens before it filled in.
  const appliedScenario = useRef<string | null>(null);
  useEffect(() => {
    if (!scenarioParam || appliedScenario.current === scenarioParam) return;
    appliedScenario.current = scenarioParam;
    const scenario = findCorporateEnrolmentScenario(scenarioParam);
    if (!scenario) return;
    const k = scenario.kind ?? "company";
    setKind(k);
    const order: Step[] = [...ENROLMENT_PROGRESS_STEPS, "submitted"];
    const at = scenario.step === "upload" ? order.length : order.indexOf(scenario.step);
    if (at > 0) {
      setRequesterName(ENROLMENT_DEMO.requester.name);
      setRequesterMobile(ENROLMENT_DEMO.requester.mobile);
      setRequesterCountry("GH");
      setRequesterEmail(ENROLMENT_DEMO.requester.email);
    }
    if (at > 1) {
      setBusiness(ENROLMENT_DEMO.business);
      setBusinessPhoneCountry("GH");
    }
    if (at > 2) {
      setServices(OFFERED_SERVICES.map((s) => s.id));
    }
    if (at > 3) {
      setAccountInputs(ENROLMENT_DEMO.accounts);
      setAccountNames(ENROLMENT_DEMO.accounts.map(() => ENROLMENT_DEMO.business.name));
    }
    if (at > 4) {
      setUsers(ENROLMENT_DEMO.users);
      setReference(DEMO_REFERENCE);
    }
    if (at >= 5) {
      // The letter step saves the request, so the demo does too; the upload screen opens on that saved request.
      const saved = submitEnrolment({
        reference: DEMO_REFERENCE,
        company: businessRecord({
          kind: k,
          ...ENROLMENT_DEMO.business,
          phone: displayInternationalPhone(ENROLMENT_DEMO.business.phone),
        }),
        accounts: ENROLMENT_DEMO.accounts.map((number) => typedAccount(number, ENROLMENT_DEMO.business.name)),
        applicant: {
          ...ENROLMENT_DEMO.requester,
          mobile: displayInternationalPhone(ENROLMENT_DEMO.requester.mobile),
          isSignatory: false,
        },
        users: ENROLMENT_DEMO.users,
        businessKind: k,
      });
      setSavedRequest(saved);
    }
    setStep(scenario.step);
  }, [scenarioParam]);

  // The emailed link: find the saved request once the store (local storage) can be read.
  useEffect(() => {
    if (uploadParam) setSavedRequest(getEnrolment(uploadParam) ?? null);
  }, [uploadParam]);

  // The emailed link or Resume Your Application: open the draft on the step it was left at, answers as they were.
  const appliedDraft = useRef<string | null>(null);
  useEffect(() => {
    if (!draftParam || appliedDraft.current === draftParam) return;
    appliedDraft.current = draftParam;
    const d = getDraft(draftParam);
    if (!d) {
      setDraftGone(true);
      return;
    }
    setKind(d.kind);
    setRequesterName(d.requester.name);
    setRequesterMobile(d.requester.mobile);
    setRequesterCountry(d.requester.country);
    setRequesterEmail(d.requester.email);
    // Drafts saved before the address had its own step lack its parts; they start empty.
    setBusiness({ ...EMPTY_BUSINESS, ...d.business });
    setBusinessPhoneCountry(d.businessPhoneCountry);
    setAccountInputs(d.accountInputs.length > 0 ? d.accountInputs : [""]);
    setAccountNames(d.accountNames?.length === d.accountInputs.length ? d.accountNames : d.accountInputs.map(() => ""));
    setUsers(d.users);
    setStep(d.step);
    toast.success("Your answers are as you left them.");
  }, [draftParam]);

  // Saved at every step once "Your Details" is done (designer, 2026-12-01), so closing the tab loses nothing. The
  // first save sends the link to carry on, once.
  const draftStep: EnrolmentDraft["step"] | null =
    step === "business" || step === "services" || step === "address" || step === "accounts" || step === "people" ? step : null;
  useEffect(() => {
    if (!draftStep || !detailsReady) return;
    // A link being opened: wait until its answers are in, so they aren't overwritten by the empty form.
    if (draftParam && appliedDraft.current !== draftParam) return;
    const first = !draftId.current;
    // Said once per email address: someone with an application already saved has had this message and the link.
    const announce = first && resumableFor(requesterEmail).length === 0;
    if (first) draftId.current = newDraftId();
    saveDraft({
      id: draftId.current!,
      kind,
      step: draftStep,
      requester: {
        name: requesterName,
        mobile: requesterMobile,
        country: requesterCountry,
        email: requesterEmail,
      },
      business,
      businessPhoneCountry,
      services,
      accountInputs,
      accountNames,
      users,
    });
    if (first) {
      // The address carries the draft, so a refresh or a shared link comes back to the same step. Marked as applied
      // first, so this doesn't reload the answers it has just saved.
      appliedDraft.current = draftId.current;
      router.replace(`${pathname}?draft=${draftId.current}`, { scroll: false });
    }
    if (announce) toast.success(`Responses saved as you go. Link sent to ${requesterEmail.trim()}.`);
  }, [
    draftStep,
    detailsReady,
    draftParam,
    pathname,
    router,
    kind,
    requesterName,
    requesterMobile,
    requesterCountry,
    requesterEmail,
    business,
    businessPhoneCountry,
    services,
    accountInputs,
    accountNames,
    users,
  ]);

  /** Users keep only accounts still on the request; viewers see all of them. */
  function syncedUsers(): CorporateUserDraft[] {
    const ids = accounts.map((a) => a.id);
    return users.map((u) => ({
      ...u,
      accountIds: u.accountIds.filter((id) => ids.includes(id)),
    }));
  }

  /** Opens one of the active steps, as long as every step before it is complete. */
  function goToStep(i: number) {
    const stepReady: Record<CorporateEnrolmentStep, boolean> = {
      details: detailsReady,
      business: businessReady,
      services: servicesReady,
      address: addressReady,
      accounts: !accountsLack,
      people: !peopleLack,
      letter: true,
      submitted: true,
      upload: true,
    };
    // An earlier step is incomplete (a saved request from before a field was added): open it, never a dead button.
    const incomplete = activeSteps.slice(0, i).find((s) => !stepReady[s]);
    if (incomplete) {
      setStep(incomplete);
      return;
    }
    const target = activeSteps[i];
    if (target === "people" || target === "letter") {
      const next = syncedUsers();
      setUsers(next);
      if (target === "letter") return goToLetter(next);
    }
    setStep(target);
  }

  function goToLetter(list: CorporateUserDraft[] = users) {
    if (usersReady(list, kind)) return;
    const ref = reference || newEnrolmentReference();
    setReference(ref);
    // Saved now, so the requester can come back with the signed letter from the emailed link. The draft has done its job.
    if (draftId.current) deleteDraft(draftId.current);
    draftId.current = null;
    setSavedRequest(
      submitEnrolment({
        reference: ref,
        company: businessRecord({ kind, ...businessOut }),
        accounts,
        applicant: requester,
        users: list,
        businessKind: kind,
      }),
    );
    setStep("letter");
  }

  /**
   * Files dropped or chosen. The first two fill the signed form and the signed letter, matched by name where it says
   * which is which and in order otherwise; anything after those is an extra document (designer, 2026-12-18).
   */
  function takeFiles(all: File[]) {
    const list = withinSizeLimit(all);
    let nextForm = form;
    let nextLetter = letter;
    const rest: File[] = [];
    for (const file of list) {
      if (!isSupportFile(file)) {
        toast.error(`${file.name} is not a PDF, Word or image file.`);
        continue;
      }
      const guess = isLetterFile(file) ? guessRequired(file.name) : "";
      if (guess === "form" && !nextForm) nextForm = toAttachedFile(file);
      else if (guess === "letter" && !nextLetter) nextLetter = toAttachedFile(file);
      else rest.push(file);
    }
    const added: AttachedFile[] = [];
    for (const file of rest) {
      if (isLetterFile(file) && !nextForm) nextForm = toAttachedFile(file);
      else if (letterRequired && isLetterFile(file) && !nextLetter) nextLetter = toAttachedFile(file);
      else added.push(toAttachedFile(file));
    }
    if (nextForm !== form) setForm(nextForm);
    if (nextLetter !== letter) setLetter(nextLetter);
    if (added.length > 0) setOthers((o) => (o.length > 0 ? o : [added[0]]));
  }

  /** File added from the "Other Document" field: always a single extra, never matched to the signed form or letter. */
  function addOthers(all: File[]) {
    const list = withinSizeLimit(all);
    for (const file of list) {
      if (!isSupportFile(file)) {
        toast.error(`${file.name} is not a PDF, Word or image file.`);
        continue;
      }
      setOthers((prev) => {
        for (const old of prev) if (old.url) URL.revokeObjectURL(old.url);
        return [toAttachedFile(file)];
      });
      return;
    }
  }

  function removeUpload(which: "form" | "letter" | number) {
    if (which === "form") {
      if (form?.url) URL.revokeObjectURL(form.url);
      setForm(null);
    } else if (which === "letter") {
      if (letter?.url) URL.revokeObjectURL(letter.url);
      setLetter(null);
    } else {
      const gone = others[which];
      if (gone?.url) URL.revokeObjectURL(gone.url);
      setOthers((o) => o.filter((_, i) => i !== which));
    }
    setAgreed(false);
  }

  function handleSubmit() {
    if (!form || (letterRequired && !letter) || !agreed) return;
    setBusy(true);
    window.setTimeout(() => {
      const sent = uploadEnrolmentLetter(
        reference,
        letter ? { fileName: letter.name, fileSize: letter.size } : undefined,
        { fileName: form.name, fileSize: form.size },
        others.map((o) => ({ fileName: o.name, fileSize: o.size })),
      );
      // At submission, send only the acknowledgment. The setup email is delivered after staff approve the request.
      if (sent) deliverAcknowledgmentEmail(sent);
      setBusy(false);
      setStep("submitted");
    }, 700);
  }

  /* ── Submitted ───────────────────────────────────────────────────────────── */

  if (step === "submitted") {
    // Nothing is verified yet, so the screen never says which of the two will call: naming the company's RM would
    // reveal, to anyone who typed its account numbers, that it has one. The email addresses are not shown: updates go
    // to the requester and the company (designer, 2026-12-10). The request ID is shown and emailed (designer, 2026-12-10,
    // which overrides the 2026-12-01 decision to leave it off).
    return (
      <AuthLayout
        title="Request Submitted"
        description="We will contact you within 48 hours. Updates will be sent to the requester and the company's official email."
        hero={<SuccessCheck compact />}
        align="center"
        width="compact"
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-baseline justify-between gap-4 rounded-2xl bg-tile px-4 py-3">
            <span className="text-caption text-muted-foreground">Reference Code</span>
            <span className="tabular text-body text-foreground">{reference}</span>
          </div>
          <p className="text-center text-caption text-muted-foreground">
            After approval, you will receive an email with a secure link to create your password and PIN.
          </p>
          <Button size="md" className="w-full" onClick={() => router.push("/login?type=business")}>
            Return to Login
          </Button>
        </div>
      </AuthLayout>
    );
  }

  /* ── The emailed link, when it can't be used ─────────────────────────────── */

  if (step === "upload" && savedRequest !== undefined && (!savedRequest || savedRequest.status !== "awaiting_letter")) {
    return (
      <AuthLayout
        title={savedRequest ? "Documents Already Received" : "Request Not Found"}
        description={
          savedRequest
            ? "We will email you once it has been verified."
            : `Please check the link in your email, or call us on ${CORPORATE_BANKING_TEAM.phone}.`
        }
        align="center"
        width="compact"
      >
        <Button size="md" className="w-full" onClick={() => router.push("/login?type=business")}>
          Return to Login
        </Button>
      </AuthLayout>
    );
  }

  /* ── A continue link whose draft has gone ────────────────────────────────── */

  if (draftGone) {
    return (
      <AuthLayout
        title="Request Not Found"
        description={`Saved requests are kept for ${DRAFT_DAYS} days. A request that reached the letter carries on from the upload link instead.`}
        align="center"
        width="compact"
      >
        <Button size="md" className="w-full" onClick={() => router.push("/business/register/business-type")}>
          Start a New Request
        </Button>
      </AuthLayout>
    );
  }

  /* ── The steps ───────────────────────────────────────────────────────────── */

  if (!mounted || held) return <EnrolmentLoader />;

  // Before "Your Details" is done nothing is saved, so leaving from the first step asks first (designer, 2026-11-26).
  // From step 2 the answers are saved, so leaving is Finish Later and keeps them (designer, 2026-12-01).
  const leave = () => router.push("/business/register/business-type");
  const saving = draftStep !== null && detailsReady;
  const leaveDialog = (
    <Modal
      open={leaveOpen}
      onOpenChange={setLeaveOpen}
      title={saving ? "Finish Later?" : "Leave This Request?"}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="md" onClick={() => setLeaveOpen(false)}>
            Stay on This Page
          </Button>
          {saving ? (
            <Button size="md" onClick={() => router.push("/business/register")}>
              Leave
            </Button>
          ) : (
            <Button variant="destructive" size="md" onClick={leave}>
              Leave and Discard
            </Button>
          )}
        </>
      }
    >
      <p className="text-body text-muted-foreground">
        {saving
          ? `Continue from the link sent to ${requester.email}, or resume it from the business login page.`
          : step === "letter"
            ? `Your request has been saved, and the link to upload the signed form and letter has been sent to ${requester.email}. If you go back now, you will need to start again to change your answers.`
            : "If you go back now, the information you have entered will be lost and you will need to start again."}
      </p>
    </Modal>
  );
  const finishLater = saving ? () => setLeaveOpen(true) : undefined;

  const HEAD: Record<Exclude<Step, "submitted">, { title: string; nav: string; description?: string }> = {
    details: {
      title: "Your Details",
      nav: "Your details",
      description:
        "Anyone authorised to submit this request on behalf of the organisation may complete this section. Updates will be sent to you.",
    },
    business: {
      title: "Business Details",
      nav: "Business details",
      description: "Please provide the business's registered details.",
    },
    services: {
      title: "Services",
      nav: "Services",
      description: "Select the services your business needs. Trade and Term Deposits are coming soon.",
    },
    address: {
      title: "Billing Address",
      nav: "Billing address",
      description: "Please provide the billing address required for Trade Transactions & Payments.",
    },
    accounts: {
      title: "Accounts",
      nav: "Accounts",
      description: "Please list the accounts to be enabled for internet banking.",
    },
    people: {
      title: "Authorised Users",
      nav: "Authorised users",
      description: "Please add each person who will use internet banking. Initiators and authorisers may also view.",
    },
    letter: {
      title: "Required Documents",
      nav: "Required documents",
      description: letterRequired
        ? "Download both documents, have your signatories sign, and upload."
        : "Download the application form, sign it, and upload. The letter of request is optional.",
    },
    upload: {
      title: letterRequired ? "Upload the Signed Documents" : "Upload the Signed Form",
      nav: "",
      description: savedRequest ? `${savedRequest.companyName} · ${reference}` : reference,
    },
  };
  // Back goes one step, the same as Previous. On the first step it asks before leaving the form.
  const BACK: Partial<Record<Step, () => void>> = {
    details: () => setLeaveOpen(true),
    business: () => setStep("details"),
    services: () => setStep("business"),
    address: () => setStep("services"),
    accounts: () => setStep(needsBillingAddress ? "address" : "services"),
    people: () => setStep("accounts"),
    letter: () => setStep("people"),
  };
  const desktop = wide && progress >= 0;
  // Under the card's narrow column the button is full width; beside Back on a wide screen it sizes to its label.
  const actionWidth = desktop ? "min-w-40" : "w-full";
  // Two to a line on a wide screen; stacked in the narrow card.
  const pairRow = desktop ? "grid grid-cols-2 items-start gap-4" : "contents";

  /* 1. Who is making the request. */
  const detailsContent = (
    <form
      id="enrol-step"
      onSubmit={(e) => {
        e.preventDefault();
        goToStep(1);
      }}
      className="flex flex-col gap-4"
    >
      <Field label="Full Name" htmlFor="requesterName">
        <Input id="requesterName" autoComplete="name" value={requesterName} onChange={(e) => setRequesterName(e.target.value)} autoFocus />
      </Field>
      <Field label="Mobile Number" htmlFor="requesterMobile" error={requesterMobileError}>
        <PhoneInput
          id="requesterMobile"
          value={requesterMobile}
          onValueChange={setRequesterMobile}
          country={requesterCountry}
          onCountryChange={(code) => {
            setRequesterCountry(code);
            setRequesterMobile("");
          }}
        />
      </Field>
      <Field label="Email Address" htmlFor="requesterEmail">
        <Input
          id="requesterEmail"
          type="email"
          autoComplete="email"
          placeholder="Enter your email address"
          value={requesterEmail}
          onChange={(e) => setRequesterEmail(e.target.value)}
        />
      </Field>
    </form>
  );

  /* 2. The business, as typed. Nothing is looked up. */
  const businessContent = (
    <form
      id="enrol-step"
      onSubmit={(e) => {
        e.preventDefault();
        goToStep(2);
      }}
      className="flex flex-col gap-4"
    >
      <Field label="Registered Name" htmlFor="businessName">
        <Input
          id="businessName"
          autoComplete="organization"
          value={business.name}
          onChange={(e) => setBusiness({ ...business, name: e.target.value })}
          autoFocus
        />
      </Field>
      <Field label="Official Email Address" htmlFor="businessEmail">
        <Input
          id="businessEmail"
          type="email"
          placeholder="info@company.com"
          value={business.email}
          onChange={(e) => setBusiness({ ...business, email: e.target.value })}
        />
      </Field>
      <div className={pairRow}>
        <Field label="Official Phone Number" htmlFor="businessPhone" error={businessPhoneError}>
          <PhoneInput
            id="businessPhone"
            value={business.phone}
            onValueChange={(v) => setBusiness({ ...business, phone: v })}
            country={businessPhoneCountry}
            onCountryChange={(code) => {
              setBusinessPhoneCountry(code);
              setBusiness({ ...business, phone: "" });
            }}
          />
        </Field>
        <Field label="Secondary Phone Number" htmlFor="businessSecondaryPhone" optional>
          <PhoneInput
            id="businessSecondaryPhone"
            value={business.secondaryPhone}
            onValueChange={(v) => setBusiness({ ...business, secondaryPhone: v })}
            country={businessSecondaryPhoneCountry}
            onCountryChange={(code) => {
              setBusinessSecondaryPhoneCountry(code);
              setBusiness({ ...business, secondaryPhone: "" });
            }}
          />
        </Field>
      </div>
      {/* Ghana until they type or choose another country. */}
      <Field label="Country" htmlFor="businessCountry">
        <CountryCombobox
          id="businessCountry"
          value={business.country}
          // The region depends on the country, so a new country clears it.
          onChange={(code) =>
            setBusiness({
              ...business,
              country: code,
              region: code === business.country ? business.region : "",
            })
          }
          options={COMPANY_COUNTRIES}
        />
      </Field>
      <div className={pairRow}>
        <Field label="City/Town" htmlFor="businessCity">
          <Input
            id="businessCity"
            autoComplete="address-level2"
            placeholder="For example, Accra"
            value={business.town}
            onChange={(e) => setBusiness({ ...business, town: e.target.value })}
          />
        </Field>
        <Field label="Nearest Landmark" htmlFor="businessLandmark">
          <Input
            id="businessLandmark"
            placeholder="For example, Kaneshie Market"
            value={business.landmark}
            onChange={(e) => setBusiness({ ...business, landmark: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Postal Address" htmlFor="businessPostalAddress" optional>
        <Input
          id="businessPostalAddress"
          autoComplete="street-address"
          placeholder="For example, P. O. Box KN 1520, Kaneshie, Accra"
          value={business.postalAddress}
          onChange={(e) => setBusiness({ ...business, postalAddress: e.target.value })}
        />
      </Field>
    </form>
  );

  /* 3. The registered address: the parts the bank's form requires (designer, 2026-12-07), nothing already asked on
     the step before (the country stays with the business's details). */
  const addressField = (
    key: "buildingNumber" | "street" | "postBox" | "postalCode" | "region",
    label: string,
    placeholder: string,
    autoComplete?: string,
  ) => (
    <Field label={label} htmlFor={`business-${key}`}>
      <Input
        id={`business-${key}`}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={business[key]}
        onChange={(e) => setBusiness({ ...business, [key]: e.target.value })}
        autoFocus={key === "buildingNumber"}
      />
    </Field>
  );
  /* 3. Services the business needs. Trade Transactions & Payments unlocks the billing address step. */
  const servicesContent = (
    <form
      id="enrol-step"
      onSubmit={(e) => {
        e.preventDefault();
        goToStep(3);
      }}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        {CORPORATE_SERVICES.map((s) => {
          // Paying from an account means seeing it, so Account Viewing comes on with the first payment service and
          // stays on, fixed, while any is ticked (designer, 2026-12-13). On its own it can be ticked or not.
          const locked = s.id === "viewing" && services.some(isPaymentService);
          // Trade and Term Deposits are listed but can't be chosen yet (bank call, 2026-12-18).
          const soon = Boolean(s.soon);
          const checked = !soon && (locked || services.includes(s.id));
          return (
            <label
              key={s.id}
              className={cn(
                "-mx-2 flex items-start gap-3 rounded-xl px-2 py-3",
                !locked && !soon && "cursor-pointer transition-colors duration-hover hover:bg-muted/50",
                soon && "cursor-not-allowed opacity-60",
              )}
            >
              <Checkbox
                className={cn(
                  "mt-0.5",
                  locked &&
                    "cursor-not-allowed data-checked:border-muted-foreground/40 data-checked:bg-muted-foreground/40 data-checked:text-background dark:data-checked:bg-muted-foreground/40",
                )}
                checked={checked}
                disabled={locked || soon}
                onCheckedChange={(on) => {
                  if (soon) return;
                  const ticked = on ? [...services, s.id] : services.filter((id) => id !== s.id);
                  const next: CorporateService[] = ticked.some(isPaymentService)
                    ? ["viewing", ...ticked.filter((id) => id !== "viewing")]
                    : ticked;
                  setServices(next);
                  // Each user keeps only what the business still has, and Account Viewing follows the business: on
                  // for everyone when ticked, off for everyone when not. If the business no longer pays with anything,
                  // nobody can prepare or approve, so everyone becomes a viewer.
                  const pays = next.some(isPaymentService);
                  setUsers((prev) =>
                    prev.map((u) => {
                      const acting = pays && roleActs(u.roles);
                      return {
                        ...u,
                        roles: acting ? u.roles : ["Viewer"],
                        limit: acting ? u.limit : 0,
                        services: withViewing(acting ? u.services.filter((id) => next.includes(id)) : [], next),
                      };
                    }),
                  );
                }}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-body text-foreground">{s.label}</span>
                {s.id === "viewing" && (
                  <span className="block text-caption text-muted-foreground">
                    {locked ? "Included with every payment service" : "Balances, statements and transaction history"}
                  </span>
                )}
                {/* A control disabled because of state says why, right under it (CONSTITUTION §9). */}
                {soon && <span className="block text-caption text-muted-foreground">Coming soon</span>}
              </span>
            </label>
          );
        })}
      </div>
    </form>
  );

  const addressContent = (
    <form
      id="enrol-step"
      onSubmit={(e) => {
        e.preventDefault();
        goToStep(activeSteps.indexOf("address") + 1);
      }}
      className="flex flex-col gap-4"
    >
      <div className={pairRow}>
        {business.country === "GH"
          ? addressField("buildingNumber", "Building Number / Digital Address", "For example, 14 or GA-245-8187")
          : addressField("buildingNumber", "Building Number", "For example, 14")}
        {addressField("street", "Street Name", "For example, Liberation Road", "address-line1")}
      </div>
      {addressField("postBox", "Post Box", "For example, KN 1520")}
      {business.country === "GH" ? (
        <Field label="Postal Code" htmlFor="business-postalCode" error={postalError}>
          <Input
            id="business-postalCode"
            autoComplete="postal-code"
            autoCapitalize="characters"
            className="tabular"
            placeholder="For example, GA245"
            value={business.postalCode}
            aria-invalid={Boolean(postalError)}
            onChange={(e) =>
              setBusiness({
                ...business,
                postalCode: ghanaPostalCode(e.target.value),
              })
            }
            onBlur={() => setPostalTouched(true)}
          />
        </Field>
      ) : (
        addressField("postalCode", "Postal Code", "For example, 75008", "postal-code")
      )}
      {/* The town is the City already given on the business details. In Ghana the region is one of sixteen, so it is picked; elsewhere it is typed. */}
      {business.country === "GH" ? (
        <Field label="Region" htmlFor="business-region">
          <Select value={business.region || null} onValueChange={(v) => setBusiness({ ...business, region: v ?? "" })}>
            <SelectTrigger id="business-region">
              <SelectValue placeholder="Choose a region" />
            </SelectTrigger>
            <SelectContent>
              {GHANA_REGIONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : (
        addressField("region", "Region", "For example, Île-de-France", "address-level1")
      )}
    </form>
  );

  /* 4. Account numbers only: nothing is looked up, so typing one reveals nothing. The form's codes A to H are gone;
     each user's accounts are ticked on the next step. */
  const accountsContent = (
    <form
      id="enrol-step"
      onSubmit={(e) => {
        e.preventDefault();
        // Step numbers shift when the billing address step is skipped, so look up the next step by name.
        goToStep(activeSteps.indexOf("accounts") + 1);
      }}
      className="flex flex-col gap-4"
    >
      {/* In the card only this list scrolls, never the page (designer, 2026-11-26). It is at most four accounts tall
          (336px: each field is its 18px label, 8px gap and 44px input, plus the gaps and inset), shrinks with the
          screen so everything else on the page (520px) always fits, and never drops below two accounts (156px). The
          520px is AuthLayout measured: header offset and page padding 104, card padding 98, Back 44, step bar 30,
          title block 101, Add and Continue 112, plus 31 for a wrapped description. It fades at the bottom while more
          waits below (`scroll-fade`); the inset keeps focus rings clear of the edge. On a wide screen the form's own
          pane scrolls, so the list simply grows. */}
      <div
        className={
          desktop
            ? "flex flex-col gap-4"
            : "custom-scrollbar scroll-fade -mx-1 flex max-h-[clamp(156px,calc(100dvh-520px),336px)] flex-col gap-4 overflow-y-auto px-1 py-1"
        }
      >
        {accountInputs.map((value, i) => {
          // One shared error slot beneath the row so the pair never shows two error lines at once.
          const rowError = accountErrors[i] || nameErrors[i];
          return (
            // Number and name side by side from `sm`, stacked on a phone; the remove control ends the row.
            <div key={i} className="flex animate-in flex-col gap-2 fade-in-0 slide-in-from-top-1 duration-reveal ease-settle">
              <div className="flex items-end gap-2">
                <div className="grid min-w-0 flex-1 grid-cols-1 items-start gap-3 sm:grid-cols-2">
                  <Field
                    label={accountInputs.length > 1 ? `Account ${i + 1} Number` : "Account Number"}
                    htmlFor={`account-${i}`}
                  >
                    <Input
                      id={`account-${i}`}
                      inputMode="numeric"
                      autoComplete="off"
                      className="tabular"
                      maxLength={GCB_ACCOUNT_DIGITS}
                      placeholder="Enter a GCB account number"
                      value={value}
                      aria-invalid={Boolean(accountErrors[i])}
                      autoFocus={i === accountInputs.length - 1}
                      // Digits only, up to 13: spaces and hyphens in a pasted number are dropped (designer, 2026-11-27).
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").slice(0, GCB_ACCOUNT_DIGITS);
                        setAccountInputs(accountInputs.map((a, j) => (j === i ? digits : a)));
                      }}
                      onBlur={() => setTouched((t) => (t.includes(i) ? t : [...t, i]))}
                    />
                  </Field>
                  <Field
                    label={accountInputs.length > 1 ? `Account ${i + 1} Name` : "Account Name"}
                    htmlFor={`account-name-${i}`}
                  >
                    <Input
                      id={`account-name-${i}`}
                      autoComplete="off"
                      placeholder="Enter the name shown on the account"
                      className="uppercase placeholder:normal-case"
                      value={accountNames[i] ?? ""}
                      aria-invalid={Boolean(nameErrors[i])}
                      aria-required="true"
                      onChange={(e) => setAccountNames(accountNames.map((name, j) => (j === i ? e.target.value.toUpperCase() : name)))}
                      onBlur={() => setNamesTouched((t) => (t.includes(i) ? t : [...t, i]))}
                    />
                  </Field>
                </div>
                {accountInputs.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-lg"
                    className="relative after:absolute after:-inset-0.5"
                    aria-label={`Remove account ${i + 1}`}
                    onClick={() => {
                      setAccountInputs(accountInputs.filter((_, j) => j !== i));
                      setAccountNames(accountNames.filter((_, j) => j !== i));
                      setTouched([]);
                      setNamesTouched([]);
                    }}
                  >
                    <X size={16} aria-hidden="true" />
                  </Button>
                )}
              </div>
              {rowError ? (
                <p role="alert" className="text-caption text-destructive">
                  {rowError}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      {/* Add Another Account types one more field; Upload a List reads many from the CSV template, and shows
          them before they're added (same as the people step). */}
      <div className="flex flex-wrap items-center gap-2 pt-4">
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => {
            setAccountInputs([...accountInputs, ""]);
            setAccountNames([...accountNames, ""]);
          }}
        >
          <Plus size={15} aria-hidden="true" />
          Add Another Account
        </Button>
        <Button type="button" variant="outline" size="md" onClick={() => setUploadingAccounts(true)}>
          <Upload size={15} aria-hidden="true" />
          Upload a List
        </Button>
      </div>
      {uploadingAccounts && <UploadAccountsDialog onClose={() => setUploadingAccounts(false)} onAdd={addAccounts} />}
    </form>
  );

  /* 5. One list, one role per user. */
  const peopleContent = <RequestPeople users={users} onUsersChange={setUsers} accounts={accounts} kind={kind} allowedServices={services} />;

  /* 6. The two documents the bank needs (bank call, 2026-12-18): the application form, generated from the answers to
        download and sign, and the customer's own formal letter of request, attached directly. Only uploads and terms
        belong in the required progress path. */
  const downloadForm = () => {
    if (!letterData) return;
    void downloadRequestForm(letterData);
    setDownloadedAs(letterKey);
  };
  const openFormPreview = async () => {
    if (!letterData) return;
    try {
      const blob = await requestFormBlob(letterData);
      setPreviewForm((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return {
          url: URL.createObjectURL(blob),
          name: `GCB-internet-banking-form-${reference}.pdf`,
        };
      });
    } catch {
      toast.error("The application form could not be opened. Please try again.");
    }
  };
  // The submit button names what is still outstanding, as the other steps do.
  const uploadLack = !letterRequired
    ? !form
      ? "Upload the Signed Form"
      : !agreed
        ? "Agree to the Terms"
        : ""
    : !form && !letter
      ? "Upload the Signed Documents"
      : !form
        ? "Upload the Signed Form"
        : !letter
          ? "Upload the Signed Letter"
          : !agreed
            ? "Agree to the Terms"
            : "";

  /**
   * One row per required document: the Application Form offers preview, download and attach; the Formal Letter of
   * Request is attached directly (no sample letter download). The signed copy replaces those actions once added.
   */
  const docRow = (kind: "form" | "letter") => {
    const label = kind === "form" ? "Application Form" : "Formal Letter of Request";
    const optional = kind === "letter" && !letterRequired;
    const file = kind === "form" ? form : letter;
    const preview = () => (kind === "form" ? setFormOpen(true) : setUploadedOpen(true));
    const idleHint =
      kind === "form" ? "Download and sign this form" : optional ? "Optional" : "Attach official request for service";
    return (
      <div key={kind} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 [&+div]:border-t [&+div]:border-border">
        <DocIcon tint={DOC_TINT[kind]} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate text-body font-medium text-foreground">{label}</span>
            {optional && <span className="shrink-0 text-caption italic text-muted-foreground">(optional)</span>}
          </span>
          <span className="tabular truncate text-caption text-muted-foreground">
            {file ? `${file.name} · ${file.size}` : idleHint}
          </span>
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {file ? (
            <>
              {file.url && isPdfName(file.name) && (
                <SimpleTooltip content="Preview">
                  <Button variant="ghost" size="icon-lg" aria-label={`Preview ${file.name}`} onClick={preview}>
                    <Eye size={16} aria-hidden="true" />
                  </Button>
                </SimpleTooltip>
              )}
              <SimpleTooltip content="Remove">
                <Button variant="ghost" size="icon-lg" aria-label={`Remove ${file.name}`} onClick={() => removeUpload(kind)}>
                  <X size={16} aria-hidden="true" />
                </Button>
              </SimpleTooltip>
            </>
          ) : (
            <>
              {kind === "form" && (
                <>
                  <SimpleTooltip content="Preview">
                    <Button variant="ghost" size="icon-lg" aria-label={`Preview the ${label}`} onClick={() => void openFormPreview()}>
                      <Eye size={16} aria-hidden="true" />
                    </Button>
                  </SimpleTooltip>
                  <Button variant="ghost" size="md" onClick={downloadForm}>
                    <Download size={16} aria-hidden="true" />
                    Download
                  </Button>
                </>
              )}
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  pickKind.current = kind;
                  uploadInput.current?.click();
                }}
              >
                <Paperclip size={16} aria-hidden="true" />
                Attach
              </Button>
            </>
          )}
        </span>
      </div>
    );
  };

  const letterContent = letterData && (
    <div className="flex flex-col gap-10">
      {/* The whole section takes dropped files, and lights up while one is over it. */}
      <div
        className={`-m-3 flex flex-col gap-10 rounded-2xl p-3 transition-colors duration-reveal ease-settle ${
          dragging === "uploads" ? "bg-primary/10 outline outline-1 outline-dashed outline-primary" : ""
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging("uploads");
        }}
        onDragLeave={(e) => {
          // Moving onto a child also fires this, which made the highlight flicker.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(null);
          takeFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <section className="flex animate-in flex-col gap-10 fade-in-0 slide-in-from-bottom-1 duration-reveal ease-settle">
          <div className="flex flex-col gap-3">
            <h2 className="text-h4 font-medium text-foreground">Upload Signed Documents</h2>
            <div className="rounded-xl border border-field-border bg-field px-3">
              {docRow("form")}
              {letterRequired && docRow("letter")}
            </div>
            {outOfDate && !form && (
              <p className="text-caption text-muted-foreground">
                Request details changed. Download the application form again, so it matches what you are asking for.
              </p>
            )}
          </div>
          <Field label="Additional Documents" optional>
            <div className="flex flex-col gap-2">
              <div className="overflow-hidden rounded-xl border border-field-border bg-field">
                {others.length > 0 && (
                  <ul className="flex flex-col px-3">
                    {others.map((f, i) => (
                      <li
                        key={f.url ?? `${f.name}-${i}`}
                        className="flex animate-in items-center gap-3 py-2 fade-in-0 duration-reveal ease-settle [&+li]:border-t [&+li]:border-border"
                      >
                        <FileText size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <MiddleTruncate text={f.name} />
                        </span>
                        <span className="tabular shrink-0 text-caption text-muted-foreground">{f.size}</span>
                        {f.url && isPdfName(f.name) && (
                          <SimpleTooltip content="Preview">
                            <Button variant="ghost" size="icon-lg" aria-label={`Preview ${f.name}`} onClick={() => setOtherPreview(f)}>
                              <Eye size={16} aria-hidden="true" />
                            </Button>
                          </SimpleTooltip>
                        )}
                        <SimpleTooltip content="Remove">
                          <Button variant="ghost" size="icon-lg" aria-label={`Remove ${f.name}`} onClick={() => removeUpload(i)}>
                            <X size={16} aria-hidden="true" />
                          </Button>
                        </SimpleTooltip>
                      </li>
                    ))}
                  </ul>
                )}
                {others.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => othersInput.current?.click()}
                    className="flex h-10 w-full cursor-pointer items-center gap-2 border-t border-field-border px-3 text-body text-muted-foreground outline-none transition-colors duration-hover hover:bg-muted/50 focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <Plus size={16} aria-hidden="true" />
                    Add Another
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 px-3 py-3">
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-dashed border-control-border bg-background text-muted-foreground"
                    >
                      <FileText size={18} />
                    </span>
                    <span className="min-w-0 flex-1 text-body text-muted-foreground">
                      {letterRequired ? "Board Resolution, Authority Notice etc" : "Letter of Request, Board Resolution etc"}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      className="ml-auto shrink-0"
                      onClick={() => othersInput.current?.click()}
                    >
                      <Paperclip size={16} aria-hidden="true" />
                      Attach
                    </Button>
                  </div>
                )}
                <input
                  ref={othersInput}
                  type="file"
                  multiple
                  accept={SUPPORT_TYPES}
                  aria-label="Choose additional documents"
                  className="sr-only"
                  onChange={(e) => {
                    const chosen = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    if (chosen.length > 0) addOthers(chosen);
                  }}
                />
              </div>
              <p className="text-caption text-muted-foreground">{`PDF, Word or image, ${MAX_FILE_MB} MB max`}</p>
            </div>
          </Field>
        </section>
      </div>

      {/* The same tick as sign-up (`TermsAgreement`): the box ticks directly, and the link opens the terms. */}
      <label className="-mx-1 flex cursor-pointer items-start gap-2 px-1 py-2 text-body leading-relaxed text-foreground">
        <Checkbox
          checked={agreed}
          onCheckedChange={(v) => setAgreed(Boolean(v))}
          aria-label="Agree to the Terms and Conditions"
          className="mt-0.5"
        />
        <span>
          {"I have read and agree to the "}
          <button
            type="button"
            className="cursor-pointer text-foreground underline underline-offset-4"
            onClick={(e) => {
              // Inside a label, a click would also toggle the tick; opening the terms must not.
              e.preventDefault();
              e.stopPropagation();
              setTermsOpen(true);
            }}
          >
            Terms &amp; Conditions
          </button>
          .
        </span>
      </label>

      <input
        ref={uploadInput}
        type="file"
        multiple
        accept={SUPPORT_TYPES}
        aria-label="Choose the signed documents"
        className="sr-only"
        onChange={(e) => {
          const chosen = withinSizeLimit(Array.from(e.target.files ?? []));
          e.target.value = "";
          if (chosen.length === 0) return;
          // Chosen from a document's own row, the file goes to that document.
          const kind = pickKind.current;
          if (kind && chosen.length === 1 && isLetterFile(chosen[0])) {
            if (kind === "form") {
              if (form?.url) URL.revokeObjectURL(form.url);
              setForm(toAttachedFile(chosen[0]));
            } else {
              if (letter?.url) URL.revokeObjectURL(letter.url);
              setLetter(toAttachedFile(chosen[0]));
            }
          } else takeFiles(chosen);
        }}
      />

      {letter?.url && (
        <FilePreviewDialog open={uploadedOpen} onOpenChange={setUploadedOpen} name={letter.name} url={letter.url} fullScreen />
      )}
      {previewForm && (
        <FilePreviewDialog
          open
          onOpenChange={(o) => {
            if (!o) {
              URL.revokeObjectURL(previewForm.url);
              setPreviewForm(null);
            }
          }}
          name={previewForm.name}
          url={previewForm.url}
          fullScreen
        />
      )}
      {otherPreview?.url && (
        <FilePreviewDialog
          open
          onOpenChange={(o) => !o && setOtherPreview(null)}
          name={otherPreview.name}
          url={otherPreview.url}
          fullScreen
        />
      )}
      {form?.url && <FilePreviewDialog open={formOpen} onOpenChange={setFormOpen} name={form.name} url={form.url} fullScreen />}
      <TermsDialog open={termsOpen} onOpenChange={setTermsOpen} onAgree={() => setAgreed(true)} />
    </div>
  );

  const content =
    step === "details"
      ? detailsContent
      : step === "business"
        ? businessContent
        : step === "services"
          ? servicesContent
          : step === "address"
            ? addressContent
            : step === "accounts"
              ? accountsContent
              : step === "people"
                ? peopleContent
                : letterContent;

  // Until everything is done, the button says what is outstanding.
  const action =
    step === "details" || step === "business" || step === "services" || step === "address" ? (
      <Button
        type="submit"
        form="enrol-step"
        size="xl"
        disabled={
          step === "details" ? !detailsReady : step === "business" ? !businessReady : step === "services" ? !servicesReady : !addressReady
        }
        className={actionWidth}
      >
        Save &amp; Continue
      </Button>
    ) : step === "accounts" ? (
      <Button type="submit" form="enrol-step" size="xl" disabled={Boolean(accountsLack)} className={actionWidth}>
        {accountsLack || "Save & Continue"}
      </Button>
    ) : step === "people" ? (
      <Button size="xl" disabled={Boolean(peopleLack)} onClick={() => goToStep(activeSteps.indexOf("people") + 1)} className={actionWidth}>
        {peopleLack || "Save & Continue"}
      </Button>
    ) : (
      <Button size="xl" loading={busy} disabled={!form || (letterRequired && !letter) || !agreed} onClick={handleSubmit} className={actionWidth}>
        {uploadLack || "Submit Request"}
      </Button>
    );

  /* ── Wide screen: the steps down the left ────────────────────────────────── */

  if (desktop) {
    const shellSteps: ShellStep[] = activeSteps.map((s) => {
      const head = HEAD[s as Exclude<Step, "submitted">];
      return { nav: head.nav, title: head.title };
    });
    return (
      <EnrolmentDesktopShell
        steps={shellSteps}
        current={progress}
        reached={reached}
        onGoTo={goToStep}
        description={HEAD[step as Exclude<Step, "submitted">].description}
        onBack={BACK[step] ?? (() => setLeaveOpen(true))}
        onPrevious={progress > 0 ? BACK[step] : undefined}
        onFinishLater={finishLater}
        action={action}
      >
        {content}
        {leaveDialog}
      </EnrolmentDesktopShell>
    );
  }

  /* ── The card ────────────────────────────────────────────────────────────── */

  return (
    <AuthLayout
      title={HEAD[step].title}
      description={HEAD[step].description}
      onBack={BACK[step]}
      backHref={step === "upload" ? "/login?type=business" : undefined}
      backLabel="Back to previous step"
      stepProgress={progress >= 0 ? { current: progress + 1, total: activeSteps.length } : undefined}
      width="compact"
      vAlign="top"
      animateHeight
    >
      {content && (
        <div className="flex flex-col gap-6 pb-28">
          {content}
          <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-3 border-t border-border/80 bg-background/95 px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-md">
            {action}
            {finishLater && (
              <button
                type="button"
                onClick={finishLater}
                className="cursor-pointer self-center text-body text-muted-foreground underline underline-offset-4 transition-colors duration-hover hover:text-foreground"
              >
                Finish Later
              </button>
            )}
          </div>
        </div>
      )}
      {leaveDialog}
    </AuthLayout>
  );
}

export default function EnrolmentPage({ kind }: { kind: BusinessKind }) {
  return (
    <Suspense fallback={<EnrolmentLoader />}>
      <CorporateEnrolmentFlow routeKind={kind} />
    </Suspense>
  );
}

/** The tint each kind of document takes (smoke and amber, designer 2026-12-18), so the form and the letter are the same colour wherever
 *  they appear (prepared, then uploaded). */
export const DOC_TINT = {
  form: "var(--smoke-200)",
  letter: "var(--amber-300)",
} as const;

/** A document's icon on its tint: the small colour that tells one document from the next. */
export function DocIcon({ tint, className = "" }: { tint: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-black/5 bg-[var(--tint)] on-tint transition-[filter] duration-hover dark:border-white/10 ${className}`}
      style={{ "--tint": tint } as React.CSSProperties}
    >
      <FileText size={18} />
    </span>
  );
}

/** A file name over 24 characters is cut in the middle, so its ending and file type stay readable. */
export function MiddleTruncate({ text }: { text: string }) {
  const shown = text.length > 24 ? `${text.slice(0, 12)}…${text.slice(-11)}` : text;
  return (
    <span className="block truncate text-body text-foreground" title={text}>
      {shown}
    </span>
  );
}
