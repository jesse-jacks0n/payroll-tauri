import { ConfigPageTemplate } from "@/components/config-page-template";
import { Tags } from "lucide-react";

export function PositionsPage() {
  return (
    <ConfigPageTemplate
      title="Positions"
      description="Manage job titles/positions that employees can hold."
      tableName="Positions"
      icon={Tags}
    />
  );
}
