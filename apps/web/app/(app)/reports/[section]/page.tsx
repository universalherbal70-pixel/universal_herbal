import { notFound } from "next/navigation";
import { BusinessReport } from "@/components/reports/business-report";
import { ConversionFunnel } from "@/components/dashboard/conversion-funnel";
import { LeadSourcePerformance } from "@/components/marketing/lead-source-performance";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { businessReports, reportNavigation, type BusinessReportKind } from "@/lib/report-navigation";

export function generateStaticParams() {
  return [...Object.keys(businessReports), ...reportNavigation.map(([section]) => section)].map((section) => ({ section }));
}

export default async function ReportSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (Object.hasOwn(businessReports, section)) {
    return <BusinessReport key={section} kind={section as BusinessReportKind} />;
  }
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
