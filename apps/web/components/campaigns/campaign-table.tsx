import { Pagination, usePagination } from "@/components/ui/pagination";
import type { CampaignOverviewData } from "@herbal/types";

export type CampaignStatus = CampaignOverviewData["rows"][number]["status"] | "Draft";

export interface CampaignRow {
  id: string;
  name: string;
  channel: string;
  status: CampaignStatus;
  reach: string;
  leads: string;
  pipeline: string;
  roas: string;
}

const statusStyles: Record<CampaignStatus, string> = {
  Active: "bg-mint text-forest ring-emerald/20",
  Scheduled: "bg-gold-soft text-ink ring-gold/30",
  Completed: "bg-paper-deep text-ink-soft ring-line",
  Draft: "bg-paper-deep text-ink-soft ring-line",
};

const columns = ["Campaign", "Channel", "Status", "Sent / Reach", "Leads", "Pipeline", "ROAS"];

export function CampaignTable({ rows, emptyMessage = "No campaigns yet." }: { rows: CampaignRow[]; emptyMessage?: string }) {
  const pagination = usePagination(rows, emptyMessage);
  if (rows.length === 0) return <p className="card p-5 text-sm text-muted">{emptyMessage}</p>;

  return (
    <div>
      <div role="region" aria-label="Campaign performance" tabIndex={0} className="card overflow-x-auto">
        <table aria-describedby="campaign-data-note" className="w-full min-w-[48rem] text-left text-sm text-ink">
          <thead className="border-b border-line bg-paper-deep">
            <tr>{columns.map((label) => <th scope="col" key={label} className="eyebrow px-5 py-4">{label}</th>)}</tr>
          </thead>
          <tbody>
            {pagination.items.map(({ id, name, channel, status, reach, leads, pipeline, roas }) => (
              <tr key={id} className="border-b border-line last:border-b-0">
                <th scope="row" className="px-5 py-5 font-semibold">{name}</th>
                <td className="px-5 py-5"><span className="chip bg-paper text-ink-soft ring-line">{channel}</span></td>
                <td className="px-5 py-5"><span className={`chip ${statusStyles[status]}`}>{status}</span></td>
                <td className="px-5 py-5">{reach}</td>
                <td className="px-5 py-5">{leads}</td>
                <td className="px-5 py-5">{pipeline}</td>
                <td className="px-5 py-5 text-forest">{roas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination label="Campaign pages" {...pagination} />
      <p id="campaign-data-note" className="mt-3 text-xs text-muted">Campaign records are stored in PostgreSQL. Drafts are saved in this browser tab.</p>
    </div>
  );
}
