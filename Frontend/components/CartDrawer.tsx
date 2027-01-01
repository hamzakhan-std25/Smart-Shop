"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { apiFetch } from "@/lib/api";
import {
  RecommendationRail,
  RecommendedProduct,
} from "@/components/RecommendationRail";

const FREE_SHIPPING_THRESHOLD = 120;

export function CartDrawer() {
  const router = useRouter();
  const { items, subtotal, isDrawerOpen, closeDrawer, updateQuantity, removeItem } = useCart();
  const [validating, setValidating] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [crossSell, setCrossSell] = useState<RecommendedProduct[]>([]);
  const [recsLoading, setRecsLoading] = useState(false);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isDrawerOpen, closeDrawer]);

  // Fetch cross-sell recommendations when the drawer opens or cart contents change
  useEffect(() => {
    if (!isDrawerOpen || items.length === 0) {
      setCrossSell([]);
      return;
    }

    let ignore = false;
    setRecsLoading(true);

    const uniqueSlugs = Array.from(new Set(items.map((i) => i.product_slug)));

    Promise.all(
      uniqueSlugs.map((slug) =>
        apiFetch<{ id: string }>(`/api/v1/products/${slug}`)
          .then((p) => p.id)
          .catch(() => null)
      )
    )
      .then((resolvedIds) => {
        const productIds = resolvedIds.filter(Boolean) as string[];
        const query = productIds.length > 0 ? `?product_ids=${encodeURIComponent(productIds.join(","))}&limit=2` : "?limit=2";
        return apiFetch<{ items: RecommendedProduct[] }>(`/api/v1/recommendations/cart${query}`);
      })
      .then((res) => {
        if (!ignore) setCrossSell(res.items || []);
      })
      .catch(() => {
        if (!ignore) setCrossSell([]);
      })
      .finally(() => {
        if (!ignore) setRecsLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [isDrawerOpen, items]);

  if (!isDrawerOpen) return null;

  const totalCount = items.reduce((s, i) => s + i.quantity, 0);
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const shippingProgress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
  const unlockedFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;

  const handleCheckout = async () => {
    setValidating(true);
    setStockError(null);
    try {
      const res = await apiFetch<{ is_valid: boolean }>("/api/v1/cart/validate", {
        method: "POST",
        body: JSON.stringify({
          items: items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
        }),
      });
      if (!res.is_valid) {
        setStockError("Some items exceed current stock. Please adjust quantities.");
        return;
      }
      closeDrawer();
      router.push("/checkout");
    } catch (err) {
      setStockError(err instanceof Error ? err.message : "Could not validate stock.");
    } finally {
      setValidating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#111315]/60 backdrop-blur-xs transition-all duration-300"
      onClick={closeDrawer}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-[#FFFFFF] text-[#111315] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 text-[#111315]" />
            <h2 className="text-sm font-extrabold uppercase tracking-[0.08em] text-[#111315]">
              Your Bag
            </h2>
            <span className="rounded bg-[#F1F3F5] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#111315]">
              {totalCount}
            </span>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close bag"
            className="p-1.5 text-[#5C6470] transition-colors duration-200 hover:bg-[#F1F3F5] hover:text-[#111315]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Free Shipping Progress Bar */}
        {items.length > 0 && (
          <div className="border-b border-[#F1F3F5] bg-[#F8F9FA] px-5 py-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#111315]">
              <Truck
                className={`h-3.5 w-3.5 shrink-0 ${
                  unlockedFreeShipping ? "text-[#111315]" : "text-[#FF5500]"
                }`}
              />
              {unlockedFreeShipping ? (
                <span className="font-semibold uppercase tracking-wide text-[#111315]">
                  Free Express Shipping Unlocked
                </span>
              ) : (
                <span>
                  Add{" "}
                  <strong className="font-bold tabular-nums text-[#111315]">
                    ${remainingForFreeShipping.toFixed(2)}
                  </strong>{" "}
                  more for free express shipping
                </span>
              )}
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden bg-[#E5E7EB]">
              <div
                className={`h-full transition-all duration-500 ${
                  unlockedFreeShipping ? "bg-[#111315]" : "bg-[#FF5500]"
                }`}
                style={{ width: `${shippingProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Cart Items + Cross-Sell Rail */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center bg-[#F1F3F5] text-[#5C6470]">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <p className="mt-4 text-sm font-bold uppercase tracking-wider text-[#111315]">
                Your bag is empty
              </p>
              <p className="mt-1 max-w-[220px] text-xs text-[#5C6470]">
                Explore technical shells, heavyweight hoodies, and everyday layers.
              </p>
              <Link
                href="/products"
                onClick={closeDrawer}
                className="mt-6 inline-flex items-center gap-2 bg-[#111315] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500]"
              >
                <span>Shop All Gear</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#F1F3F5]">
                {items.map((item) => {
                  const lineTotal = Number(item.unit_price) * item.quantity;
                  const isLowStock = item.available_stock > 0 && item.available_stock <= 3;

                  return (
                    <div key={item.variant_id} className="flex gap-4 py-4 first:pt-1">
                      <Link
                        href={`/products/${item.product_slug}`}
                        onClick={closeDrawer}
                        className="aspect-[3/4] w-20 shrink-0 overflow-hidden bg-[#F1F3F5]"
                      >
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.product_title}
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#5C6470]/50">
                            <Shirt className="h-5 w-5" />
                          </div>
                        )}
                      </Link>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/products/${item.product_slug}`}
                              onClick={closeDrawer}
                              className="line-clamp-2 text-sm font-bold leading-snug tracking-tight text-[#111315] hover:underline"
                            >
                              {item.product_title}
                            </Link>
                            <p className="shrink-0 text-sm font-bold tabular-nums text-[#111315]">
                              ${lineTotal.toFixed(2)}
                            </p>
                          </div>

                          <p className="mt-1 text-xs font-medium uppercase tracking-wider text-[#5C6470]">
                            {item.color} <span className="mx-1 text-[#D1D5DB]">/</span> {item.size}
                          </p>

                          {isLowStock && (
                            <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#FF5500]">
                              Only {item.available_stock} left
                            </p>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="inline-flex items-center border border-[#D8DCE2] bg-[#F8F9FA]">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.product_title}`}
                              onClick={() => updateQuantity(item.variant_id, item.quantity - 1)}
                              className="flex h-8 w-8 items-center justify-center text-[#111315] transition-colors hover:bg-[#E5E7EB]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-8 text-center text-xs font-bold tabular-nums text-[#111315]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.product_title}`}
                              onClick={() => updateQuantity(item.variant_id, item.quantity + 1)}
                              disabled={item.quantity >= item.available_stock}
                              className="flex h-8 w-8 items-center justify-center text-[#111315] transition-colors hover:bg-[#E5E7EB] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Remove ${item.product_title}`}
                            onClick={() => removeItem(item.variant_id)}
                            className="p-1.5 text-[#5C6470] transition-colors hover:text-[#FF5500]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Phase 5 Cross-Sell Rail */}
              <div onClick={closeDrawer}>
                <RecommendationRail
                  compact
                  eyebrow="Complete the Kit"
                  title="Complete Your Order"
                  items={crossSell}
                  loading={recsLoading}
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-[#E5E7EB] bg-[#F8F9FA] p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold uppercase tracking-[0.1em] text-[#5C6470]">
                Estimated Subtotal
              </span>
              <span className="text-lg font-extrabold tabular-nums text-[#111315]">
                ${subtotal.toFixed(2)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#5C6470]">
              Taxes and shipping calculated at checkout.
            </p>

            {stockError && (
              <p className="mt-3 border border-[#FF5500]/30 bg-[#FF5500]/10 px-3 py-2 text-xs font-medium text-[#111315]">
                {stockError}
              </p>
            )}

            <button
              type="button"
              onClick={handleCheckout}
              disabled={validating}
              className="mt-4 flex w-full items-center justify-center gap-2 bg-[#111315] py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>{validating ? "Checking Live Stock..." : "Proceed to Checkout"}</span>
              {!validating && <ArrowRight className="h-4 w-4" />}
            </button>

            <div className="mt-3 flex items-center justify-center gap-4 text-[10px] font-medium uppercase tracking-wider text-[#5C6470]">
              <span className="inline-flex items-center gap-1">
                <RefreshCw className="h-3 w-3" />
                Easy Size Exchanges
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3 w-3" />
                Stock Locked
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}