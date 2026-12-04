import { Suspense } from "react";
import { notFound } from "next/navigation";
import { activityNavigation } from "@herbal/config";
import { NavGlyph } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

const activityPath = "/activity/";
const dedicatedSections = new Set(["tasks", "all", "meetings", "calls", "email"]);
const sections = activityNavigation.filter(({ href }) => !dedicatedSections.has(href.slice(activityPath.length)));

async function ActivitySection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = sections.find(({ href }) => href === activityPath + section);
  if (!item) notFound();

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Activity" title={item.label} />
      <EmptyState
        icon={<NavGlyph name={item.icon} className="size-6" />}
        title={`No ${item.label.toLowerCase()} recorded`}
      />
    </div>
  );
}

export default function ActivityPage({ params }: { params: Promise<{ section: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading activity...</p>}>
      <ActivitySection params={params} />
    </Suspense>
  );
}
