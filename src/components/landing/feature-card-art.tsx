import Image from "next/image";
import type { personalFeatures } from "@/content/landing";

type FeatureId = (typeof personalFeatures)[number]["id"];

const GLASS_CONTROL_BG =
  "linear-gradient(180deg, rgba(26, 32, 37, 0.161) 0%, rgba(71, 80, 89, 0.216) 25%, rgba(98, 109, 119, 0.271) 50%, rgba(129, 141, 154, 0.38) 100%)";

/** Crisp vector rendition of the dark dashboard balance card (Figma node 3463:24945). */
function AccountsCardArt() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-[40px] top-[227.5px] h-[240px] w-[364px] overflow-hidden rounded-[25px] border border-[#8b8b8b] bg-[#0a0a0a]"
    >
      <div className="absolute left-[11px] top-[12px] h-[251.13px] w-[539.4px] overflow-hidden rounded-t-[10.1px] border-[0.81px] border-[#212121] bg-[#121212]">
        {/* Subtle slate studio sheen behind the balance & buttons */}
        <div
          className="absolute left-[5.08px] top-[77.22px] h-[237.2px] w-[806.48px]"
          style={{
            background:
              "radial-gradient(closest-side, rgba(71,85,96,0.77) 0%, rgba(71,85,96,0.6) 24%, rgba(71,85,96,0.32) 48%, rgba(71,85,96,0.12) 72%, rgba(71,85,96,0) 100%)",
          }}
        />
        <div
          className="absolute left-[-3.54px] top-[128.88px] h-[211.96px] w-[717.65px] opacity-90"
          style={{
            background:
              "radial-gradient(closest-side, rgba(71,85,96,0.77) 0%, rgba(71,85,96,0.6) 24%, rgba(71,85,96,0.32) 48%, rgba(71,85,96,0.12) 72%, rgba(71,85,96,0) 100%)",
          }}
        />

        {/* Account switcher pill + overflow button */}
        <div className="absolute left-[12.11px] top-[20.19px] flex items-center gap-[8.08px]">
          <div
            className="flex h-[32.3px] w-[167.74px] items-center justify-center gap-[8.08px] rounded-[10.1px] border-[0.81px] border-white/[0.16] px-[12.11px] backdrop-blur-[12px]"
            style={{ backgroundImage: GLASS_CONTROL_BG }}
          >
            <span
              className="font-medium whitespace-nowrap text-white"
              style={{ fontSize: "14.13px", lineHeight: "21.2px" }}
            >
              Savings
            </span>
            <span
              className="tabular font-medium whitespace-nowrap text-white"
              style={{ fontSize: "14.13px", lineHeight: "21.2px" }}
            >
              ∗∗∗∗1000
            </span>
            <svg width="14.13" height="14.13" viewBox="0 0 14.131 14.131" fill="none" className="shrink-0">
              <path
                d="M3.53344 5.3007L7.06619 8.83344L10.5989 5.3007"
                stroke="white"
                strokeWidth="1.06"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div
            className="flex size-[32.3px] items-center justify-center rounded-[10.1px] border-[0.81px] border-white/[0.16] backdrop-blur-[12px]"
            style={{ backgroundImage: GLASS_CONTROL_BG }}
          >
            <svg width="17.16" height="17.16" viewBox="0 0 17.159 17.159" fill="none">
              <circle cx="8.58" cy="3.57" r="0.72" stroke="white" strokeWidth="1.29" />
              <circle cx="8.58" cy="8.58" r="0.72" stroke="white" strokeWidth="1.29" />
              <circle cx="8.58" cy="13.58" r="0.72" stroke="white" strokeWidth="1.29" />
            </svg>
          </div>
        </div>

        {/* Balance + quick actions */}
        <div className="absolute left-[12.11px] top-[100.94px] flex w-[513.56px] flex-col gap-[20.19px]">
          <div className="flex items-center gap-[8.08px]">
            <p
              className="tabular font-normal whitespace-nowrap text-white"
              style={{ fontSize: "32.3px", lineHeight: "35.53px", letterSpacing: "-0.323px" }}
            >
              GHS 14,250.00
            </p>
            <span className="flex size-[28.26px] items-center justify-center">
              <svg width="18.17" height="18.17" viewBox="0 0 18.1684 18.1684" fill="none">
                <path
                  d="M1.56219 9.34655C1.4991 9.17659 1.4991 8.98963 1.56219 8.81967C2.17666 7.32975 3.21969 6.05583 4.55905 5.15942C5.8984 4.26301 7.47377 3.78446 9.08542 3.78446C10.6971 3.78446 12.2724 4.26301 13.6118 5.15942C14.9512 6.05583 15.9942 7.32975 16.6087 8.81967C16.6717 8.98963 16.6717 9.17659 16.6087 9.34655C15.9942 10.8365 14.9512 12.1104 13.6118 13.0068C12.2724 13.9032 10.6971 14.3818 9.08542 14.3818C7.47377 14.3818 5.8984 13.9032 4.55905 13.0068C3.21969 12.1104 2.17666 10.8365 1.56219 9.34655Z"
                  stroke="white"
                  strokeWidth="1.36"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="9.09" cy="9.09" r="2.27" stroke="white" strokeWidth="1.36" />
              </svg>
            </span>
          </div>

          <div className="flex w-full items-center gap-[8.08px]">
            {/* Primary amber Send Money pill */}
            <div className="relative flex h-[36.34px] flex-1 items-center justify-center gap-[4.04px] overflow-hidden rounded-[10.1px] bg-[#ffc423] px-[8.08px] shadow-[inset_0_-4.04px_4.04px_#ffae00,inset_0_4.04px_4.04px_#ffdd80]">
              <svg width="12.11" height="12.11" viewBox="0 0 12.1123 12.1123" fill="none" className="shrink-0">
                <path
                  d="M7.32811 10.9556C7.34728 11.0034 7.38062 11.0442 7.42363 11.0724C7.46665 11.1007 7.51729 11.1152 7.56876 11.1139C7.62023 11.1126 7.67007 11.0955 7.71158 11.0651C7.75309 11.0346 7.78429 10.9922 7.80099 10.9435L11.0814 1.35461C11.0975 1.30989 11.1006 1.2615 11.0903 1.21509C11.0799 1.16869 11.0566 1.12619 11.023 1.09257C10.9893 1.05895 10.9468 1.0356 10.9004 1.02525C10.854 1.0149 10.8056 1.01798 10.7609 1.03414L1.17205 4.31454C1.12335 4.33124 1.08092 4.36244 1.05046 4.40396C1.02 4.44547 1.00297 4.4953 1.00165 4.54677C1.00033 4.59824 1.01479 4.64889 1.04308 4.6919C1.07138 4.73492 1.11215 4.76825 1.15994 4.78742L5.16203 6.3923C5.28855 6.44295 5.4035 6.5187 5.49995 6.61498C5.5964 6.71126 5.67235 6.82607 5.72323 6.95249L7.32811 10.9556Z"
                  stroke="#451A03"
                  strokeWidth="0.91"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M11.0284 1.08258L5.50726 6.60325"
                  stroke="#451A03"
                  strokeWidth="0.91"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                className="font-medium whitespace-nowrap text-[#451a03]"
                style={{ fontSize: "12.11px", lineHeight: "12.11px", letterSpacing: "-0.3px" }}
              >
                Send Money
              </span>
            </div>

            {/* Bills glass button */}
            <div
              className="flex h-[36.34px] flex-1 items-center justify-center gap-[4.04px] rounded-[10.1px] border-[0.81px] border-white/[0.16] px-[8.08px] backdrop-blur-[12px]"
              style={{ backgroundImage: GLASS_CONTROL_BG }}
            >
              <svg width="12.11" height="12.11" viewBox="0 0 12.1123 12.1123" fill="none" className="shrink-0">
                <path
                  d="M2.01396 1.01925V11.1128L3.02332 10.6081L4.03267 11.1128L5.04203 10.6081L6.05138 11.1128L7.06074 10.6081L8.0701 11.1128L9.07945 10.6081L10.0888 11.1128V1.01925L9.07945 1.52393L8.0701 1.01925L7.06074 1.52393L6.05138 1.01925L5.04203 1.52393L4.03267 1.01925L3.02332 1.52393L2.01396 1.01925Z"
                  stroke="white"
                  strokeWidth="1.01"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M7.57459 4.79674C7.31781 4.5028 6.97745 4.2942 6.59897 4.19881C6.22049 4.10343 5.82192 4.12579 5.45649 4.26293C5.09107 4.40006 4.77618 4.64544 4.5539 4.96627C4.33162 5.28711 4.21252 5.66813 4.21252 6.05844C4.21252 6.44875 4.33162 6.82977 4.5539 7.1506C4.77618 7.47144 5.09107 7.71681 5.45649 7.85394C5.82192 7.99108 6.22049 8.01345 6.59897 7.91806C6.97745 7.82268 7.31781 7.61408 7.57459 7.32013"
                  stroke="white"
                  strokeWidth="1.01"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M6.0537 3.27662V8.82807" stroke="white" strokeWidth="1.01" strokeLinecap="round" />
              </svg>
              <span
                className="font-medium whitespace-nowrap text-white"
                style={{ fontSize: "12.11px", lineHeight: "12.11px", letterSpacing: "-0.3px" }}
              >
                Bills
              </span>
            </div>

            {/* Clipped 3rd glass button peeking at right edge */}
            <div
              className="flex h-[36.34px] flex-1 items-center justify-center rounded-[10.1px] border-[0.81px] border-white/[0.16] backdrop-blur-[12px]"
              style={{ backgroundImage: GLASS_CONTROL_BG }}
            />
            <div className="h-[36.34px] flex-1" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The artwork for each 324 × 457 feature card, matching Figma node 3458:94582.
 * Raster assets ship at full native 4K/high-res (`unoptimized`) and vector UI
 * stays sharp at any zoom or DPI.
 */
export function FeatureCardArt({ id }: { id: FeatureId }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 isolate overflow-hidden">
      {id === "accounts" && <AccountsCardArt />}
      {id === "transfer" && (
        <div className="absolute left-[-11.29px] top-[161.63px] flex h-[293px] w-[344.58px] items-center justify-center">
          <div className="rotate-[6.71deg] flex-none">
            <div className="relative h-[257.67px] w-[303.03px] overflow-hidden">
              <div className="absolute left-[-5.01%] top-[-65.26%] h-[228.01%] w-[109.06%]">
                <Image src="/images/feature-transfer-v2.webp" alt="" fill unoptimized className="object-fill" />
              </div>
            </div>
          </div>
        </div>
      )}
      {id === "bills" && (
        <div className="absolute left-[-57.45px] top-[131.12px] h-[341.57px] w-[361.24px] overflow-hidden">
          <div className="absolute left-[-48.75%] top-[-27.23%] h-[157.16%] w-[193.47%]">
            <Image src="/images/feature-bills-v2.webp" alt="" fill unoptimized className="object-fill" />
          </div>
        </div>
      )}
      {id === "cards" && (
        <div className="absolute inset-0">
          <Image
            src="/images/feature-cards-v3.png"
            alt=""
            fill
            unoptimized
            className="object-cover object-top"
          />
        </div>
      )}
      {id === "statements" && (
        <div className="absolute left-[-9.42px] top-[173.77px] h-[299px] w-[398px]">
          <Image src="/images/feature-statements-v2.webp" alt="" fill unoptimized className="object-cover" />
        </div>
      )}
      {id === "notifications" && (
        <div className="absolute left-[6px] right-[6px] top-[241px]">
          <Image
            src="/images/feature-notifications-v2.png"
            alt=""
            width={2000}
            height={1027}
            unoptimized
            className="h-auto w-full"
          />
        </div>
      )}
    </div>
  );
}
