import { notFound } from "next/navigation";
import { ConversionFunnel } from "@/components/dashboard/conversion-funnel";
import { LeadSourcePerformance } from "@/components/marketing/lead-source-performance";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { reportNavigation } from "@/lib/report-navigation";

export function generateStaticParams() {
  return reportNavigation.map(([section]) => ({ section }));
}

export default async function ReportSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const report = reportNavigation.find(([slug]) => slug === section);
  if (!report) notFound();

  const [, title] = report;
  if (section === "channel-performance" || section === "lead-generation") {
    return <LeadSourcePerformance title={title} />;
  }

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Reports & Analytics" title={title} />
      {section === "conversion-funnel" ? (
        <ConversionFunnel />
      ) : (
        <EmptyState title={`${title} is not set up yet`} />
      )}
    </div>
  );
}
