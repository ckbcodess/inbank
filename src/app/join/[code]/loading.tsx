import LoadingReveal from "@/components/states/LoadingReveal";
/** `/join/[code]` only hands over to `/register`, so there's nothing to draw while it loads. */
function LoadingScreen() {
  return null;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
