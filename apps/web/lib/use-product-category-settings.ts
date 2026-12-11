"use client";

import { useEffect, useState } from "react";
import { productCategories } from "@herbal/config";
import { isChemicalCategory, isProductCategory } from "@herbal/types";
import { listProductCategorySettings, type ProductCategorySetting } from "@/lib/api";

export function useProductCategorySettings() {
  const [settings, setSettings] = useState<ProductCategorySetting[]>([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listProductCategorySettings(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setSettings(data); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load product categories.");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  return {
    settings,
    availableCategories: [
      ...productCategories.flatMap((item) => {
        const setting = settings.find(({ id }) => id === item.id);
        return setting?.archived ? [] : [{ id: item.id, label: setting?.label ?? item.label }];
      }),
      ...settings.flatMap(({ id, label, archived }) => !archived && label && isProductCategory(id) && isChemicalCategory(id)
        && !productCategories.some((item) => item.id === id) ? [{ id, label }] : []),
    ],
    error,
    retry: () => { setError(""); setAttempt((value) => value + 1); },
    saved: (setting: ProductCategorySetting) => setSettings((current) => [...current.filter(({ id }) => id !== setting.id), setting]),
  };
}
