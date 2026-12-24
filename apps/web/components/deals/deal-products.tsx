import Link from "next/link";
import type { QuoteLine, QuoteRecord } from "@herbal/types";
import { quoteMoney, quoteTotals, quotesPath } from "@/components/quotes/quotes";

type DealProduct = { line: QuoteLine; quote: QuoteRecord };

export function DealProducts({ products }: { products: DealProduct[] }) {
  if (!products.length) return null;

  const totals = new Map<string, number>();
  const rows = products.map(({ line, quote }) => {
    const total = quoteTotals([line]).total;
    totals.set(quote.currency, (totals.get(quote.currency) ?? 0) + total);
    return { line, quote, total };
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-right text-sm tabular-nums text-ink [&_th]:px-3 [&_td]:px-3 [&_th]:py-4 [&_td]:py-4">
        <caption className="sr-only">Products from linked quotes including discounts and taxes</caption>
        <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="text-left">Product</th>
            <th scope="col">Qty</th>
            <th scope="col">Unit</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line whitespace-nowrap">
          {rows.map(({ line, quote, total }) => (
            <tr key={quote.id + ":" + line.id}>
              <td className="min-w-36 whitespace-normal text-left">
                <Link href={quotesPath + "/" + quote.id} title={quote.number} className="hover:underline">
                  {line.product || "Unnamed product"}
                  <span className="sr-only"> from quote {quote.number}</span>
                </Link>
              </td>
              <td>{line.quantity}</td>
              <td>{quoteMoney(Math.round(Number(line.unitPrice) * 100), quote.currency)}</td>
              <td className="font-semibold">{quoteMoney(total, quote.currency)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="whitespace-nowrap border-y border-t-ink border-b-line font-bold">
          {Array.from(totals, ([currency, total]) => (
            <tr key={currency}>
              <th scope="row" colSpan={3}>Total{totals.size > 1 && " (" + currency + ")"}</th>
              <td>{quoteMoney(total, currency)}</td>
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
  );
}
