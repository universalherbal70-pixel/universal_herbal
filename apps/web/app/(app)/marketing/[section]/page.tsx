import { MarketingHub } from "@/components/marketing/hub";
import { sections } from "@/components/marketing/model";
﻿import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { campaignNavigation } from "@/lib/campaign-navigation";
import { BulkComposePage } from "@/components/activity/bulk-compose-page";
import { CampaignOverview } from "@/components/campaigns/campaign-overview";
import { CustomerSegments, SourceInquiries } from "@/components/marketing/marketing-records";
import { LeadSourcePerformance } from "@/components/marketing/lead-source-performance";
import { MarketingWorkspace } from "@/components/marketing/marketing-workspace";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { isMarketingSection, marketingMenu, marketingNavigation } from "@/lib/marketing-navigation";

export function generateStaticParams() {
  const sections = [
    ...[...marketingNavigation, campaignNavigation].flatMap(({ items }) => items.map(([section]) => section)),
    ...marketingMenu.items.filter(({ href }) => href.startsWith("/marketing/")).map(({ href }) => href.slice("/marketing/".length)),
  ];
  return [...new Set(sections)].map((section) => ({ section }));
}

type MarketingSectionParams = { params: Promise<{ section: string }> };

export default function MarketingSectionPage({ params }: MarketingSectionParams) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading marketing...</p>}>
      <MarketingSection params={params} />
    </Suspense>
  );
}

async function MarketingSection({ params }: MarketingSectionParams) {
  const { section } = await params;
  if (section === "marketing-calendar") redirect("/marketing/campaigns?view=calendar");
  if (section === "automation-logs") redirect("/marketing/automation");
  if (section === "all-audiences" || section === "marketing-lists") redirect("/marketing/audience");
  if (section === "events-and-webinars") redirect("/marketing/events");
  if (section === "lead-sources") redirect("/marketing/lead-generation");
  if (Object.hasOwn(sections, section)) return <MarketingHub section={section as keyof typeof sections} />;
  if (campaignNavigation.items.some(([slug]) => slug === section)) redirect(`/sales/campaigns/${section}`);

  if (isMarketingSection(section)) {
    return (
      <MarketingWorkspace section={section}>
        <MarketingSectionContent section={section} />
      </MarketingWorkspace>
    );
  }

  const group = marketingNavigation.find(({ items }) => items.some(([slug]) => slug === section));
  const item = group?.items.find(([slug]) => slug === section);
  if (!group || !item) notFound();
  const [, title] = item;

  return (
    <MarketingWorkspace section="reports">
      <div className="space-y-4">
        <PageHeader eyebrow={group.label} title={title} />
        <EmptyState title={`${title} is not set up yet`} />
      </div>
    </MarketingWorkspace>
  );
}

function MarketingSectionContent({ section }: { section: string }) {
  if (section === "email-marketing") return <BulkComposePage title="Email Marketing" embedded />;
  if (section === "whatsapp-marketing") return <CampaignOverview title="WhatsApp Marketing" channel="WhatsApp" embedded />;
  if (section === "website-inquiries") return <SourceInquiries title="Website Inquiries" source="website" embedded />;
  if (section === "trade-shows") return <SourceInquiries title="Trade Shows" source="expo" embedded />;
  if (section === "customer-segments") return <CustomerSegments embedded />;
  if (section === "reports") return <LeadSourcePerformance title="Marketing Reports" embedded />;
  return null;
}
