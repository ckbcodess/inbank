import { CardsPageSkeleton } from "@/components/cards/CardParts";
import LoadingReveal from "@/components/states/LoadingReveal";

function CardsListLoadingScreen() {
  return <CardsPageSkeleton />;
}

export default function CardsListLoading() {
  return (
    <LoadingReveal>
      <CardsListLoadingScreen />
    </LoadingReveal>
  );
}
