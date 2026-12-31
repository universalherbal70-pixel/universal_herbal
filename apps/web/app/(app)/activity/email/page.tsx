import { Suspense } from "react";
import { InboxPage } from "@/components/activity/inbox-page";

type InboxProps = {
  searchParams: Promise<{ message?: string | string[] }>;
};

export default function ActivityEmailPage({ searchParams }: InboxProps) {
  return (
    <Suspense fallback={<p role="status">Loading inbox...</p>}>
      <InboxFromQuery searchParams={searchParams} />
    </Suspense>
  );
}

async function InboxFromQuery({ searchParams }: InboxProps) {
  const { message } = await searchParams;
  const messageId = typeof message === "string" ? message : undefined;
  return <InboxPage key={messageId} messageId={messageId} />;
}
