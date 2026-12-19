/**
 * Copy and asset references for the two audiences. Everything a section says
 * lives here, so Personal and Business render through the same components.
 *
 * Copy is taken from the Figma frames. The FAQ answers are not in the frames:
 * they are drafted from facts already stated on the page and need the bank's
 * sign-off before launch.
 */

export type Audience = "personal" | "business";

/** An icon that ships a light-theme and a dark-theme file. */
export type ThemedIcon = { light: string; dark: string };

export const SUPPORT_PHONE = "0800 422 422";
export const SUPPORT_TEL = "tel:0800422422";

/**
 * Destinations the frames point at but do not define. Replace "#" with the
 * live Internet Banking URLs when they exist.
 */
export const links = {
  // Personal goes to the business side until personal banking is ready (designer, 2026-12-15).
  // Then: "/login?type=personal", "/register" and "/login/forgot-password".
  personalLogin: "/login?type=business",
  businessLogin: "/login?type=business",
  personalRegister: "/business/register",
  businessRegister: "/business/register",
  forgotPassword: "/login/forgot-password?type=business",
  findBranch: "/branches",
  contact: SUPPORT_TEL,
  about: "#",
  privacy: "#",
  terms: "#",
} as const;

/** `iconSize` is the SVG's native size: the personal set is 16px, the business set 18px. */
type Step = { icon: ThemedIcon; iconSize: number; text: string };

type PersonalFeature = {
  id: "accounts" | "transfer" | "bills" | "cards" | "statements" | "notifications";
  title: string;
  body: string;
};

type BusinessFeature = { icon: ThemedIcon; title: string; body: string };

type Faq = { question: string; answer: string };

export type LandingContent = {
  /** A line across the very top of the page (site-banner.tsx). */
  notice?: string;
  /** Each entry in `title` is one line of the headline; lines enter one after another. */
  hero: { title: string[]; body: string; loginHref: string; registerHref: string };
  register: {
    title: string;
    lead: string;
    steps: Step[];
    note?: string;
    image: string;
    imageAlt: string;
    /** Where the photo sits inside its panel, as fractions of the panel (from the frame). */
    imageBox: { left: string; top: string; width: string; height: string };
    badge: { icon: string; label: string };
    getStartedHref: string;
    loginHref: string;
  };
  security: { body: string };
  faq: { lead: string; items: Faq[]; help?: string };
  ctaPattern: string;
};

export const personalFeatures: PersonalFeature[] = [
  { id: "accounts", title: "View your accounts", body: "Check account balances and transaction history." },
  { id: "transfer", title: "Transfer funds", body: "Send money to GCB accounts and other banks." },
  { id: "bills", title: "Pay bills", body: "Make payments conveniently from your account." },
  { id: "cards", title: "Manage your cards", body: "Access available card management services." },
  { id: "statements", title: "View statements", body: "Generate account statements for your preferred period." },
  { id: "notifications", title: "Stay informed", body: "Receive notifications and updates on your banking activities." },
];

const bizIcon = (name: string): ThemedIcon => ({
  light: `/icons/biz-${name}-light.svg`,
  dark: `/icons/biz-${name}-dark.svg`,
});

/** First four sit in the top row, the last three in the bottom row (as in the frame). */
export const businessFeatures: BusinessFeature[] = [
  { icon: bizIcon("accounts"), title: "Manage multiple accounts", body: "View and manage your organisation's accounts from one convenient platform." },
  { icon: bizIcon("payments"), title: "Make payments", body: "Initiate payments to GCB accounts and other banks." },
  { icon: bizIcon("bulk"), title: "Process bulk payments", body: "Upload payment files to process multiple transactions efficiently." },
  { icon: bizIcon("approve"), title: "Approve transactions", body: "Review and approve transactions in line with your organisation's approval structure." },
  { icon: bizIcon("users"), title: "Give your team access", body: "Name the people who need access and the role each one needs. GCB sets up and updates their access." },
  { icon: bizIcon("limits"), title: "Limits for each user", body: "GCB sets each user's transaction and authorisation limits in line with your organisation's approved mandate." },
  // The frame reuses the users icon here.
  { icon: bizIcon("users"), title: "Monitor activities", body: "Track transactions and view relevant account and payment information." },
];

const step = (name: string, iconSize: number, text: string): Step => ({
  icon: { light: `/icons/step-${name}-light.svg`, dark: `/icons/step-${name}-dark.svg` },
  iconSize,
  text,
});

