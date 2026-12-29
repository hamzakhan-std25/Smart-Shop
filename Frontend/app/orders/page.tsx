"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  MapPin,
  Package,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface OrderItem {
  id: string;
  product_title: string;
  variant_label: string;
  sku: string;
  unit_price: string;
  quantity: number;
}

interface Order {
  id: string;
  status: "pending" | "paid" | "failed" | "shipped" | "delivered" | "cancelled";
  total_amount: string;
  shipping_address: string;
  payment_provider: string;
  created_at: string;
  items: OrderItem[];
}

const BADGE_STYLES: Record<Order["status"], string> = {
  pending: "border border-[#D8DCE2] bg-[#F8F9FA] text-[#5C6470]",
  paid: "border border-[#111315] bg-[#111315] text-[#C6FF00]",
  failed: "border border-[#FF5500] bg-[#FF5500]/10 text-[#FF5500]",
  shipped: "border border-[#111315] bg-[#FFFFFF] text-[#111315]",
  delivered: "border border-[#111315] bg-[#111315] text-[#FFFFFF]",
  cancelled: "border border-[#D8DCE2] bg-[#F1F3F5] text-[#5C6470] line-through",
};

function OrdersContent() {
  const params = useSearchParams();
  const justPaid = params.get("success") === "1";
  const justFailed = params.get("failed") === "1";
  const highlightedOrderId = params.get("order_id");

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(highlightedOrderId);

  useEffect(() => {
    apiFetch<Order[]>("/api/v1/orders")
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] px-4 py-10 text-[#111315] sm:py-12">
      <div className="mx-auto max-w-4xl">
        {/* Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E7EB] pb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF5500]">
              Account
            </p>
            <h1 className="mt-1 text-2xl font-extrabold uppercase tracking-[-0.03em] text-[#111315] sm:text-3xl">
              Your Orders
            </h1>
          </div>
          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 border border-[#111315] bg-[#FFFFFF] px-4 py-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#111315] transition-colors duration-200 hover:bg-[#111315] hover:text-[#FFFFFF]"
          >
            <span>Shop All Gear</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Success / Failure Banners */}
        {justPaid && (
          <div className="mt-6 flex items-start gap-3 border border-[#111315] bg-[#111315] p-4 text-[#FFFFFF]">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#C6FF00]" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold uppercase tracking-wider text-[#C6FF00]">
                Payment Confirmed
              </p>
              <p className="mt-0.5 text-[#D1D5DB]">
                Your order is locked in and a confirmation email is on its way.
              </p>
            </div>
          </div>
        )}

        {justFailed && (
          <div className="mt-6 flex items-start gap-3 border border-[#FF5500] bg-[#FF5500]/10 p-4 text-[#111315]">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF5500]" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold uppercase tracking-wider text-[#FF5500]">
                Payment Failed
              </p>
              <p className="mt-0.5 text-[#111315]">
                No charge was captured. You can retry checkout anytime from your bag.
              </p>
            </div>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="mt-6 space-y-4">
            {[0, 1].map((skeleton) => (
              <div
                key={skeleton}
                className="animate-pulse border border-[#E5E7EB] bg-[#FFFFFF] p-6"
              >
                <div className="flex justify-between border-b border-[#F1F3F5] pb-4">
                  <div className="space-y-2">
                    <div className="h-4 w-36 bg-[#F1F3F5]" />
                    <div className="h-3 w-24 bg-[#F1F3F5]" />
                  </div>
                  <div className="h-6 w-20 bg-[#F1F3F5]" />
                </div>
                <div className="mt-4 space-y-2">
                  <div className="h-3.5 w-2/3 bg-[#F1F3F5]" />
                  <div className="h-3.5 w-1/2 bg-[#F1F3F5]" />
                </div>
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center border border-[#E5E7EB] bg-[#FFFFFF] px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center bg-[#F1F3F5] text-[#5C6470]">
              <Package className="h-5 w-5" />
            </div>
            <p className="mt-4 text-sm font-bold uppercase tracking-wider text-[#111315]">
              No orders yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#5C6470]">
              Once you complete checkout, your order receipts, SKUs, and live status will appear here.
            </p>
            <Link
              href="/products"
              className="mt-6 inline-flex items-center gap-2 bg-[#111315] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500]"
            >
              <span>Explore Collection</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {orders.map((order) => {
              const isHighlighted = highlightedOrderId === order.id;
              const isExpanded = expandedId === order.id;

              return (
                <article
                  key={order.id}
                  className={`border bg-[#FFFFFF] shadow-xs transition-colors duration-200 ${
                    isHighlighted ? "border-[#FF5500]" : "border-[#E5E7EB]"
                  }`}
                >
                  {/* Order Header */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F1F3F5] bg-[#F8F9FA] px-5 py-4 sm:px-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-sm font-extrabold uppercase tracking-tight tabular-nums text-[#111315]">
                          Order #{order.id.slice(0, 8).toUpperCase()}
                        </span>
                        <span className="text-[11px] font-medium tabular-nums text-[#5C6470]">
                          {new Date(order.created_at).toLocaleDateString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5C6470]">
                        <CreditCard className="h-3 w-3" />
                        <span>{order.payment_provider}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${
                          BADGE_STYLES[order.status] ?? BADGE_STYLES.pending
                        }`}
                      >
                        {order.status}
                      </span>
                      <span className="text-lg font-extrabold tabular-nums text-[#111315]">
                        ${Number(order.total_amount).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Line Items */}
                  <div className="divide-y divide-[#F1F3F5] px-5 py-2 sm:px-6">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-bold tracking-tight text-[#111315]">
                            {item.product_title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#5C6470]">
                            <span className="font-medium uppercase tracking-wider">
                              {item.variant_label}
                            </span>
                            <span className="text-[#D1D5DB]">•</span>
                            <code className="text-[10px] tabular-nums">{item.sku}</code>
                            <span className="text-[#D1D5DB]">•</span>
                            <span className="font-semibold tabular-nums text-[#111315]">
                              Qty {item.quantity}
                            </span>
                          </div>
                        </div>

                        <span className="shrink-0 font-bold tabular-nums text-[#111315]">
                          ${(Number(item.unit_price) * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Footer Toggle: Shipping Address */}
                  <div className="border-t border-[#F1F3F5] px-5 py-3 sm:px-6">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                      className="flex w-full items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C6470] transition-colors hover:text-[#111315]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" />
                        Shipping Details
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#E5E7EB] pt-3 text-xs text-[#5C6470]">
                        <p className="text-[#111315]">{order.shipping_address}</p>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[#5C6470]">
                          <RefreshCw className="h-3 w-3" />
                          30-Day Size Exchange Eligible
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center bg-[#F8F9FA] p-16 text-xs font-bold uppercase tracking-widest text-[#5C6470]">
          Loading Orders...
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}