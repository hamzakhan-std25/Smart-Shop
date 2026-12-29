"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

function LocalGatewayContent() {
  const router = useRouter();
  const params = useSearchParams();
  const orderId = params.get("order_id") || "";
  const provider = params.get("provider") || "jazzcash";
  const ref = params.get("ref") || "";
  const sig = params.get("sig") || "";

  const [processing, setProcessing] = useState<"PAID" | "FAILED" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSimulate = async (status: "PAID" | "FAILED") => {
    setProcessing(status);
    setError(null);
    try {
      await apiFetch("/api/v1/webhooks/local-payment", {
        method: "POST",
        headers: { "X-Local-Signature": sig },
        body: JSON.stringify({ order_id: orderId, status }),
      });
      if (status === "PAID") {
        router.push(`/orders?success=1&order_id=${orderId}`);
      } else {
        router.push(`/orders?failed=1&order_id=${orderId}`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Webhook verification failed. Please retry from checkout."
      );
      setProcessing(null);
    }
  };

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-[#F8F9FA] px-4 py-12 text-[#111315] sm:py-16">
      <div className="mx-auto max-w-md">
        <div className="mb-4">
          <Link
            href="/checkout"
            className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#5C6470] transition-colors hover:text-[#111315]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Checkout
          </Link>
        </div>

        <div className="border border-[#E5E7EB] bg-[#FFFFFF] shadow-sm">
          {/* Header */}
          <div className="border-b border-[#F1F3F5] bg-[#111315] px-6 py-5 text-[#FFFFFF]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#C6FF00]">
                <Smartphone className="h-3.5 w-3.5" />
                Sandbox Payment Gateway
              </span>
              <Lock className="h-4 w-4 text-[#9CA3AF]" />
            </div>
            <h1 className="mt-2 text-2xl font-extrabold uppercase tracking-[-0.03em]">
              {provider} Checkout
            </h1>
          </div>

          <div className="p-6 sm:p-8">
            {/* Transaction Spec Sheet */}
            <div className="divide-y divide-[#F1F3F5] border border-[#E5E7EB] bg-[#F8F9FA] px-4 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <span className="font-bold uppercase tracking-wider text-[#5C6470]">
                  Provider
                </span>
                <span className="font-bold uppercase text-[#111315]">{provider}</span>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="font-bold uppercase tracking-wider text-[#5C6470]">
                  Order ID
                </span>
                <code className="truncate font-semibold tabular-nums text-[#111315]">
                  {orderId ? `#${orderId.slice(0, 8).toUpperCase()}` : "—"}
                </code>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="font-bold uppercase tracking-wider text-[#5C6470]">
                  Reference
                </span>
                <code className="truncate font-semibold tabular-nums text-[#111315]">
                  {ref || "—"}
                </code>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="font-bold uppercase tracking-wider text-[#5C6470]">
                  Signature
                </span>
                <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#111315]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#FF5500]" />
                  {sig ? "HMAC-SHA256" : "Missing"}
                </span>
              </div>
            </div>

            <p className="mt-4 text-center text-xs leading-relaxed text-[#5C6470]">
              No real money is charged. Triggering payment sends a signed webhook to{" "}
              <code className="font-medium text-[#111315]">/api/v1/webhooks/local-payment</code>.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 border border-[#FF5500]/30 bg-[#FF5500]/10 px-3 py-2.5 text-xs font-medium text-[#111315]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5500]" />
                <span>{error}</span>
              </div>
            )}

            {/* Primary & Secondary Actions */}
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => handleSimulate("PAID")}
                disabled={processing !== null || !orderId || !sig}
                className="flex w-full items-center justify-center gap-2 bg-[#111315] py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CheckCircle2 className="h-4 w-4 text-[#C6FF00]" />
                <span>
                  {processing === "PAID"
                    ? "Confirming Payment..."
                    : "Simulate Successful Payment"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSimulate("FAILED")}
                disabled={processing !== null || !orderId || !sig}
                className="w-full border border-[#D8DCE2] bg-[#FFFFFF] py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#5C6470] transition-colors duration-200 hover:border-[#FF5500] hover:text-[#FF5500] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {processing === "FAILED"
                  ? "Recording Failure..."
                  : "Simulate Failed Payment"}
              </button>
            </div>
          </div>

          <div className="border-t border-[#F1F3F5] bg-[#F8F9FA] px-6 py-3 text-center text-[10px] font-medium uppercase tracking-wider text-[#5C6470]">
            Sandbox Environment • Zero Real Charge
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LocalGatewayPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center bg-[#F8F9FA] p-16 text-xs font-bold uppercase tracking-widest text-[#5C6470]">
          Loading Gateway...
        </div>
      }
    >
      <LocalGatewayContent />
    </Suspense>
  );
}