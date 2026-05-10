import { ConfigPageTemplate } from "@/components/config-page-template";
import { Landmark } from "lucide-react";

export function BankNamesPage() {
  return (
    <ConfigPageTemplate
      title="Bank Names"
      description="Manage the list of available banks for employee accounts."
      tableName="BankNames"
      icon={Landmark}
    />
  );
}
