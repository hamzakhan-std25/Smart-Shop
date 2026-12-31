"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bot, Send, Shirt, Sparkles, X } from "lucide-react";
import ReactMarkdown from "react-markdown";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface ProductCard {
  id: string;
  title: string;
  slug: string;
  category: string;
  min_price: number | null;
  in_stock: boolean;
  primary_image: string | null;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  products?: ProductCard[];
}

const STARTER_PROMPTS = [
  "Waterproof shell for rain",
  "Heavyweight hoodies in stock",
  "Check my recent orders",
];


function formatAssistantMarkdown(text: string): string {
  // Turn inline " * **Label:**" into proper newline bullets for Markdown
  return text.replace(/\s+\*\s+(?=\*\*)/g, "\n- ");
}


export function AIConciergeWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hi! Ask me for outfit ideas, sizing, live stock, or check your recent orders.",
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const sendMessage = async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed || streaming) return;

    const history = messages
      .filter((m) => m.content)
      .slice(-6)
      .map(({ role, content }) => ({ role, content }));

    setMessages((prev) => [
      ...prev,
      { role: "user", content: trimmed },
      { role: "assistant", content: "" },
    ]);
    setInput("");
    setStreaming(true);
    scrollToBottom();

    try {
      const res = await fetch(`${API_URL}/api/v1/ai/chat`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, history }),
      });

      if (!res.ok || !res.body) {
        throw new Error("Could not reach AI concierge.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (line.startsWith("event:")) {
            currentEvent = line.replace("event:", "").trim();
          } else if (line.startsWith("data:")) {
            const dataStr = line.replace("data:", "").trim();
            if (!dataStr) continue;
            const parsed = JSON.parse(dataStr);

            if (currentEvent === "products") {
              setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = {
                  ...updated[updated.length - 1],
                  products: parsed,
                };
                return updated;
              });
            } else if (currentEvent === "token") {
              setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = {
                  ...updated[updated.length - 1],
                  content: updated[updated.length - 1].content + (parsed.text || ""),
                };
                return updated;
              });
              scrollToBottom();
            }
          }
        }
      }
    } catch {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: "Sorry, I couldn't connect right now. Please try again.",
        };
        return updated;
      });
    } finally {
      setStreaming(false);
    }
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <>
      {/* Floating Launcher */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open AI Stylist"
        className="group fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 border border-[#111315] bg-[#111315] px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-[#FFFFFF] shadow-xl transition-all duration-300 hover:border-[#FF5500] hover:bg-[#FF5500]"
      >
        <Sparkles className="h-4 w-4 text-[#C6FF00] transition-colors duration-300 group-hover:text-[#FFFFFF]" />
        <span>AI Stylist</span>
      </button>

      {/* Slide-Over Drawer */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#111315]/60 backdrop-blur-xs"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Smart Shop AI Concierge"
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-[#FFFFFF] text-[#111315] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F8F9FA] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center bg-[#111315] text-[#C6FF00]">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[#111315]">
                    Smart Shop Concierge
                  </h2>
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#5C6470]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF5500]" />
                    Live RAG • Gemini
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Stylist"
                className="p-1.5 text-[#5C6470] transition-colors duration-200 hover:bg-[#E5E7EB] hover:text-[#111315]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Messages Area */}
            <div className="flex-1 space-y-4 overflow-y-auto bg-[#FFFFFF] p-4">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] px-4 py-2.5 text-sm leading-relaxed ${msg.role === "user"
                        ? "bg-[#111315] text-[#FFFFFF]"
                        : "border border-[#E5E7EB] bg-[#F8F9FA] text-[#111315]"
                      }`}
                  >
                    {msg.content ? (
                      msg.role === "assistant" ? (
                                                <ReactMarkdown
                          components={{
                            p: ({ children }) => <p className="mb-1.5 last:mb-0">{children}</p>,
                            ul: ({ children }) => <ul className="my-1.5 list-disc space-y-1 pl-4">{children}</ul>,
                            ol: ({ children }) => <ol className="my-1.5 list-decimal space-y-1 pl-4">{children}</ol>,
                            li: ({ children }) => <li className="leading-snug">{children}</li>,
                            strong: ({ children }) => (
                              <strong className="font-bold text-[#111315]">{children}</strong>
                            ),
                            code: ({ children }) => (
                              <code className="rounded bg-[#E5E7EB]/60 px-1 py-0.5 text-xs tabular-nums">
                                {children}
                              </code>
                            ),
                            a: ({ href, children }) => {
                              const url = href || "/contact";
                              const isInternal = url.startsWith("/");
                              if (isInternal) {
                                return (
                                  <Link
                                    href={url}
                                    onClick={() => setOpen(false)}
                                    className="inline-flex items-center gap-0.5 font-bold text-[#FF5500] underline underline-offset-2 transition-colors hover:text-[#111315]"
                                  >
                                    <span>{children}</span>
                                    <ArrowUpRight className="inline h-3.5 w-3.5" />
                                  </Link>
                                );
                              }
                              return (
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 font-bold text-[#FF5500] underline underline-offset-2 transition-colors hover:text-[#111315]"
                                >
                                  <span>{children}</span>
                                  <ArrowUpRight className="inline h-3.5 w-3.5" />
                                </a>
                              );
                            },
                          }}
                        >
                          {formatAssistantMarkdown(msg.content)}
                        </ReactMarkdown>
                      ) : (
                        msg.content
                      )
                    ) : streaming && idx === messages.length - 1 ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#5C6470]">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF5500]" />
                        Searching catalog...
                      </span>
                    ) : (
                      ""
                    )}
                  </div>

                  {/* Clickable 3:4 Product Recommendation Cards */}
                  {msg.products && msg.products.length > 0 && (
                    <div className="mt-2.5 grid w-full grid-cols-2 gap-2.5">
                      {msg.products.map((p) => (
                        <Link
                          key={p.id}
                          href={`/products/${p.slug}`}
                          onClick={() => setOpen(false)}
                          className="group/card flex flex-col border border-[#E5E7EB] bg-[#FFFFFF] p-2 text-left transition-all duration-200 hover:border-[#111315]"
                        >
                          <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F1F3F5]">
                            {p.primary_image ? (
                              <img
                                src={p.primary_image}
                                alt={p.title}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#5C6470]/40">
                                <Shirt className="h-6 w-6" />
                              </div>
                            )}
                            <ArrowUpRight className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#111315] opacity-0 transition-opacity duration-200 group-hover/card:opacity-100" />
                          </div>

                          <p className="mt-2 truncate text-xs font-bold tracking-tight text-[#111315]">
                            {p.title}
                          </p>
                          <div className="mt-0.5 flex items-center justify-between">
                            <span className="text-[11px] font-semibold tabular-nums text-[#111315]">
                              {p.min_price !== null ? `$${Number(p.min_price).toFixed(2)}` : "N/A"}
                            </span>
                            <span
                              className={`text-[9px] font-bold uppercase tracking-wider ${p.in_stock ? "text-[#5C6470]" : "text-[#FF5500]"
                                }`}
                            >
                              {p.in_stock ? "In Stock" : "Sold Out"}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {/* Quick Starter Prompts on Initial State */}
              {messages.length === 1 && !streaming && (
                <div className="pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#5C6470]">
                    Try Asking
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        className="border border-[#D8DCE2] bg-[#F8F9FA] px-2.5 py-1.5 text-xs font-medium text-[#111315] transition-colors duration-200 hover:border-[#111315] hover:bg-[#111315] hover:text-[#FFFFFF]"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Input Form */}
            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-[#E5E7EB] bg-[#F8F9FA] p-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask for a jacket, hoodie, or order status..."
                aria-label="Message AI Stylist"
                className="flex-1 border border-[#D8DCE2] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#111315] placeholder:text-[#5C6470]/70 outline-none transition-colors focus:border-[#111315]"
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={streaming || !input.trim()}
                className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#111315] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#FF5500] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}