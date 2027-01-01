"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import {
  RecommendationRail,
  RecommendedProduct,
} from "@/components/RecommendationRail";
import { useRecentlyViewed } from "@/hooks/useRecentlyViewed";
import { useCartProductIds } from "@/hooks/useCartProductIds";
import { getOrCreateSessionId } from "@/hooks/useTrackEvent";

export function HomeRecommendations() {
  const [pickedForYou, setPickedForYou] = useState<RecommendedProduct[]>([]);
  const [trending, setTrending] = useState<RecommendedProduct[]>([]);
  const [newArrivals, setNewArrivals] = useState<RecommendedProduct[]>([]);
  const [loading, setLoading] = useState(true);

  const recentlyViewed = useRecentlyViewed();
  const cartProductIds = useCartProductIds();
  const excludeQuery = cartProductIds.length > 0 ? cartProductIds.join(",") : "";

  useEffect(() => {
    let ignore = false;
    const sessionId = getOrCreateSessionId();
    const params = new URLSearchParams({ limit: "4" });
    if (sessionId) params.set("session_id", sessionId);
    if (excludeQuery) params.set("exclude", excludeQuery);

    Promise.all([
      apiFetch<{ items: RecommendedProduct[] }>(
        `/api/v1/recommendations/home?${params.toString()}`
      ).catch(() => ({ items: [] })),
      apiFetch<{ items: RecommendedProduct[] }>(
        "/api/v1/recommendations/trending?limit=4"
      ).catch(() => ({ items: [] })),
      apiFetch<{ items: RecommendedProduct[] }>(
        "/api/v1/recommendations/new-arrivals?limit=4"
      ).catch(() => ({ items: [] })),
    ])
      .then(([homeRes, trendRes, newRes]) => {
        if (!ignore) {
          setPickedForYou(homeRes.items);
          setTrending(trendRes.items);
          setNewArrivals(newRes.items);
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [excludeQuery]);

  // Also filter Trending & New Arrivals client-side against cart IDs
  const cartIdSet = new Set(cartProductIds);
  const filteredTrending = trending.filter((p) => !cartIdSet.has(p.id));
  const filteredNewArrivals = newArrivals.filter((p) => !cartIdSet.has(p.id));
  const filteredRecentlyViewed = recentlyViewed.filter((p) => !cartIdSet.has(p.id));

  return (
    <>
      <RecommendationRail
        eyebrow="Personalized"
        title="Picked for You"
        items={pickedForYou}
        loading={loading}
      />
      <RecommendationRail
        eyebrow="Velocity"
        title="Trending Now"
        items={filteredTrending}
        loading={loading}
      />
      <RecommendationRail
        eyebrow="Latest Drop"
        title="New Arrivals"
        items={filteredNewArrivals}
        loading={loading}
      />
      <RecommendationRail
        eyebrow="Your History"
        title="Recently Viewed"
        items={filteredRecentlyViewed.slice(0, 4)}
      />
    </>
  );
}