"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, Shirt, Sparkles, X } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface SearchResult {
  id: string;
  title: string;
  slug: string;
  min_price: string | null;
  in_stock: boolean;
  primary_image: string | null;
}

const QUICK_SEARCH_TERMS = ["Shell Jacket", "Heavyweight Hoodie", "Cotton Tee"];

export function SearchBar() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await apiFetch<SearchResult[]>(
          `/api/v1/products/search?q=${encodeURIComponent(trimmed)}&limit=6`
        );
        setResults(data);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const showQuickSuggestions = open && query.trim().length < 2;
  const showResults = open && query.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <div className="group flex items-center rounded-none border border-[#D8DCE2] bg-[#F8F9FA] px-3 py-2 text-[#111315] transition-all duration-300 focus-within:border-[#111315] focus-within:bg-[#FFFFFF] focus-within:ring-1 focus-within:ring-[#111315]">
        <Search className="h-4 w-4 shrink-0 text-[#5C6470] transition-colors duration-300 group-focus-within:text-[#FF5500]" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder="Search gear, fabrics, fits..."
          aria-label="Search products"
          className="ml-2.5 w-full bg-transparent text-sm text-[#111315] placeholder:text-[#5C6470]/70 outline-none"
        />

        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setResults([]);
              setOpen(false);
            }}
            className="ml-1.5 rounded-full p-0.5 text-[#5C6470] transition-colors hover:bg-[#F1F3F5] hover:text-[#111315]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="ml-1.5 hidden shrink-0 items-center gap-1 rounded bg-[#F1F3F5] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#5C6470] sm:inline-flex">
            <Sparkles className="h-2.5 w-2.5 text-[#FF5500]" />
            AI
          </span>
        )}
      </div>

      {showQuickSuggestions && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1.5 border border-[#E5E7EB] bg-[#FFFFFF] p-3 text-[#111315] shadow-xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]">
            Popular Gear
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK_SEARCH_TERMS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-1 text-xs font-medium text-[#111315] transition-colors duration-200 hover:border-[#111315] hover:bg-[#111315] hover:text-[#FFFFFF]"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}

      {showResults && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden border border-[#E5E7EB] bg-[#FFFFFF] text-[#111315] shadow-xl">
          <div className="flex items-center justify-between border-b border-[#F1F3F5] bg-[#F8F9FA] px-3 py-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]">
              {loading ? "Matching Catalog..." : `${results.length} Result${results.length === 1 ? "" : "s"}`}
            </span>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[#5C6470]">
              Hybrid Search
            </span>
          </div>

          {loading ? (
            <div className="divide-y divide-[#F1F3F5]">
              {[0, 1, 2].map((skeleton) => (
                <div key={skeleton} className="flex items-center gap-3 p-2.5">
                  <div className="aspect-[3/4] w-10 shrink-0 animate-pulse bg-[#F1F3F5]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-3/4 animate-pulse bg-[#F1F3F5]" />
                    <div className="h-3 w-1/3 animate-pulse bg-[#F1F3F5]" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="p-5 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#111315]">
                No gear matched &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[#5C6470]">
                Try a fabric, fit, or category like &ldquo;windproof shell&rdquo;.
              </p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-[#F1F3F5] overflow-y-auto">
              {results.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/products/${item.slug}`}
                    onClick={() => setOpen(false)}
                    className="group/item flex items-center gap-3 p-2.5 transition-colors duration-200 hover:bg-[#F8F9FA]"
                  >
                    <div className="aspect-[3/4] w-10 shrink-0 overflow-hidden bg-[#F1F3F5]">
                      {item.primary_image ? (
                        <img
                          src={item.primary_image}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover/item:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#5C6470]/50">
                          <Shirt className="h-4 w-4" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold tracking-tight text-[#111315]">
                        {item.title}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="text-xs font-medium tabular-nums text-[#5C6470]">
                          {item.min_price ? `$${Number(item.min_price).toFixed(2)}` : "Unavailable"}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            item.in_stock ? "text-[#111315]" : "text-[#FF5500]"
                          }`}
                        >
                          {item.in_stock ? "In Stock" : "Sold Out"}
                        </span>
                      </div>
                    </div>

                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#5C6470] opacity-0 transition-all duration-200 group-hover/item:translate-x-0.5 group-hover/item:-translate-y-0.5 group-hover/item:text-[#111315] group-hover/item:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {!loading && results.length > 0 && (
            <Link
              href={`/products`}
              onClick={() => setOpen(false)}
              className="flex items-center justify-between border-t border-[#F1F3F5] bg-[#F8F9FA] px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#111315] transition-colors hover:bg-[#111315] hover:text-[#FFFFFF]"
            >
              <span>View Full Collection</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}