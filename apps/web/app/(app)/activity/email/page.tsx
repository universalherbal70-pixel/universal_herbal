import { InboxPage } from "@/components/activity/inbox-page";

export default async function ActivityEmailPage({ searchParams }: {
  searchParams: Promise<{ message?: string | string[] }>;
}) {
  const { message } = await searchParams;
  const messageId = typeof message === "string" ? message : undefined;
  return <InboxPage key={messageId} messageId={messageId} />;
}
