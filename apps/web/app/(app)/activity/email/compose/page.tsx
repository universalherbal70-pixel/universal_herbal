"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail, Users } from "lucide-react";
import { BulkComposePage } from "@/components/activity/bulk-compose-page";
import { ComposeMail } from "@/components/activity/compose-mail";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";

export default function ComposePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [bulk, setBulk] = useState(false);
  const [visitedBulk, setVisitedBulk] = useState(false);
  const close = () => router.push("/activity/email");

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Activity / Email" title="Compose email"
        actions={<Link href="/activity/email" className="btn-secondary"><ArrowLeft className="size-4" /> Inbox</Link>} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Delivery mode">
        <button className={bulk ? "btn-secondary" : "btn-primary"} aria-pressed={!bulk} onClick={() => setBulk(false)}>
          <Mail className="size-4" /> Individual
        </button>
        <button className={bulk ? "btn-primary" : "btn-secondary"} aria-pressed={bulk} onClick={() => { setVisitedBulk(true); setBulk(true); }}>
          <Users className="size-4" /> Bulk email
        </button>
      </div>
      <div hidden={bulk} className="mx-auto max-w-4xl">
        <ComposeMail inline onClose={close} onSaved={(message) => {
          toast({ title: message.folder === "sent" ? "Email sent" : message.folder === "scheduled" ? "Planned draft saved" : "Draft saved" });
          close();
        }} />
      </div>
      {visitedBulk && <div hidden={!bulk}><BulkComposePage /></div>}
    </div>
  );
}
