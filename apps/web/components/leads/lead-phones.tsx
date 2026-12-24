import { Phone, Smartphone } from "lucide-react";

export function LeadPhones({ phone, mobile }: { phone?: string; mobile?: string }) {
  if (!phone && !mobile) return <>—</>;
  return (
    <span className="inline-grid gap-1">
      {([["Phone", phone, Phone], ["Mobile", mobile, Smartphone]] as const).map(([label, number, Icon]) =>
        number && (
          <a key={label} href={`tel:${number.replace(/[^+\d]/g, "")}`} title={label}
            className="inline-flex items-center gap-1 hover:text-forest hover:underline">
            <Icon aria-hidden="true" className="size-3 shrink-0" />
            <span className="sr-only">{label} </span>{number}
          </a>
        )
      )}
    </span>
  );
}
