import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
  Shirt,
  Sparkles,
  Truck,
} from "lucide-react";
import { HomeRecommendations } from "@/components/HomeRecommendations"; 

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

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
}

function FeaturedSkeleton() {
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[3/4] w-full bg-[#F1F3F5]" />
          <div className="mt-3 h-4 w-3/4 bg-[#F1F3F5]" />
          <div className="mt-1.5 h-3.5 w-1/3 bg-[#F1F3F5]" />
        </div>
      ))}
    </div>
  );
}

export default async function HomePage() {
  const [catRes, prodRes] = await Promise.all([
    fetch(`${API_URL}/api/v1/categories`, { cache: "no-store" }),
    fetch(`${API_URL}/api/v1/products?featured=true&limit=8`, { cache: "no-store" }),
  ]);

  const categories: Category[] = catRes.ok ? await catRes.json() : [];
  const featuredData = prodRes.ok ? await prodRes.json() : { items: [] };
  const products: ProductItem[] = featuredData.items;

  return (
    <main className="min-h-screen bg-[#F8F9FA] text-[#111315]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        {/* Hero Banner */}
        <section className="relative overflow-hidden border border-[#111315] bg-[#111315] px-6 py-12 text-[#FFFFFF] sm:px-12 sm:py-16">
          <div className="relative z-10 max-w-2xl">
            <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#C6FF00]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C6FF00]" />
              Performance Drop • AI-Curated
            </p>
            <h1 className="mt-4 text-3xl font-extrabold uppercase leading-[1.05] tracking-[-0.04em] sm:text-5xl">
              Technical Essentials Built for Every Condition
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#D1D5DB]">
              Engineered shells, heavyweight layers, and everyday staples with real-time stock,
              instant variant swaps, and Gemini-powered styling.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/products"
                className="inline-flex items-center gap-2 bg-[#FFFFFF] px-6 py-3 text-xs font-extrabold uppercase tracking-[0.12em] text-[#111315] transition-colors duration-200 hover:bg-[#FF5500] hover:text-[#FFFFFF]"
              >
                <span>Shop Collection</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/products?category=outerwear"
                className="inline-flex items-center gap-2 border border-[#3F444B] bg-transparent px-6 py-3 text-xs font-bold uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors duration-200 hover:border-[#C6FF00] hover:text-[#C6FF00]"
              >
                <span>Outerwear</span>
              </Link>
            </div>
          </div>

          {/* Subtle Technical Grid Accent */}
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full border border-[#FFFFFF]/5 sm:h-96 sm:w-96"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute bottom-0 right-0 hidden h-full w-1/3 border-l border-[#FFFFFF]/5 bg-gradient-to-l from-[#FFFFFF]/[0.03] to-transparent lg:block"
            aria-hidden="true"
          />
        </section>

        {/* Technical Trust Strip */}
        <section className="mt-4 grid grid-cols-2 divide-x divide-y divide-[#E5E7EB] border border-[#E5E7EB] bg-[#FFFFFF] sm:grid-cols-4 sm:divide-y-0">
          {[
            { icon: Truck, title: "Free Shipping $120+", desc: "Express tracked delivery" },
            { icon: RefreshCw, title: "30-Day Exchanges", desc: "Frictionless size swaps" },
            { icon: ShieldCheck, title: "Live Stock Lock", desc: "Atomic checkout safety" },
            { icon: Sparkles, title: "AI Stylist", desc: "Instant RAG gear advice" },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex items-start gap-3 p-4">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5500]" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#111315]">
                  {title}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5C6470]">{desc}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Shop by Category */}
        {categories.length > 0 && (
          <section className="mt-12">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#111315]">
                Shop by Category
              </h2>
              <span className="text-[10px] font-medium uppercase tracking-wider text-[#5C6470] tabular-nums">
                {categories.length} Categories
              </span>
            </div>
            <div className="mt-4 flex gap-2.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/products?category=${cat.slug}`}
                  className="shrink-0 border border-[#D8DCE2] bg-[#FFFFFF] px-4 py-2 text-xs font-bold uppercase tracking-[0.08em] text-[#111315] transition-colors duration-200 hover:border-[#111315] hover:bg-[#111315] hover:text-[#FFFFFF]"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Featured Pieces Grid */}
        <section className="mt-12">
          <div className="flex items-end justify-between border-b border-[#E5E7EB] pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF5500]">
                Curated Lineup
              </p>
              <h2 className="mt-1 text-xl font-extrabold uppercase tracking-[-0.03em] text-[#111315] sm:text-2xl">
                Featured Pieces
              </h2>
            </div>
            <Link
              href="/products"
              className="group inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.08em] text-[#111315] transition-colors hover:text-[#FF5500]"
            >
              <span>View All</span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          <Suspense fallback={<FeaturedSkeleton />}>
            {products.length === 0 ? (
              <div className="mt-6 border border-[#E5E7EB] bg-[#FFFFFF] p-12 text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-[#111315]">
                  No featured products yet
                </p>
                <p className="mt-1 text-xs text-[#5C6470]">
                  Run the database seed script or mark items as featured in Admin.
                </p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
                {products.map((p) => (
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
                      <h3 className="line-clamp-2 text-sm font-bold leading-snug tracking-tight text-[#111315] group-hover:underline">
                        {p.title}
                      </h3>
                      <div className="mt-2 flex items-center justify-between pt-2 border-t border-[#F1F3F5]">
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
          </Suspense>
        </section>


        {/* Phase 5 Recommendation Rails */}
        <HomeRecommendations />
      </div>
    </main>
  );
}