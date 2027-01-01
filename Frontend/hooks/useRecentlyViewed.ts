"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

export interface RecentlyViewedItem {
  id: string;
  slug: string;
  title: string;
  min_price: number | null;
  primary_image: string | null;
  in_stock: boolean;
}

const STORAGE_KEY = "smartshop_recently_viewed";
const MAX_ITEMS = 10;

export function recordRecentlyViewed(item: RecentlyViewedItem) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const existing: RecentlyViewedItem[] = raw ? JSON.parse(raw) : [];
    const filtered = existing.filter((i) => i.id !== item.id);
    const next = [item, ...filtered].slice(0, MAX_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function useRecentlyViewed(excludeId?: string) {
  const [items, setItems] = useState<RecentlyViewedItem[]>([]);

  const loadAndRevalidate = useCallback(async () => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const stored: RecentlyViewedItem[] = raw ? JSON.parse(raw) : [];
      const initial = excludeId ? stored.filter((i) => i.id !== excludeId) : stored;
      setItems(initial);

      if (initial.length === 0) return;

      // Silently revalidate live price and stock in the background
      const checked = await Promise.all(
        initial.slice(0, 8).map(async (item) => {
          try {
            const detail = await apiFetch<{
              variants: { price: string; stock_quantity: number; image_url: string | null }[];
            }>(`/api/v1/products/${item.slug}`);
            const inStockVariants = detail.variants.filter((v) => v.stock_quantity > 0);
            if (inStockVariants.length === 0) return null; // drop sold-out items
            const minPrice = Math.min(...inStockVariants.map((v) => Number(v.price)));
            return {
              ...item,
              min_price: minPrice,
              in_stock: true,
              primary_image: inStockVariants[0].image_url ?? item.primary_image,
            };
          } catch {
            return null; // drop items that fail to fetch
          }
        })
      );

      setItems(checked.filter(Boolean) as RecentlyViewedItem[]);
    } catch {
      setItems([]);
    }
  }, [excludeId]);

  useEffect(() => {
    loadAndRevalidate();
  }, [loadAndRevalidate]);

  return items;
}