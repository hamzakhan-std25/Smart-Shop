"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shirt,
  SlidersHorizontal,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  RecommendationRail,
  RecommendedProduct,
} from "@/components/RecommendationRail";

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface ProductItem {
  id: string;
  title: string;
  slug: string;
  min_price: string | null;
  in_stock: boolean;
  primary_image: string | null;
  hover_image: string | null;
}

interface PaginatedResponse {
  items: ProductItem[];
  total: number;
  page: number;
  pages: number;
}

function CatalogSkeleton() {
  return (
    <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, idx) => (
        <div key={idx} className="animate-pulse border border-[#E5E7EB] bg-[#FFFFFF]">
          <div className="aspect-[3/4] w-full bg-[#F1F3F5]" />
          <div className="space-y-2 p-3.5">
            <div className="h-4 w-4/5 bg-[#F1F3F5]" />
            <div className="h-3.5 w-1/3 bg-[#F1F3F5]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CatalogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const category = searchParams.get("category") || "";
  const sort = searchParams.get("sort") || "newest";
  const inStock = searchParams.get("in_stock") === "true";
  const page = Number(searchParams.get("page") || "1");

  const [categories, setCategories] = useState<Category[]>([]);
  const [data, setData] = useState<PaginatedResponse>({ items: [], total: 0, page: 1, pages: 1 });
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);

  const [trending, setTrending] = useState<RecommendedProduct[]>([]);
  const [newArrivals, setNewArrivals] = useState<RecommendedProduct[]>([]);
  const [recsLoading, setRecsLoading] = useState(true);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (sort) params.set("sort", sort);
    if (inStock) params.set("in_stock", "true");
    params.set("page", String(page));
    return params.toString();
  }, [category, sort, inStock, page]);

  const loading = loadedQuery !== queryString;
  const hasActiveFilters = Boolean(category || inStock || sort !== "newest");
  const activeCategory = categories.find((c) => c.slug === category);
  const activeCategoryName = activeCategory?.name;
  const activeCategoryId = activeCategory?.id;

  useEffect(() => {
    apiFetch<Category[]>("/api/v1/categories").then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    let ignore = false;

    apiFetch<PaginatedResponse>(`/api/v1/products?${queryString}`)
      .then((res) => {
        if (!ignore) {
          setData(res);
          setLoadedQuery(queryString);
        }
      })
      .catch(() => {
        if (!ignore) setLoadedQuery(queryString);
      });

    return () => {
      ignore = true;
    };
  }, [queryString]);

  // Fetch category-scoped Trending Now & New Arrivals rails
  useEffect(() => {
    let ignore = false;
    setRecsLoading(true);

    const catParam = activeCategoryId ? `&category_id=${encodeURIComponent(activeCategoryId)}` : "";

    Promise.all([
      apiFetch<{ items: RecommendedProduct[] }>(
        `/api/v1/recommendations/trending?limit=4${catParam}`
      ).catch(() => ({ items: [] })),
      apiFetch<{ items: RecommendedProduct[] }>(
        `/api/v1/recommendations/new-arrivals?limit=4${catParam}`
      ).catch(() => ({ items: [] })),
    ])
      .then(([trendRes, newRes]) => {
        if (!ignore) {
          setTrending(trendRes.items);
          setNewArrivals(newRes.items);
        }
      })
      .finally(() => {
        if (!ignore) setRecsLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [activeCategoryId]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.set("page", "1");
    router.push(`/products?${next.toString()}`);
  };

  const resetFilters = () => {
    router.push("/products");
  };

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] text-[#111315]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E7EB] pb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF5500]">
              {activeCategoryName ? "Collection" : "Full Lineup"}
            </p>
            <h1 className="mt-1 flex items-baseline gap-2.5 text-2xl font-extrabold uppercase tracking-[-0.03em] text-[#111315] sm:text-3xl">
              <span>{activeCategoryName || "All Products"}</span>
              <span className="text-sm font-bold tabular-nums text-[#5C6470]">
                ({data.total})
              </span>
            </h1>
          </div>

          {/* Sort & In-Stock Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => updateParam("in_stock", inStock ? "" : "true")}
              className={`inline-flex items-center gap-2 border px-3 py-2 text-[11px] font-bold uppercase tracking-[0.08em] transition-colors duration-200 ${
                inStock
                  ? "border-[#111315] bg-[#111315] text-[#C6FF00]"
                  : "border-[#D8DCE2] bg-[#FFFFFF] text-[#111315] hover:border-[#111315]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  inStock ? "bg-[#C6FF00]" : "bg-[#5C6470]/40"
                }`}
              />
              In Stock Only
            </button>

            <div className="relative flex items-center border border-[#D8DCE2] bg-[#FFFFFF] px-3 py-2">
              <SlidersHorizontal className="mr-2 h-3.5 w-3.5 shrink-0 text-[#5C6470]" />
              <select
                value={sort}
                aria-label="Sort products"
                onChange={(e) => updateParam("sort", e.target.value)}
                className="bg-transparent text-[11px] font-bold uppercase tracking-[0.08em] text-[#111315] outline-none"
              >
                <option value="newest">Newest</option>
                <option value="price_asc">Price: Low → High</option>
                <option value="price_desc">Price: High → Low</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 border border-transparent px-2.5 py-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#FF5500] transition-colors hover:border-[#FF5500]/30 hover:bg-[#FF5500]/10"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Scrollable Category Filter Pills */}
        {categories.length > 0 && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => updateParam("category", "")}
              className={`shrink-0 border px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] transition-colors duration-200 ${
                !category
                  ? "border-[#111315] bg-[#111315] text-[#FFFFFF]"
                  : "border-[#D8DCE2] bg-[#FFFFFF] text-[#5C6470] hover:border-[#111315] hover:text-[#111315]"
              }`}
            >
              All
            </button>
            {categories.map((c) => {
              const active = category === c.slug;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => updateParam("category", c.slug)}
                  className={`shrink-0 border px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] transition-colors duration-200 ${
                    active
                      ? "border-[#111315] bg-[#111315] text-[#FFFFFF]"
                      : "border-[#D8DCE2] bg-[#FFFFFF] text-[#5C6470] hover:border-[#111315] hover:text-[#111315]"
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Product Grid */}
        {loading ? (
          <CatalogSkeleton />
        ) : data.items.length === 0 ? (
          <div className="mt-8 border border-[#E5E7EB] bg-[#FFFFFF] px-6 py-16 text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-[#111315]">
              No matching gear found
            </p>
            <p className="mt-1 text-xs text-[#5C6470]">
              Try clearing a filter or viewing the full lineup.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 inline-flex items-center gap-1.5 bg-[#111315] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors hover:bg-[#FF5500]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
            {data.items.map((p) => (
              <Link
                key={p.id}
                href={`/products/${p.slug}`}
                className="group flex flex-col border border-[#E5E7EB] bg-[#FFFFFF] transition-colors duration-200 hover:border-[#111315]"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F1F3F5]">
                  {p.primary_image ? (
                    <>
                      <img
                        src={p.primary_image}
                        alt={p.title}
                        className={`h-full w-full object-cover transition-all duration-500 ${
                          p.hover_image
                            ? "group-hover:opacity-0"
                            : "group-hover:scale-105"
                        }`}
                      />
                      {p.hover_image && (
                        <img
                          src={p.hover_image}
                          alt={`${p.title} alternate view`}
                          className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                        />
                      )}
                    </>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[#5C6470]/40">
                      <Shirt className="h-8 w-8" />
                      <span className="text-[10px] font-bold uppercase tracking-widest">
                        Image Pending
                      </span>
                    </div>
                  )}

                  <span
                    className={`absolute left-2.5 top-2.5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] ${
                      p.in_stock
                        ? "bg-[#111315]/90 text-[#FFFFFF]"
                        : "bg-[#FF5500] text-[#FFFFFF]"
                    }`}
                  >
                    {p.in_stock ? "In Stock" : "Sold Out"}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <h2 className="line-clamp-2 text-sm font-bold leading-snug tracking-tight text-[#111315] group-hover:underline">
                    {p.title}
                  </h2>
                  <div className="mt-2 flex items-center justify-between border-t border-[#F1F3F5] pt-2">
                    <p className="text-sm font-extrabold tabular-nums text-[#111315]">
                      {p.min_price ? `$${Number(p.min_price).toFixed(2)}` : "Unavailable"}
                    </p>
                    <ArrowUpRight className="h-4 w-4 text-[#5C6470] transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#FF5500]" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Pagination */}
        {data.pages > 1 && (
          <nav
            aria-label="Pagination"
            className="mt-12 flex items-center justify-center gap-1.5"
          >
            <button
              type="button"
              disabled={data.page <= 1}
              onClick={() => updateParam("page", String(data.page - 1))}
              className="inline-flex h-9 items-center gap-1 border border-[#D8DCE2] bg-[#FFFFFF] px-3 text-[11px] font-bold uppercase tracking-wider text-[#111315] transition-colors hover:border-[#111315] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>

            {Array.from({ length: data.pages }, (_, idx) => idx + 1).map((pNum) => (
              <button
                key={pNum}
                type="button"
                aria-current={pNum === data.page ? "page" : undefined}
                onClick={() => updateParam("page", String(pNum))}
                className={`h-9 min-w-[36px] border px-2.5 text-xs font-bold tabular-nums transition-colors ${
                  pNum === data.page
                    ? "border-[#111315] bg-[#111315] text-[#FFFFFF]"
                    : "border-[#D8DCE2] bg-[#FFFFFF] text-[#111315] hover:border-[#111315]"
                }`}
              >
                {pNum}
              </button>
            ))}

            <button
              type="button"
              disabled={data.page >= data.pages}
              onClick={() => updateParam("page", String(data.page + 1))}
              className="inline-flex h-9 items-center gap-1 border border-[#D8DCE2] bg-[#FFFFFF] px-3 text-[11px] font-bold uppercase tracking-wider text-[#111315] transition-colors hover:border-[#111315] disabled:cursor-not-allowed disabled:opacity-35"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </nav>
        )}

        {/* Phase 5 Category-Scoped Recommendation Rails */}
        <RecommendationRail
          eyebrow={activeCategoryName ? `Top in ${activeCategoryName}` : "Velocity"}
          title="Trending Now"
          items={trending}
          loading={recsLoading}
        />
        <RecommendationRail
          eyebrow={activeCategoryName ? `New in ${activeCategoryName}` : "Latest Drop"}
          title="New Arrivals"
          items={newArrivals}
          loading={recsLoading}
        />
      </div>
    </main>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] px-4 py-10">
          <div className="mx-auto max-w-6xl">
            <CatalogSkeleton />
          </div>
        </div>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}