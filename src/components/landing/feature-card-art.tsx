import Image from "next/image";
import type { personalFeatures } from "@/content/landing";

type FeatureId = (typeof personalFeatures)[number]["id"];

/**
 * The artwork at the bottom of each 324 × 457 feature card, placed with the
 * frame's own geometry. Cards keep a fixed size in the carousel, so pixel
 * positions hold at every breakpoint.
 */
export function FeatureCardArt({ id }: { id: FeatureId }) {
  switch (id) {
    case "accounts":
      return (
        <div className="absolute top-[206px] left-[-3px] h-[255px] w-[330px]">
          <Image src="/images/feature-accounts.png" alt="" fill sizes="330px" className="object-cover" />
        </div>
      );
    case "transfer":
      return (
        <div className="absolute top-[222px] left-[-47px] h-[235px] w-[418px]">
          <Image src="/images/feature-transfer.webp" alt="" fill sizes="418px" className="object-cover" />
        </div>
      );
    case "bills":
      return (
        <div className="absolute top-[172px] left-[-86px] h-[382px] w-[404px] overflow-hidden">
          <div className="absolute top-[-27.23%] left-[-48.75%] h-[157.16%] w-[193.47%]">
            <Image src="/images/feature-bills.webp" alt="" fill sizes="782px" />
          </div>
        </div>
      );
    case "cards":
      return (
        <>
          {/* Back card: a 278 × 175 image turned upright. */}
          <div className="absolute top-[155px] left-[108px] grid h-[278px] w-[175px] place-items-center">
            <div className="relative h-[175px] w-[278px] rotate-90">
              <Image src="/images/feature-card-back.png" alt="" fill sizes="278px" className="object-cover" />
            </div>
          </div>
          {/* Front card. */}
          <div className="absolute top-[195px] left-[41px] grid h-[283px] w-[179px] place-items-center">
            <div className="relative h-[179px] w-[283px] rotate-90 shadow-[0_4px_13.5px_13px_rgb(0_0_0/0.32)]">
              <Image src="/images/feature-card-front.png" alt="" fill sizes="283px" className="object-cover" />
            </div>
          </div>
        </>
      );
    case "statements":
      return (
        <div className="absolute top-[172px] left-0 h-[299px] w-[398px]">
          <Image src="/images/feature-statements.webp" alt="" fill sizes="398px" className="object-cover" />
        </div>
      );
    case "notifications":
      return (
        <div className="absolute top-[177px] left-0 h-[280px] w-[324px] overflow-hidden">
          <div className="absolute top-0 left-[-0.1%] h-[108.21%] w-[166.26%]">
            <Image src="/images/feature-notifications.webp" alt="" fill sizes="539px" />
          </div>
        </div>
      );
  }
}
