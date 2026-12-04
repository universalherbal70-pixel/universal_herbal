"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

// A Suspense boundary can hydrate after the CRM session request has completed.
export function useHasHydrated() {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
