import { MonthlyTargets } from "@/components/dashboard/monthly-targets";
import { PageHeader } from "@/components/ui/page-header";

export default function GoalsPage() {
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Reports & Goals" title="Goals" />
      <MonthlyTargets />
    </div>
  );
}