export const content: Record<Audience, LandingContent> = {
  personal: {
    // Delete when personal banking opens, along with the business addresses in `links`.
    notice: "Personal Internet Banking is coming soon. For now, you can log in or register for Business Internet Banking.",
    hero: {
      title: ["Banking made simple.", "Anytime, anywhere."],
      body: "Enjoy secure, convenient banking wherever you are with GCB Personal Internet Banking.",
      loginHref: links.personalLogin,
      registerHref: links.personalRegister,
    },
    register: {
      title: "How to register with ease",
      lead: "Register for GCB Personal Internet Banking in simple steps:",
      steps: [
        step("category", 16, "Select your user category to get started."),
        step("identity", 16, "Enter your Ghana Card or passport details to verify your identity."),
        step("setup", 16, "Follow the on-screen instructions to finish setting up your account."),
      ],
      image: "/images/register-personal.webp",
      imageAlt: "A woman paying bills on her laptop at home",
      imageBox: { left: "-28.5%", top: "-6.63%", width: "174.8%", height: "124.85%" },
      badge: { icon: "/icons/badge-individuals.svg", label: "For individuals" },
      getStartedHref: links.personalRegister,
      loginHref: links.personalLogin,
    },
    security: {
      body: `Keep your banking details safe by never sharing your PIN, password or OTP with anyone, not even GCB staff. If you notice any suspicious activity or need assistance, contact us on our toll-free number.`,
    },
    faq: {
      lead: "Quick answers for Personal Internet Banking customers.",
      help: `For further assistance with GCB Personal Internet Banking, contact us on ${SUPPORT_PHONE}.`,
      items: [
        {
          question: "How do I register for Personal Internet Banking?",
          answer:
            "Register online in a few simple steps using your Ghana Card number, registered mobile number and a selfie to verify your identity.",
        },
        {
          question: "What do I need to access Personal Internet Banking?",
          answer:
            "You need to complete your registration and have your login credentials to access the platform.",
        },
        {
          question: "What should I do if I forget my password?",
          answer:
            "Select Forgot Password on the login page and follow the instructions to reset your password.",
        },
        {
          question: "How do I unlock my Internet Banking account?",
          answer:
            "Your account will be unlocked automatically after 24 hours. Alternatively, select Forgot Password to reset your password and regain access.",
        },
        {
          question: "Can I access Internet Banking on my mobile phone?",
          answer:
            "Yes. GCB Personal Internet Banking works on desktops, tablets and mobile phones, allowing you to bank conveniently across devices.",
        },
        {
          question: "Can I transfer money to other banks using Internet Banking?",
          answer:
            "Yes. You can initiate transfers to other banks, subject to available services, transaction limits and applicable charges.",
        },
        {
          question: "What should I do if a transaction fails?",
          answer:
            "Check the transaction status before trying again to avoid duplicate payments. If the issue persists, contact our support team for assistance.",
        },
        {
          question: "How can I report a suspicious transaction?",
          answer:
            `Contact GCB immediately on ${SUPPORT_PHONE} to report the incident and seek assistance in securing your account.`,
        },
      ],
    },
    ctaPattern: "/icons/cta-pattern-personal.svg",
  },
  business: {
    hero: {
      title: ["Simpler banking to keep", "your business moving."],
      body: "Manage your business banking securely from wherever you are with GCB Business Internet Banking.",
      loginHref: links.businessLogin,
      registerHref: links.businessRegister,
    },
    register: {
      title: "Getting started is easy",
      lead: "Register for GCB Business Internet Banking in simple steps:",
      steps: [
        step("organisation", 18, "Enter your organisation's details."),
        step("form", 18, "Complete the registration form and upload your official request letter."),
        step("submit", 18, "Submit your application for GCB's review."),
      ],
      note: "Our team will contact you within 48 hours of submission.",
      image: "/images/register-business.webp",
      imageAlt: "Two business owners meeting a bank manager",
      imageBox: { left: "-82.03%", top: "0%", width: "202.8%", height: "100%" },
      badge: { icon: "/icons/badge-organisations.svg", label: "For organisations" },
      getStartedHref: links.businessRegister,
      loginHref: links.businessLogin,
    },
    security: {
      body: "Your organisation's security is important to us. GCB Business Internet Banking provides controlled access to banking services through user permissions and transaction approval arrangements.",
    },
    faq: {
      lead: "Quick answers for organisations using Business Internet Banking.",
      items: [
        {
          question: "How do I register my organisation for Business Internet Banking?",
          answer:
            "Complete the online registration form and upload your organisation's official request letter. Our team will contact you within 48 hours of submission.",
        },
        {
          question: "What information do I need to register my organisation?",
          answer:
            "You will need to provide your organisation's details and submit an official request letter as part of the online registration process.",
        },
        {
          question: "Can multiple employees access our Business Internet Banking account?",
          answer:
            "Yes. Name each user and the access they need when you register. GCB sets up their access and makes any later changes at your organisation's request.",
        },
        {
          question: "Can different users have different transaction limits?",
          answer:
            "Yes. Each user can have different transaction and authorisation limits. GCB sets them in line with your organisation's approved mandate.",
        },
        {
          question: "How are transactions approved?",
          answer:
            "Transactions can be routed through designated users for review and approval based on your organisation's configured approval structure and transaction limits.",
        },
        {
          question: "Can I make bulk payments using Business Internet Banking?",
          answer:
            "Yes. The platform supports bulk payment processing through file uploads, subject to the available payment services and applicable requirements.",
        },
        {
          question: "What should I do if I forget my password?",
          answer:
            "Select Forgot Password on the login page and follow the instructions to reset your password.",
        },
        {
          question: "How do I unlock my Business Internet Banking account?",
          answer:
            "Your account will be unlocked automatically after 24 hours. Alternatively, follow the password reset process or contact our support team for assistance.",
        },
        {
          question: "Can I access Business Internet Banking on my mobile phone?",
          answer:
            "Yes. GCB Business Internet Banking works on desktops, tablets and mobile phones, allowing you to access your organisation's banking services across devices.",
        },
        {
          question: "What should I do if a transaction fails?",
          answer:
            "Check the transaction status before attempting it again to avoid duplicate payments. If the issue persists, contact our support team for assistance.",
        },
        {
          question: "How can I report a suspicious transaction?",
          answer:
            `Contact GCB immediately on ${SUPPORT_PHONE} to report the incident and seek assistance.`,
        },
      ],
    },
    ctaPattern: "/icons/cta-pattern-business.svg",
  },
};

export const securityTips = [
  { icon: "/icons/security-pin.svg", title: "Never share your PIN", body: "Not with anyone, not even GCB staff." },
  { icon: "/icons/security-password.svg", title: "Never share your password", body: "Reset it with 'Forgot Password' if needed." },
  { icon: "/icons/security-otp.svg", title: "Never share your OTP", body: "One-time codes are for you alone." },
  { icon: "/icons/security-report.svg", title: "Report suspicious activity", body: `Call ${SUPPORT_PHONE} immediately.` },
];
