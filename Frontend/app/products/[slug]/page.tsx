"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  RefreshCw,
  Ruler,
  ShieldCheck,
  Shirt,
  Truck,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useCart } from "@/context/CartContext";
import { useTrackEvent } from "@/hooks/useTrackEvent";
import {
  RecommendationRail,
  RecommendedProduct
} from "@/components/RecommendationRail";
import { recordRecentlyViewed, useRecentlyViewed } from "@/hooks/useRecentlyViewed";
import { useCartProductIds } from "@/hooks/useCartProductIds";

interface Variant {
  id: string;
  sku: string;
  size: string;
  color: string;
  price: string;
  stock_quantity: number;
  image_url: string | null;
}

interface ProductDetail {
  id: string;
  title: string;
  slug: string;
  description: string;
  variants: Variant[];
}

const SIZE_GUIDE_ROWS = [
  { size: "S", chest: '36–38"', length: '26.5"', fit: "Athletic" },
  { size: "M", chest: '39–41"', length: '27.5"', fit: "Athletic" },
  { size: "L", chest: '42–44"', length: '28.5"', fit: "Athletic" },
  { size: "XL", chest: '45–47"', length: '29.5"', fit: "Athletic" },
];

export default function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { addItem } = useCart();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [similar, setSimilar] = useState<RecommendedProduct[]>([]);
  const [together, setTogether] = useState<RecommendedProduct[]>([]);
  const recentlyViewed = useRecentlyViewed(product?.id);
  const { track } = useTrackEvent();
  const cartProductIds = useCartProductIds();
  const excludeQuery = cartProductIds.length > 0 ? cartProductIds.join(",") : "";


  // Load product details & record view once per slug
  useEffect(() => {
    let ignore = false;

    apiFetch<ProductDetail>(`/api/v1/products/${slug}`).then((data) => {
      if (ignore) return;

      recordRecentlyViewed({
        id: data.id,
        slug: data.slug,
        title: data.title,
        min_price: data.variants[0] ? Number(data.variants[0].price) : null,
        primary_image: data.variants[0]?.image_url ?? null,
        in_stock: data.variants.some((v) => v.stock_quantity > 0),
      });

      setProduct(data);
      if (data.variants.length > 0) {
        setSelectedColor(data.variants[0].color);
        setSelectedSize(data.variants[0].size);
      }

      track(data.id, "view", 1500);
    });

    return () => {
      ignore = true;
    };
  }, [slug, track]);


  // Load Similar & Frequently Bought Together with live cart exclusions
  useEffect(() => {
    if (!product?.id) return;
    let ignore = false;

    const excludeParam = excludeQuery
      ? `&exclude=${encodeURIComponent(excludeQuery)}`
      : "";

    Promise.all([
      apiFetch<{ items: RecommendedProduct[] }>(
        `/api/v1/recommendations/product/${product.id}/similar?limit=4${excludeParam}`
      ).catch(() => ({ items: [] })),
      apiFetch<{ items: RecommendedProduct[] }>(
        `/api/v1/recommendations/product/${product.id}/together?limit=4${excludeParam}`
      ).catch(() => ({ items: [] })),
    ]).then(([simRes, togRes]) => {
      if (!ignore) {
        setSimilar(simRes.items);
        setTogether(togRes.items);
      }
    });

    return () => {
      ignore = true;
    };
  }, [product?.id, excludeQuery]);


  const colors = useMemo(
    () => (product ? Array.from(new Set(product.variants.map((v) => v.color))) : []),
    [product]
  );

  const sizes = useMemo(
    () => (product ? Array.from(new Set(product.variants.map((v) => v.size))) : []),
    [product]
  );

  const colorImages = useMemo(() => {
    if (!product) return [];
    const seen = new Set<string>();
    const list: { color: string; url: string }[] = [];
    for (const v of product.variants) {
      if (v.image_url && !seen.has(v.image_url)) {
        seen.add(v.image_url);
        list.push({ color: v.color, url: v.image_url });
      }
    }
    return list;
  }, [product]);

  if (!product) {
    return (
      <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] px-4 py-10">
        <div className="mx-auto grid max-w-5xl animate-pulse gap-10 md:grid-cols-2">
          <div className="aspect-[3/4] w-full bg-[#E5E7EB]" />
          <div className="space-y-4 py-2">
            <div className="h-4 w-24 bg-[#E5E7EB]" />
            <div className="h-8 w-3/4 bg-[#E5E7EB]" />
            <div className="h-6 w-28 bg-[#E5E7EB]" />
            <div className="h-24 w-full bg-[#E5E7EB]" />
            <div className="h-12 w-full bg-[#E5E7EB]" />
          </div>
        </div>
      </main>
    );
  }

  const activeVariant =
    product.variants.find((v) => v.color === selectedColor && v.size === selectedSize) ||
    product.variants.find((v) => v.color === selectedColor) ||
    product.variants[0];

  const activeImage =
    activeVariant?.image_url ||
    product.variants.find((v) => v.color === selectedColor && v.image_url)?.image_url ||
    colorImages[0]?.url ||
    null;

  const isInStock = Boolean(activeVariant && activeVariant.stock_quantity > 0);
  const isLowStock = Boolean(
    activeVariant && activeVariant.stock_quantity > 0 && activeVariant.stock_quantity <= 5
  );

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    const sameSizeVariant = product.variants.find(
      (v) => v.color === color && v.size === selectedSize && v.stock_quantity > 0
    );
    if (!sameSizeVariant) {
      const firstAvailable =
        product.variants.find((v) => v.color === color && v.stock_quantity > 0) ||
        product.variants.find((v) => v.color === color);
      if (firstAvailable) setSelectedSize(firstAvailable.size);
    }
  };

  const handleAdd = async () => {
    if (!activeVariant || activeVariant.stock_quantity <= 0 || adding) return;
    setAdding(true);
    try {
      await addItem({
        variant_id: activeVariant.id,
        product_title: product.title,
        product_slug: product.slug,
        size: activeVariant.size,
        color: activeVariant.color,
        unit_price: Number(activeVariant.price),
        quantity: 1,
        available_stock: activeVariant.stock_quantity,
        image_url: activeVariant.image_url,
      });
      track(product.id, "cart_add");
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 1800);
    } finally {
      setAdding(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] pb-24 text-[#111315] md:pb-12">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        {/* Breadcrumb */}
        <div className="mb-6 flex items-center justify-between border-b border-[#E5E7EB] pb-4">
          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C6470] transition-colors hover:text-[#111315]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Collection
          </Link>
          {activeVariant?.sku && (
            <code className="text-[10px] font-semibold uppercase tracking-wider tabular-nums text-[#5C6470]">
              SKU: {activeVariant.sku}
            </code>
          )}
        </div>

        <div className="grid gap-10 md:grid-cols-12">
          {/* Left: 3:4 Portrait Media & Thumbnail Strip */}
          <div className="md:col-span-6 lg:col-span-7">
            <div className="relative aspect-[3/4] w-full overflow-hidden border border-[#E5E7EB] bg-[#F1F3F5]">
              {activeImage ? (
                <img
                  src={activeImage}
                  alt={`${product.title} — ${selectedColor}`}
                  className="h-full w-full object-cover transition-all duration-300"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#5C6470]/40">
                  <Shirt className="h-12 w-12" />
                  <span className="text-xs font-bold uppercase tracking-widest">
                    Image Pending
                  </span>
                </div>
              )}

              <span
                className={`absolute left-3 top-3 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${!isInStock
                  ? "bg-[#FF5500] text-[#FFFFFF]"
                  : isLowStock
                    ? "bg-[#FF5500] text-[#FFFFFF]"
                    : "bg-[#111315]/90 text-[#C6FF00]"
                  }`}
              >
                {!isInStock
                  ? "Out of Stock"
                  : isLowStock
                    ? `Only ${activeVariant.stock_quantity} Left`
                    : "In Stock"}
              </span>
            </div>

            {colorImages.length > 1 && (
              <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
                {colorImages.map((img) => {
                  const isActive = activeImage === img.url;
                  return (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => handleColorSelect(img.color)}
                      className={`aspect-[3/4] w-16 shrink-0 overflow-hidden border bg-[#F1F3F5] transition-all duration-200 ${isActive
                        ? "border-[#111315] ring-1 ring-[#111315]"
                        : "border-[#E5E7EB] opacity-70 hover:opacity-100"
                        }`}
                    >
                      <img
                        src={img.url}
                        alt={img.color}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Specs, Variant Selectors & Conversion CTA */}
          <div className="md:col-span-6 lg:col-span-5">
            <div className="border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-xs sm:p-7">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF5500]">
                Technical Apparel
              </p>
              <h1 className="mt-1.5 text-2xl font-extrabold uppercase leading-tight tracking-[-0.03em] text-[#111315] sm:text-3xl">
                {product.title}
              </h1>

              <div className="mt-3 flex items-baseline justify-between border-b border-[#F1F3F5] pb-4">
                <p className="text-2xl font-extrabold tabular-nums text-[#111315]">
                  ${Number(activeVariant?.price || 0).toFixed(2)}
                </p>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6470]">
                  {isInStock ? "Ships Today" : "Restocking Soon"}
                </span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-[#5C6470]">
                {product.description}
              </p>

              {/* Color Selector */}
              <div className="mt-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]">
                  Color:{" "}
                  <span className="text-[#111315]">{selectedColor || "—"}</span>
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {colors.map((c) => {
                    const active = selectedColor === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleColorSelect(c)}
                        className={`border px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition-all duration-200 ${active
                          ? "border-[#111315] bg-[#111315] text-[#FFFFFF]"
                          : "border-[#D8DCE2] bg-[#F8F9FA] text-[#111315] hover:border-[#111315]"
                          }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Size Selector */}
              <div className="mt-6">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]">
                    Size:{" "}
                    <span className="text-[#111315]">{selectedSize || "—"}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowSizeGuide(true)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#111315] underline decoration-[#D8DCE2] underline-offset-4 transition-colors hover:text-[#FF5500] hover:decoration-[#FF5500]"
                  >
                    <Ruler className="h-3 w-3" />
                    Size Guide
                  </button>
                </div>

                <div className="mt-2.5 grid grid-cols-4 gap-2">
                  {sizes.map((s) => {
                    const combo = product.variants.find(
                      (v) => v.color === selectedColor && v.size === s
                    );
                    const comboInStock = Boolean(combo && combo.stock_quantity > 0);
                    const active = selectedSize === s;

                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={!comboInStock}
                        onClick={() => setSelectedSize(s)}
                        className={`border py-2.5 text-xs font-bold uppercase tracking-wider tabular-nums transition-all duration-200 ${!comboInStock
                          ? "cursor-not-allowed border-[#E5E7EB] bg-[#F8F9FA] text-[#9CA3AF] line-through"
                          : active
                            ? "border-[#111315] bg-[#111315] text-[#FFFFFF]"
                            : "border-[#D8DCE2] bg-[#F8F9FA] text-[#111315] hover:border-[#111315]"
                          }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary Add to Bag CTA */}
              <button
                type="button"
                onClick={handleAdd}
                disabled={!isInStock || adding}
                className="mt-7 flex w-full items-center justify-center gap-2 bg-[#111315] py-4 text-xs font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {justAdded ? (
                  <>
                    <Check className="h-4 w-4 text-[#C6FF00]" />
                    <span>Added to Bag</span>
                  </>
                ) : (
                  <span>
                    {!isInStock
                      ? "Out of Stock"
                      : adding
                        ? "Adding..."
                        : `Add to Bag — $${Number(activeVariant.price).toFixed(2)}`}
                  </span>
                )}
              </button>

              {/* Trust & Guarantee List */}
              <div className="mt-5 space-y-2.5 border-t border-[#F1F3F5] pt-5 text-[11px] text-[#5C6470]">
                <div className="flex items-center gap-2.5">
                  <Truck className="h-4 w-4 shrink-0 text-[#111315]" />
                  <span>Free express shipping on orders over $120.00</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <RefreshCw className="h-4 w-4 shrink-0 text-[#111315]" />
                  <span>Free 30-day size exchanges on unworn gear</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#111315]" />
                  <span>Real-time stock locking at checkout</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <RecommendationRail
          eyebrow="Complete the Kit"
          title="Frequently Bought Together"
          items={together}
        />
        <RecommendationRail
          eyebrow="Vector Match"
          title="Similar Items"
          items={similar}
        />
        <RecommendationRail
          eyebrow="Your History"
          title="Recently Viewed"
          items={recentlyViewed.slice(0, 4)}
        />

      </div>

      {/* Mobile Sticky Bottom Add-to-Bag Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-[#E5E7EB] bg-[#FFFFFF]/95 px-4 py-3 backdrop-blur-md md:hidden">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold uppercase tracking-tight text-[#111315]">
            {product.title}
          </p>
          <p className="text-xs font-extrabold tabular-nums text-[#5C6470]">
            ${Number(activeVariant?.price || 0).toFixed(2)} • {selectedSize}
          </p>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          disabled={!isInStock || adding}
          className="shrink-0 bg-[#111315] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors hover:bg-[#FF5500] disabled:opacity-45"
        >
          {justAdded ? "Added!" : isInStock ? "Add to Bag" : "Sold Out"}
        </button>
      </div>

      {/* Size Guide Modal */}
      {showSizeGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111315]/70 p-4 backdrop-blur-sm"
          onClick={() => setShowSizeGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Size Guide"
        >
          <div
            className="w-full max-w-md border border-[#E5E7EB] bg-[#FFFFFF] text-[#111315] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#F1F3F5] bg-[#F8F9FA] px-5 py-4">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.1em]">
                Size Guide (Inches)
              </h2>
              <button
                type="button"
                onClick={() => setShowSizeGuide(false)}
                aria-label="Close size guide"
                className="p-1 text-[#5C6470] hover:text-[#111315]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[10px] font-bold uppercase tracking-wider text-[#5C6470]">
                    <th className="py-2">Size</th>
                    <th className="py-2">Chest</th>
                    <th className="py-2">Length</th>
                    <th className="py-2">Fit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F3F5] tabular-nums">
                  {SIZE_GUIDE_ROWS.map((row) => (
                    <tr key={row.size}>
                      <td className="py-2.5 font-bold">{row.size}</td>
                      <td className="py-2.5 text-[#5C6470]">{row.chest}</td>
                      <td className="py-2.5 text-[#5C6470]">{row.length}</td>
                      <td className="py-2.5 text-[#5C6470]">{row.fit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}