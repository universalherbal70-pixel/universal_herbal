"use client";

import { leadStages } from "@herbal/config";
import { currency } from "@herbal/shared";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";

export default function ForecastsPage() {
  const { state } = useCrm();
  const stages = leadStages.filter(({ id }) => id !== "won").map((stage) => {
    const leads = state.leads.filter(({ stage: id }) => id === stage.id);
    return {
      ...stage,
      count: leads.length,
      value: leads.reduce((total, lead) => total + lead.value, 0),
      weighted: leads.reduce((total, lead) => total + lead.value * lead.probability / 100, 0),
    };
  });
  const totalWeighted = stages.reduce((total, stage) => total + stage.weighted, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Sales"
        title="Forecasts"
        description="Open pipeline value weighted by each lead’s win probability."
      />
      <section aria-label="Pipeline forecast by stage" className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="bg-paper/60 text-ink">
            <tr>
              <th scope="col" className="px-4 py-3">Stage</th>
              <th scope="col" className="px-4 py-3 text-right">Open leads</th>
              <th scope="col" className="px-4 py-3 text-right">Pipeline value</th>
              <th scope="col" className="px-4 py-3 text-right">Weighted value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-ink-soft">
            {stages.map((stage) => (
              <tr key={stage.id}>
                <th scope="row" className="px-4 py-3 font-semibold">{stage.label}</th>
                <td className="px-4 py-3 text-right">{stage.count}</td>
                <td className="px-4 py-3 text-right">{currency(stage.value)}</td>
                <td className="px-4 py-3 text-right">{currency(stage.weighted)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-line bg-mint/40 font-semibold text-forest">
            <tr>
              <th scope="row" colSpan={3} className="px-4 py-3">Total weighted forecast</th>
              <td className="px-4 py-3 text-right">{currency(totalWeighted)}</td>
            </tr>
          </tfoot>
        </table>
      </section>
    </div>
  );
}
