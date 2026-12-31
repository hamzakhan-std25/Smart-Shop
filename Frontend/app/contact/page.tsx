"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mail, MessageSquare, Send } from "lucide-react";

const FORMSPREE_ENDPOINT =
    process.env.NEXT_PUBLIC_FORMSPREE_URL || "https://formspree.io";

export default function ContactPage() {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [topic, setTopic] = useState("Order & Shipping");
    const [orderNumber, setOrderNumber] = useState("");
    const [message, setMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [status, setStatus] = useState<{
        type: "idle" | "success" | "error";
        text: string;
    }>({ type: "idle", text: "" });

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (submitting) return;

        setSubmitting(true);
        setStatus({ type: "idle", text: "" });

        try {
            const res = await fetch(FORMSPREE_ENDPOINT, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                },
                body: JSON.stringify({
                    name,
                    email,
                    topic,
                    order_number: orderNumber || "N/A",
                    message,
                }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => null);
                throw new Error(
                    data?.errors?.[0]?.message || "Could not send your message. Please try again."
                );
            }

            setStatus({
                type: "success",
                text: "Inquiry received. Our support team will reply to your email within 24 hours.",
            });
            setName("");
            setEmail("");
            setOrderNumber("");
            setMessage("");
        } catch (err) {
            setStatus({
                type: "error",
                text:
                    err instanceof Error
                        ? err.message
                        : "Something went wrong. Please try again shortly.",
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="min-h-screen bg-[#FFFFFF] text-[#111315]">
            <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
                {/* Back Navigation */}
                <Link
                    href="/"
                    className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5C6470] transition-colors hover:text-[#111315]"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to Storefront</span>
                </Link>

                {/* Page Header */}
                <div className="mt-6 border-b border-[#E5E7EB] pb-8">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#FF5500]">
                        Customer Support
                    </p>
                    <h1 className="mt-2 text-3xl font-black uppercase tracking-tight text-[#111315] sm:text-4xl">
                        Contact Smart Shop
                    </h1>
                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5C6470]">
                        Need help with sizing, custom gear orders, or an existing shipment? Send us a
                        note below and we&apos;ll get back to you quickly.
                    </p>
                </div>

                {/* Content Grid */}
                <div className="mt-10 grid gap-10 md:grid-cols-3">
                    {/* Left Info Column */}
                    <div className="space-y-6">
                        <div className="border border-[#E5E7EB] bg-[#F8F9FA] p-5">
                            <div className="flex h-9 w-9 items-center justify-center bg-[#111315] text-[#C6FF00]">
                                <Mail className="h-4 w-4" />
                            </div>
                            <h2 className="mt-4 text-xs font-extrabold uppercase tracking-[0.1em] text-[#111315]">
                                Direct Inquiries
                            </h2>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#5C6470]">
                                Average response time is under 24 hours on business days.
                            </p>
                        </div>

                        <div className="border border-[#E5E7EB] bg-[#F8F9FA] p-5">
                            <div className="flex h-9 w-9 items-center justify-center bg-[#111315] text-[#C6FF00]">
                                <MessageSquare className="h-4 w-4" />
                            </div>
                            <h2 className="mt-4 text-xs font-extrabold uppercase tracking-[0.1em] text-[#111315]">
                                Order Lookups
                            </h2>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#5C6470]">
                                Include your 8-character order ID (e.g. <span className="font-mono text-[#111315]">#A1B2C3D4</span>) so we can pull up your package immediately.
                            </p>
                        </div>
                    </div>

                    {/* Right Form Column */}
                    <form
                        onSubmit={handleSubmit}
                        className="space-y-5 border border-[#E5E7EB] bg-[#F8F9FA] p-6 sm:p-8 md:col-span-2"
                    >
                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor="name"
                                    className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#111315]"
                                >
                                    Full Name *
                                </label>
                                <input
                                    id="name"
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Alex Mercer"
                                    className="mt-2 w-full border border-[#D8DCE2] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#111315] outline-none transition-colors focus:border-[#111315]"
                                />
                            </div>

                            <div>
                                <label
                                    htmlFor="email"
                                    className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#111315]"
                                >
                                    Email Address *
                                </label>
                                <input
                                    id="email"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="alex@example.com"
                                    className="mt-2 w-full border border-[#D8DCE2] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#111315] outline-none transition-colors focus:border-[#111315]"
                                />
                            </div>
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor="topic"
                                    className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#111315]"
                                >
                                    Topic
                                </label>
                                <select
                                    id="topic"
                                    value={topic}
                                    onChange={(e) => setTopic(e.target.value)}
                                    className="mt-2 w-full border border-[#D8DCE2] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#111315] outline-none transition-colors focus:border-[#111315]"
                                >
                                    <option value="Order & Shipping">Order &amp; Shipping</option>
                                    <option value="Sizing & Fit">Sizing &amp; Fit</option>
                                    <option value="Returns & Exchanges">Returns &amp; Exchanges</option>
                                    <option value="Product Availability">Product Availability</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>

                            <div>
                                <label
                                    htmlFor="orderNumber"
                                    className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#111315]"
                                >
                                    Order ID (Optional)
                                </label>
                                <input
                                    id="orderNumber"
                                    type="text"
                                    value={orderNumber}
                                    onChange={(e) => setOrderNumber(e.target.value)}
                                    placeholder="#A1B2C3D4"
                                    className="mt-2 w-full border border-[#D8DCE2] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#111315] outline-none transition-colors focus:border-[#111315]"
                                />
                            </div>
                        </div>

                        <div>
                            <label
                                htmlFor="message"
                                className="block text-[11px] font-bold uppercase tracking-[0.1em] text-[#111315]"
                            >
                                Message *
                            </label>
                            <textarea
                                id="message"
                                rows={5}
                                required
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                placeholder="Tell us how we can help..."
                                className="mt-2 w-full border border-[#D8DCE2] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#111315] outline-none transition-colors focus:border-[#111315]"
                            />
                        </div>

                        {/* Status Feedback Banner */}
                        {status.type !== "idle" && (
                            <div
                                role="status"
                                aria-live="polite"
                                className={`flex items-start gap-2.5 border p-3.5 text-xs font-medium ${status.type === "success"
                                    ? "border-[#111315] bg-[#111315] text-[#FFFFFF]"
                                    : "border-[#FF5500] bg-[#FF5500]/10 text-[#111315]"
                                    }`}
                            >
                                {status.type === "success" && (
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C6FF00]" />
                                )}
                                <span>{status.text}</span>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex w-full items-center justify-center gap-2 bg-[#111315] px-6 py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                        >
                            <Send className="h-3.5 w-3.5" />
                            <span>{submitting ? "Sending..." : "Submit Inquiry"}</span>
                        </button>

                    </form>

                </div>
            </div>
        </main>
    );
}