"use client";

import { useRecordSearch } from "@/lib/use-record-search";
import { ApiOptions } from "@/components/ui/api-options";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { DealActions } from "@/components/deals/deal-actions";
import { NewDealForm } from "@/components/deals/new-deal-form";
import { Briefcase, Building2, CircleX, IndianRupee, Plus, Target, TrendingUp, Trophy, UserRound, X } from "lucide-react";
import { currency } from "@herbal/shared";
import { PipelineBoard, PipelineCard } from "@/components/ui/pipeline-board";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { CompaniesHeader } from "@/components/accounts/companies-header";
import { useStageTabs } from "@/components/ui/stage-tabs";
import { leadSourceLabels } from "@/lib/lead-sources";
import { listDeals, moveDeal } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { pipelineDeal, dealStages as stages, type DealStage } from "@/lib/deals";

type Deal = ReturnType<typeof pipelineDeal>;

function dealTitle(deal: Deal) {
  return deal.details?.deal ? deal.name : deal.company?.trim() || deal.name;
}


export function SalesPipeline({ initialSource = "all" }: { initialSource?: string }) {
  const { state, user, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const [creating, setCreating] = useState<DealStage>();
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState<Deal[]>([]);
  const [source, setSource] = useState(Object.hasOwn(leadSourceLabels, initialSource) ? initialSource : "all");
  const [owner, setOwner] = useState("all");
  const [load, setLoad] = useState({ status: "loading", message: "" });
  const [retry, setRetry] = useState(0);
  const [moving, setMoving] = useState<string[]>([]);
  const pending = useRef(new Set<string>());
  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    listDeals().then((deals) => {
      if (!current) return;
      setRecords(deals.data.map(pipelineDeal));
      setLoad({ status: "ready", message: "" });
    }).catch((error: unknown) => {
      if (current) setLoad({ status: "error", message: error instanceof Error ? error.message : "Could not load the sales pipeline." });
    });
    return () => { current = false; };
  }, [retry, user?.id]);

  const query = search.trim().toLowerCase();
  const owners = new Map(state.insights.team.map(member => [member.id, member.name]));
  if (user) owners.set(user.id, user.name);
  for (const row of records) if (row.ownerId && row.ownerName) owners.set(row.ownerId, row.ownerName);
  const raw = useMemo(() => records.map(row => ({ ...row, id: row.recordId })), [records]);
  const results = useRecordSearch("deals", raw, search, { source, ownerId: owner === "unassigned" ? "" : owner });
  const matches = results.map(pipelineDeal).filter((deal) =>
    (source === "all" || deal.source === source) &&
    (owner === "all" || (deal.ownerId || "unassigned") === owner) &&
    [deal.name, deal.company, deal.email, deal.phone, deal.city, deal.details?.requestedItem, deal.details?.mobile, deal.details?.deal?.contactName, ownerName(deal), ...deal.tags].some((value) => value?.toLowerCase().includes(query)),
  );
  const { tabBar, selection: stageFilter, select: setStageFilter, ordered } = useStageTabs(
    "deal", user?.id, stages, matches, load.status === "ready",
  );
  const deals = matches.filter(row => stageFilter === "all" || row.stage === stageFilter);
  const open = deals.filter(({ stage }) => stage !== "won" && stage !== "lost");
  const openValue = open.reduce((sum, deal) => sum + deal.value, 0);
  const won = deals.filter(({ stage }) => stage === "won");
  const wonValue = won.reduce((sum, deal) => sum + deal.value, 0);
  const lostCount = deals.length - open.length - won.length;
  const count = (value: number) => load.status === "ready" ? value.toLocaleString("en-IN") : "—";
  const amount = (value: number) => load.status === "ready" ? currency(value) : "—";

  function ownerName(deal: Deal) {
    if (deal.ownerId === user?.id) return user.name;
    return state.insights.team.find(({ id }) => id === deal.ownerId)?.name
      ?? deal.ownerName ?? (deal.ownerId ? "Owner unavailable" : "Unassigned");
  }

  async function changeStage(deal: Deal, stage: DealStage) {
    if (deal.stage === stage || pending.current.has(deal.id)) return;
    pending.current.add(deal.id);
    setMoving((current) => [...current, deal.id]);
    try {
      const updated = await moveDeal(deal.recordId, stage);
      setRecords((current) => current.map((item) => item.id === deal.id ? pipelineDeal(updated) : item));
      void reloadWorkspace();
      toast({ title: "Pipeline stage updated" });
    } catch (error) {
      toast({ title: "Could not move record", description: error instanceof Error ? error.message : undefined, tone: "error" });
    } finally {
      pending.current.delete(deal.id);
      setMoving((current) => current.filter((id) => id !== deal.id));
    }
  }

  return (
    <div className="space-y-5">
      <CompaniesHeader current="/deals"
        title="Deals"
        description="Drag a deal to change its stage."
        actions={<button type="button" aria-haspopup="dialog" onClick={() => setCreating(stages.find(row => row.id === stageFilter)?.id ?? "new")} className="btn-primary"><Plus className="size-4" /> Create Deal</button>}
      />

      {creating && <NewDealForm drawer={{
        stage: creating,
        close: () => setCreating(undefined),
        saved: record => {
          const deal = pipelineDeal(record);
          setRecords(rows => [deal, ...rows.filter(row => row.id !== deal.id)]);
        },
      }} />}
      <SummaryCards className="sm:grid-cols-3 xl:grid-cols-6" stats={[
        { label: "Total Deals", value: count(deals.length), icon: <Briefcase className="size-4" />, accent: "#176b8a" },
        { label: "Open Deals", value: count(open.length), icon: <Target className="size-4" />, accent: "#8a6bbe" },
        { label: "Pipeline Value", value: amount(openValue), icon: <TrendingUp className="size-4" />, accent: "#a56428" },
        { label: "Won Deals", value: count(won.length), icon: <Trophy className="size-4" />, accent: "#2f7a54" },
        { label: "Lost Deals", value: count(lostCount), icon: <CircleX className="size-4" />, accent: "#b06a7a" },
        { label: "Won Revenue", value: amount(wonValue), icon: <IndianRupee className="size-4" />, accent: "#23776d" },
      ]} />

      <section aria-label="Pipeline filters" className="card flex min-w-0 flex-col gap-3 overflow-hidden bg-paper/40 p-4 max-sm:p-3">
        {tabBar}
        <SearchFilters search={search} onSearch={setSearch} label="Search deals" placeholder="Search name, company, email or phone">
          <select className="select w-auto text-xs" aria-label="Source" value={source} onChange={event => setSource(event.target.value)}>
            <option value="all">All sources</option>
            <ApiOptions group="leadSourceLabels" />
          </select>
          <select className="select w-auto text-xs" aria-label="Created by" value={owner} onChange={event => setOwner(event.target.value)}>
            <option value="all">Created by</option>
            <option value="unassigned">Unassigned</option>
            {[...owners].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          {(search || stageFilter !== "all" || source !== "all" || owner !== "all") && (
            <button type="button" className="btn-ghost text-[11px]" onClick={() => { setSearch(""); setStageFilter("all"); setSource("all"); setOwner("all"); }}>
              <X className="size-3" /> Clear
            </button>
          )}
        </SearchFilters>
      </section>

      {load.status === "error" ? (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          {load.message}
          <button type="button" className="btn-secondary" onClick={() => {
            setLoad({ status: "loading", message: "" });
            setRetry((value) => value + 1);
          }}>Retry</button>
        </div>
      ) : load.status === "ready" ? (
        <PipelineBoard
          label="Deals by stage"
          itemLabel="deal"
          addLabel="deal"
          stages={ordered.filter(({ id }) => stageFilter === "all" || stageFilter === id)}
          items={deals}
          onMove={(deal, stage) => void changeStage(deal, stage)}
          canMove={(deal) => !moving.includes(deal.id)}
          addAction={(stage) => stage === "won" || stage === "lost" ? undefined : () => setCreating(stage)}
          emptyText={query ? "No matches" : undefined}
          renderCard={(deal, draggable) => {
            const company = deal.company?.trim();
            const dealDetails = deal.details?.deal;
            const contact = dealDetails ? dealDetails.contactName : company ? deal.name : undefined;
            const isMoving = moving.includes(deal.id);
            return (
              <div className="relative">
                <PipelineCard
                  title={dealTitle(deal)}
                  subtitle={[dealDetails ? company : undefined, contact].filter(Boolean).join(" / ")}
                  icon={<span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint/55 text-forest"><Building2 className="size-4" /></span>}
                  value={deal.value}
                  probability={deal.probability}
                  closeAt={deal.actualCloseAt ?? deal.expectedCloseAt}
                  closed={deal.stage === "won" && Boolean(deal.actualCloseAt)}
                  footer={(
                    <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                      <span className="flex items-center gap-1.5">
                        <UserRound aria-hidden="true" className="size-3.5 shrink-0" /> {ownerName(deal)}
                      </span>
                      {isMoving && <span role="status">Moving...</span>}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={deal.href} draggable={false} prefetch={false} aria-label={`View details for deal: ${dealTitle(deal)}`}
                        className="text-xs font-semibold text-forest hover:underline after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2">
                        View details
                      </Link>
                      <DealActions deal={deal} disabled={isMoving}
                        onEdited={updated => setRecords(rows => rows.map(row => row.id === deal.id ? pipelineDeal(updated) : row))}
                        onDeleted={() => setRecords(rows => rows.filter(row => row.id !== deal.id))} />
                    </div>
                  </>
                  )}
                  draggable={draggable}
                />
              </div>
            );
          }}
        />
      ) : <p role="status" className="text-sm text-muted">Loading deals...</p>}
    </div>
  );
}
