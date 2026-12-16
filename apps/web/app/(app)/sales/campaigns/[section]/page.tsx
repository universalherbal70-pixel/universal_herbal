import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { CampaignWorkspace } from "@/components/campaigns/campaign-workspace";
import { EmptyState } from "@/components/ui/empty-state";
import { campaignNavigation, campaignSectionMeta, isCampaignSection } from "@/lib/campaign-navigation";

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
  if (section === "all-campaigns") redirect("/marketing/campaigns");
  if (section === "active-campaigns") redirect("/marketing/campaigns?status=Active");
  if (section === "scheduled-campaigns") redirect("/marketing/campaigns?status=Scheduled");
  if (!isCampaignSection(section)) notFound();

  return (
    <CampaignWorkspace section={section}>
      <EmptyState title={`${campaignSectionMeta[section].label} is not set up yet`} />
    </CampaignWorkspace>
  );
}
