import { ShieldCheck } from "lucide-react";
import type { SessionUser } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";

const labels: Record<SessionUser["role"], string> = {
  owner: "Owner",
  admin: "Administrator",
  manager: "Manager",
  sales: "Sales",
  fulfillment: "Fulfilment",
};

export function AccountIdentity({ account, size = "md" }: {
  account: SessionUser | null;
  size?: "md" | "lg";
}) {
  return (
    <div className="flex items-center gap-3">
      <Avatar
        initials={account?.initials ?? "—"}
        name={account?.name}
        accent={account?.avatarColor}
        size={size}
        ring
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{account?.name ?? "Your account"}</p>
        {account ? (
          <>
            <p className="break-all text-xs leading-relaxed text-muted">{account.email}</p>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[10px] font-semibold text-forest">
              {account.role === "admin" ? <ShieldCheck className="size-3" aria-hidden="true" /> : null}
              {labels[account.role]}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}
