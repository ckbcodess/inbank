import { use } from "react";
import { CardDetailView } from "@/components/cards/CardDetailView";

export default function BusinessCardDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <CardDetailView id={id} />;
}
