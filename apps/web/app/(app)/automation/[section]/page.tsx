import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { automationNavigation } from "@herbal/config";
import { AutomationActivity } from "@/components/automation/automation-activity";
import { WorkflowWorkspace } from "@/components/automation/workflow-workspace";
import { PurchaseOrders } from "@/components/inventory/purchase-orders";
import { NotificationInbox } from "@/components/settings/notification-inbox";
import { PageHeader } from "@/components/ui/page-header";

export function generateStaticParams() {
  return automationNavigation.items.map(({ href }) => ({ section: href.slice("/automation/".length) }));
}

export default function AutomationPage({ params }: { params: Promise<{ section: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading automation...</p>}>
      <AutomationSection params={params} />
    </Suspense>
  );
}

async function AutomationSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "approval-processes") return <PurchaseOrders approvalQueue heading="Approval Processes" />;
  if (section === "notifications") return <div className="space-y-5">
    <PageHeader eyebrow="Automation" title="Notifications"
      actions={<Link className="btn-secondary" href="/settings?tab=notifications">Notification preferences</Link>} />
    <NotificationInbox showSamples={false} />
  </div>;
  if (section === "workflows" || section === "workflow-builder" || section === "assignment-rules") {
    return <WorkflowWorkspace key={section} mode={section} />;
  }
  if (section === "scheduled-actions" || section === "execution-history" || section === "failed-jobs") {
    return <AutomationActivity key={section} mode={section} />;
  }
  notFound();
}
