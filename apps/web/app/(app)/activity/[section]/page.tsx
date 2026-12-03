import { notFound } from "next/navigation";
import { activityNavigation } from "@herbal/config";
import { NavGlyph } from "@/components/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

const activityPath = "/activity/";

export function generateStaticParams() {
  return activityNavigation.map(({ href }) => ({ section: href.slice(activityPath.length) }));
}

export default async function ActivityPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = activityNavigation.find(({ href }) => href === activityPath + section);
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
