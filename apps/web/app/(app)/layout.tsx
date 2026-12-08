import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p role="status" className="p-6 text-sm text-muted">Loading workspace...</p>}>
    <AppShell>{children}</AppShell>
  </Suspense>;
}
