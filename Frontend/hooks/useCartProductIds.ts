"use client";

import { useEffect, useState } from "react";
import { useCart } from "@/context/CartContext";
import { apiFetch } from "@/lib/api";

export function useCartProductIds(): string[] {
  const { items } = useCart();
  const [productIds, setProductIds] = useState<string[]>([]);

  const slugsKey = Array.from(new Set(items.map((i) => i.product_slug)))
    .sort()
    .join(",");

  useEffect(() => {
    if (!slugsKey) {
      setProductIds([]);
      return;
    }

    let ignore = false;
    const slugs = slugsKey.split(",");

    Promise.all(
      slugs.map((slug) =>
        apiFetch<{ id: string }>(`/api/v1/products/${slug}`)
          .then((p) => p.id)
          .catch(() => null)
      )
    ).then((ids) => {
      if (!ignore) {
        setProductIds(Array.from(new Set(ids.filter(Boolean) as string[])));
      }
    });

    return () => {
      ignore = true;
    };
  }, [slugsKey]);

  return productIds;
}