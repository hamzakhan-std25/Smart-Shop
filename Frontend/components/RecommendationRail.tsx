"use client";

import Link from "next/link";
import { ArrowUpRight, Shirt } from "lucide-react";

export interface RecommendedProduct {
  id: string;
  title: string;
  slug: string;
  category?: string;
  min_price: number | null;
  in_stock: boolean;
  primary_image: string | null;
  reason?: string;
}

const REASON_LABELS: Record<string, string> = {
  similar_style: "Similar style",
  trending: "Trending",
  new_arrival: "New arrival",
  based_on_history: "Picked for you",
  frequently_bought_together: "Bought together",
  cross_sell: "Complete the kit",
};

interface RecommendationRailProps {
  title: string;
  eyebrow?: string;
  items: RecommendedProduct[];
  loading?: boolean;
  compact?: boolean;
}

export function RecommendationRail({
  title,
  eyebrow,
  items,
  loading = false,
  compact = false,
}: RecommendationRailProps) {
  if (!loading && items.length === 0) return null;

  return (
    <section className={compact ? "mt-6" : "mt-12"}>
      <div className="flex items-end justify-between border-b border-[#E5E7EB] pb-3">
        <div>
          {eyebrow && (
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF5500]">
              {eyebrow}
            </p>
          )}
          <h2
            className={`font-extrabold uppercase tracking-[-0.03em] text-[#111315] ${
              compact ? "text-xs tracking-[0.1em]" : "mt-1 text-xl sm:text-2xl"
            }`}
          >
            {title}
          </h2>
        </div>
        {!compact && !loading && (
          <span className="text-[10px] font-bold uppercase tracking-wider tabular-nums text-[#5C6470]">
            {items.length} Items
          </span>
        )}
      </div>

      {loading ? (
        <div
          className={`mt-4 grid gap-4 ${
            compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"
          }`}
        >
          {Array.from({ length: compact ? 2 : 4 }).map((_, i) => (
            <div key={i} className="animate-pulse border border-[#E5E7EB] bg-[#FFFFFF]">
              <div className="aspect-[3/4] w-full bg-[#F1F3F5]" />
              <div className="space-y-2 p-3">
                <div className="h-3.5 w-3/4 bg-[#F1F3F5]" />
                <div className="h-3 w-1/3 bg-[#F1F3F5]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`mt-4 grid gap-3 sm:gap-4 ${
            compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
          }`}
        >
          {items.map((p) => {
            const badge = p.reason ? REASON_LABELS[p.reason] : null;
            return (
              <Link
                key={p.id}
                href={`/products/${p.slug}`}
                className="group flex flex-col border border-[#E5E7EB] bg-[#FFFFFF] transition-colors duration-200 hover:border-[#111315]"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F1F3F5]">
                  {p.primary_image ? (
                    <img
                      src={p.primary_image}
                      alt={p.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#5C6470]/40">
                      <Shirt className="h-7 w-7" />
                    </div>
                  )}

                  {badge && (
                    <span className="absolute left-2 top-2 bg-[#111315]/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#FFFFFF]">
                      {badge}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-3">
                  <h3 className="line-clamp-2 text-xs font-bold leading-snug tracking-tight text-[#111315] group-hover:underline sm:text-sm">
                    {p.title}
                  </h3>
                  <div className="mt-2 flex items-center justify-between border-t border-[#F1F3F5] pt-2">
                    <span className="text-xs font-extrabold tabular-nums text-[#111315] sm:text-sm">
                      {p.min_price !== null ? `$${Number(p.min_price).toFixed(2)}` : "Unavailable"}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#5C6470] transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF5500]" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}