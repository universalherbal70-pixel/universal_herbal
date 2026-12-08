import { SupportCaseView } from "@/components/support/support-case-view";

export const instant = false;

export default async function SupportCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SupportCaseView key={id} id={id} />;
}
