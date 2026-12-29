"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CreditCard,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Smartphone,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { apiFetch } from "@/lib/api";

type PaymentProvider = "stripe" | "jazzcash" | "easypaisa";

const FREE_SHIPPING_THRESHOLD = 120;

const PAYMENT_OPTIONS: {
  id: PaymentProvider;
  label: string;
  subtitle: string;
  icon: typeof CreditCard;
}[] = [
  {
    id: "stripe",
    label: "Stripe",
    subtitle: "Cards & wallets",
    icon: CreditCard,
  },
  {
    id: "jazzcash",
    label: "JazzCash",
    subtitle: "Mobile sandbox",
    icon: Smartphone,
  },
  {
    id: "easypaisa",
    label: "EasyPaisa",
    subtitle: "Mobile sandbox",
    icon: Smartphone,
  },
];

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { items, subtotal, clearCart } = useCart();

  const [address, setAddress] = useState("");
  const [provider, setProvider] = useState<PaymentProvider>("stripe");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login?next=/checkout");
    }
  }, [authLoading, user, router]);

  const unlockedFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ checkout_url: string }>("/api/v1/checkout", {
        method: "POST",
        body: JSON.stringify({
          shipping_address: address,
          payment_provider: provider,
        }),
      });
      clearCart();
      window.location.href = res.checkout_url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
      setSubmitting(false);
    }
  };

  if (authLoading || !user) {
    return (
      <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] px-4 py-16 text-[#111315]">
        <div className="mx-auto max-w-5xl animate-pulse space-y-6">
          <div className="h-7 w-44 bg-[#E5E7EB]" />
          <div className="grid gap-8 md:grid-cols-12">
            <div className="h-80 bg-[#E5E7EB] md:col-span-7" />
            <div className="h-80 bg-[#E5E7EB] md:col-span-5" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] px-4 py-10 text-[#111315] sm:py-12">
      <div className="mx-auto max-w-5xl">
        {/* Top Breadcrumb */}
        <div className="mb-8 flex items-center justify-between border-b border-[#E5E7EB] pb-4">
          <div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C6470] transition-colors hover:text-[#111315]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Continue Shopping
            </Link>
            <h1 className="mt-2 text-2xl font-extrabold uppercase tracking-[-0.03em] text-[#111315] sm:text-3xl">
              Checkout
            </h1>
          </div>
          <span className="hidden items-center gap-1.5 border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#111315] sm:inline-flex">
            <Lock className="h-3 w-3 text-[#FF5500]" />
            Secure Checkout
          </span>
        </div>

        <div className="grid gap-8 md:grid-cols-12">
          {/* Left: Shipping & Payment Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-6 border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-xs md:col-span-7 sm:p-8"
          >
            {/* Shipping Section */}
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#FF5500]" />
                <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#111315]">
                  01. Shipping Destination
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#5C6470]">
                Signed in as <strong className="text-[#111315]">{user.full_name}</strong> ({user.email})
              </p>

              <label
                htmlFor="shipping-address"
                className="mt-4 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]"
              >
                Full Street Address
              </label>
              <textarea
                id="shipping-address"
                required
                minLength={10}
                rows={3}
                placeholder="Street address, apartment/suite, city, postal code, country"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1.5 w-full resize-none border border-[#D8DCE2] bg-[#F8F9FA] p-3 text-sm text-[#111315] placeholder:text-[#5C6470]/60 outline-none transition-colors focus:border-[#111315] focus:bg-[#FFFFFF]"
              />
            </div>

            <hr className="border-[#F1F3F5]" />

            {/* Payment Method Section */}
            <div>
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#FF5500]" />
                <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#111315]">
                  02. Payment Method
                </h2>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {PAYMENT_OPTIONS.map(({ id, label, subtitle, icon: Icon }) => {
                  const active = provider === id;
                  return (
                    <button
                      type="button"
                      key={id}
                      onClick={() => setProvider(id)}
                      className={`flex flex-col items-start border p-3.5 text-left transition-all duration-200 ${
                        active
                          ? "border-[#111315] bg-[#111315] text-[#FFFFFF]"
                          : "border-[#D8DCE2] bg-[#F8F9FA] text-[#111315] hover:border-[#111315] hover:bg-[#FFFFFF]"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${active ? "text-[#C6FF00]" : "text-[#5C6470]"}`}
                      />
                      <span className="mt-2.5 text-xs font-bold uppercase tracking-wider">
                        {label}
                      </span>
                      <span
                        className={`mt-0.5 text-[10px] ${
                          active ? "text-[#D1D5DB]" : "text-[#5C6470]"
                        }`}
                      >
                        {subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="border border-[#FF5500]/30 bg-[#FF5500]/10 px-3.5 py-2.5 text-xs font-medium text-[#111315]"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="flex w-full items-center justify-center gap-2 bg-[#111315] py-4 text-xs font-bold uppercase tracking-[0.14em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>
                {submitting
                  ? "Reserving Stock..."
                  : items.length === 0
                    ? "Your Bag Is Empty"
                    : `Pay $${subtotal.toFixed(2)}`}
              </span>
              {!submitting && items.length > 0 && <ArrowRight className="h-4 w-4" />}
            </button>

            {/* Reassurance Strip */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-[10px] font-medium uppercase tracking-wider text-[#5C6470]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-[#111315]" />
                Atomic Stock Lock
              </span>
              <span className="inline-flex items-center gap-1">
                <RefreshCw className="h-3 w-3 text-[#111315]" />
                Easy Size Exchanges
              </span>
            </div>
          </form>

          {/* Right: Order Summary */}
          <aside className="border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-xs md:col-span-5 md:self-start md:sticky md:top-24">
            <div className="flex items-center justify-between border-b border-[#F1F3F5] pb-3.5">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#111315]">
                Order Summary
              </h2>
              <span className="rounded bg-[#F1F3F5] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#111315]">
                {items.reduce((s, i) => s + i.quantity, 0)} Items
              </span>
            </div>

            {items.length === 0 ? (
              <div className="py-10 text-center">
                <ShoppingBag className="mx-auto h-6 w-6 text-[#5C6470]/50" />
                <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-[#111315]">
                  No items in bag
                </p>
                <Link
                  href="/products"
                  className="mt-4 inline-flex items-center gap-1.5 border border-[#111315] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#111315] transition-colors hover:bg-[#111315] hover:text-[#FFFFFF]"
                >
                  Browse Gear
                </Link>
              </div>
            ) : (
              <>
                <div className="mt-4 max-h-80 divide-y divide-[#F1F3F5] overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div key={item.variant_id} className="flex gap-3.5 py-3 first:pt-0">
                      <div className="relative aspect-[3/4] w-14 shrink-0 overflow-hidden bg-[#F1F3F5]">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.product_title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#5C6470]/40">
                            <Shirt className="h-4 w-4" />
                          </div>
                        )}
                        <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center bg-[#111315] px-1 text-[9px] font-bold tabular-nums text-[#FFFFFF]">
                          {item.quantity}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold tracking-tight text-[#111315]">
                          {item.product_title}
                        </p>
                        <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-[#5C6470]">
                          {item.color} / {item.size}
                        </p>
                      </div>

                      <span className="shrink-0 text-xs font-bold tabular-nums text-[#111315]">
                        ${(Number(item.unit_price) * item.quantity).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-5 space-y-2 border-t border-[#F1F3F5] pt-4 text-xs">
                  <div className="flex justify-between text-[#5C6470]">
                    <span>Subtotal</span>
                    <span className="font-semibold tabular-nums text-[#111315]">
                      ${subtotal.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5C6470]">
                    <span>Express Shipping</span>
                    <span className="font-semibold uppercase tracking-wider text-[#111315]">
                      {unlockedFreeShipping ? "Free" : "Calculated next"}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#E5E7EB] pt-3.5">
                    <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-[#111315]">
                      Total
                    </span>
                    <span className="text-xl font-extrabold tabular-nums text-[#111315]">
                      ${subtotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}