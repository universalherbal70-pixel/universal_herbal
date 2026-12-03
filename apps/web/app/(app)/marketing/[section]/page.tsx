import { notFound } from "next/navigation";
import { marketingNavigation } from "@/lib/marketing-navigation";
import { LeadSourcePerformance } from "@/components/marketing/lead-source-performance";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export function generateStaticParams() {
  return marketingNavigation.flatMap(({ items }) => items.map(([section]) => ({ section })));
}

export default async function MarketingSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const group = marketingNavigation.find(({ items }) => items.some(([slug]) => slug === section));
  const item = group?.items.find(([slug]) => slug === section);
  if (!group || !item) notFound();

  const [, title] = item;
  if (section === "lead-sources") return <LeadSourcePerformance title={title} />;

  return (
    <div className="space-y-4">
      <PageHeader eyebrow={group.label} title={title} />
      <EmptyState title={`${title} is not set up yet`} />
    </div>
  );
}
