/**
 * A sign-up door's option ("GCB Account Holder", "Sole Proprietor"). It is `ChoiceRow` with the icon passed as a
 * component, so every choice screen looks and responds the same. `external` marks one that leaves for another site.
 */

import ChoiceRow from "@/components/auth/ChoiceRow";
import type { Icon as IconType } from "@/components/ui/icons";

export default function ChoiceTile({
  icon: Icon,
  label,
  line,
  onClick,
  external = false,
}: {
  icon: IconType;
  label: string;
  line: string;
  onClick: () => void;
  external?: boolean;
}) {
  return <ChoiceRow icon={<Icon size={18} />} title={label} description={line} onClick={onClick} external={external} />;
}
