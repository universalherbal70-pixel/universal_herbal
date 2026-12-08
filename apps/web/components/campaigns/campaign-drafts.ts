"use client";

import { useSyncExternalStore } from "react";

export const campaignPath = "/sales/campaigns";

export interface CampaignDraft {
  id: string;
  name: string;
  channel: string;
  goal: string;
  budget: string;
  owner: string;
  description: string;
  audience: string;
  content: string;
  schedule: string;
}

const storageKey = "sales-campaign-drafts";
const changeEvent = "sales-campaign-drafts-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(changeEvent, onChange);
  return () => window.removeEventListener(changeEvent, onChange);
}

function readSnapshot() {
  try {
    return sessionStorage.getItem(storageKey) ?? "[]";
  } catch {
    return "[]";
  }
}

function readDrafts(snapshot: string): CampaignDraft[] {
  try {
    const drafts: CampaignDraft[] = JSON.parse(snapshot);
    return Array.isArray(drafts) ? drafts : [];
  } catch {
    return [];
  }
}

export function useCampaignDrafts() {
  return readDrafts(useSyncExternalStore(subscribe, readSnapshot, () => "[]"));
}

export function saveCampaignDraft(draft: Omit<CampaignDraft, "id">) {
  const drafts = readDrafts(readSnapshot());
  sessionStorage.setItem(storageKey, JSON.stringify([{ ...draft, id: crypto.randomUUID() }, ...drafts]));
  window.dispatchEvent(new Event(changeEvent));
}
