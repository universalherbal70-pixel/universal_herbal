import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { campaignNavigation } from "@/lib/campaign-navigation";

export function generateStaticParams() {
  return campaignNavigation.items
    .filter(([section]) => section !== "campaign-builder")
    .map(([section]) => ({ section }));
}

export default function CampaignSectionPage({ params }: { params: Promise<{ section: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading campaigns…</p>}>
      <CampaignSection params={params} />
    </Suspense>
  );
}

async function CampaignSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "all-campaigns") redirect("/sales/campaigns");
  const item = campaignNavigation.items.find(([slug]) => slug === section);
  if (!item) notFound();

  const [, title] = item;
  return (
    <div className="space-y-4">
      <PageHeader eyebrow={campaignNavigation.label} title={title} />
      <EmptyState title={`${title} is not set up yet`} />
    </div>
  );
}
