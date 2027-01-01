"use client";

import { useCallback, useEffect, useRef } from "react";
import { apiFetch } from "@/lib/api";

export type TrackableEvent = "view" | "cart_add" | "wishlist";

export function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "";
  const key = "smartshop_session_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export function useTrackEvent() {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const track = useCallback(
    (productId: string, eventType: TrackableEvent, debounceMs = 0) => {
      const send = () => {
        const sessionId = getOrCreateSessionId();
        apiFetch("/api/v1/events", {
          method: "POST",
          body: JSON.stringify({
            product_id: productId,
            event_type: eventType,
            session_id: sessionId,
          }),
        }).catch(() => {});
      };

      if (debounceMs > 0) {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(send, debounceMs);
      } else {
        send();
      }
    },
    []
  );

  return { track };
}