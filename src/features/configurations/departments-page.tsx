import { ConfigPageTemplate } from "@/components/config-page-template";
import { Building2 } from "lucide-react";

export function DepartmentsPage() {
  return (
    <ConfigPageTemplate
      title="Departments"
      description="Manage the departments that employees can be assigned to."
      tableName="Departments"
      icon={Building2}
    />
  );
}
