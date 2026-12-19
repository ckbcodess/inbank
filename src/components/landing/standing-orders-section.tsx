import { FoldPhone } from "./fold-phone";
import { FoldPhoneTuner } from "./fold-phone-tuner";
import { sectionIntro, sectionTitle } from "@/components/ui/layout";

/**
 * "Your bank goes where you go." The outer track is one screen plus
 * --fold-pin tall; the section inside sticks to the top of the screen for that
 * extra distance. The copy sits at the centre of the screen with the folded
 * phone below it; as the phone opens, its top half rises over the copy.
 * Reduced motion: no extra length, the phone is shown open.
 */
// The copy drifts up by --fold-parallax as the phone opens (--fold-p goes 0 → 1),
// moving slower than the phone's rising top half, so it reads as further back.
const copyLayout =
  "absolute inset-0 flex flex-col items-center justify-center px-5 text-center sm:px-6 [translate:0_calc(var(--fold-p,0)*var(--fold-parallax,0vh)*-1)] motion-reduce:[translate:none]";

export function StandingOrdersSection() {
  return (
    <div data-fold-track className="relative h-[calc(100svh+var(--fold-pin))] motion-reduce:h-auto">
      <section
        aria-labelledby="standing-title"
        className="sticky top-0 h-svh w-full overflow-hidden bg-standing motion-reduce:static"
      >
        <div className={`${copyLayout} z-10`}>
          <div className="flex max-w-[40rem] flex-col items-center">
            <h2 id="standing-title" className={sectionTitle}>
              Your bank goes where you go.
            </h2>
            <p className={`${sectionIntro} max-w-[32rem]`}>
              Check balances, pay bills and send money from your phone, any time of day, wherever you are.
            </p>
          </div>
        </div>

        {/* Phone above the copy: its top half covers the text once open. */}
        <div className="absolute inset-0 z-40">
          <FoldPhone
            screen="/images/fold-screen.webp"
            alt="A flip phone opening to the Internet Banking dashboard, greeting the customer by name"
          />
        </div>
      </section>
      {process.env.NODE_ENV === "development" ? <FoldPhoneTuner /> : null}
    </div>
  );
}
