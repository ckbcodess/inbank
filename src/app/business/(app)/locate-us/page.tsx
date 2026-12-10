"use client";

import { Suspense } from "react";
import LocateUs from "@/components/locations/LocateUs";

export default function BusinessLocateUsPage() {
  return (
    <Suspense fallback={null}>
      <LocateUs />
    </Suspense>
  );
}
