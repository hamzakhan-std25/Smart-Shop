"use client";

import { useEffect, useState } from "react";
import { Cpu, Database, Layers, ShieldCheck, Sparkles, X } from "lucide-react";

const ARCHITECTURE_SPECS = [
  {
    icon: Layers,
    label: "Frontend",
    value: "Next.js App Router, TypeScript, Tailwind CSS, Lucide Icons, Vercel",
  },
  {
    icon: Cpu,
    label: "Backend API",
    value: "FastAPI (async), SQLAlchemy 2.0, Alembic, JWT HTTP-only Cookies",
  },
  {
    icon: Database,
    label: "Database & Search",
    value: "Neon PostgreSQL + pgvector HNSW (768-d Gemini embeddings) + RRF Hybrid Search",
  },
  {
    icon: Sparkles,
    label: "AI Concierge",
    value: "Gemini 2.5 Flash SSE streaming with live in-stock product & order RAG context",
  },
  {
    icon: ShieldCheck,
    label: "Payments & Safety",
    value: "Atomic SELECT ... FOR UPDATE stock locking, Stripe & HMAC local webhooks, Resend",
  },
];

export function PortfolioBanner() {
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (!showModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowModal(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showModal]);

  return (
    <>
      <div className="bg-[#111315] px-4 py-2 text-[#FFFFFF]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[11px] font-medium tracking-wide">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-[0.12em] text-[#C6FF00]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C6FF00]" />
            Demo Store
          </span>
          <span className="text-[#D1D5DB]">
            First API request may take ~30s on free-tier cold start.
          </span>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1 border-b border-[#C6FF00]/60 pb-0.5 font-semibold uppercase tracking-wider text-[#FFFFFF] transition-colors duration-200 hover:border-[#C6FF00] hover:text-[#C6FF00]"
          >
            Architecture
          </button>
        </div>
      </div>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111315]/70 p-4 backdrop-blur-sm"
          onClick={() => setShowModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="architecture-modal-title"
        >
          <div
            className="w-full max-w-xl border border-[#E5E7EB] bg-[#FFFFFF] text-[#111315] shadow-2xl transition-all duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#F1F3F5] bg-[#F8F9FA] px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF5500]">
                  System Overview
                </p>
                <h2
                  id="architecture-modal-title"
                  className="mt-1 text-xl font-extrabold uppercase tracking-tight text-[#111315]"
                >
                  Smart Shop Architecture
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close architecture modal"
                onClick={() => setShowModal(false)}
                className="border border-transparent p-1.5 text-[#5C6470] transition-colors duration-200 hover:border-[#E5E7EB] hover:bg-[#FFFFFF] hover:text-[#111315]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="divide-y divide-[#F1F3F5] px-6 py-2">
              {ARCHITECTURE_SPECS.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex gap-4 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#F1F3F5] text-[#111315]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C6470]">
                      {label}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed text-[#111315] tabular-nums">
                      {value}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-[#F1F3F5] bg-[#F8F9FA] px-6 py-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#5C6470]">
                20+ Backend Tests • CI-Ready
              </span>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="bg-[#111315] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500]"
              >
                Close Specs
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}