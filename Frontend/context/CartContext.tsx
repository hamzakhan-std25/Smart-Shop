"use client";

import { createContext, useContext, useState, ReactNode, useCallback } from "react";
import { apiFetch } from "@/lib/api";

export interface CartItem {
  id?: string; // DB cart_item id when authenticated
  variant_id: string;
  product_title: string;
  product_slug: string;
  size: string;
  color: string;
  unit_price: number;
  quantity: number;
  available_stock: number;
  image_url?: string | null;
}

interface CartContextType {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<CartItem, "id">) => Promise<void>;
  updateQuantity: (variantId: string, quantity: number) => Promise<void>;
  removeItem: (variantId: string) => Promise<void>;
  clearCart: () => void;
  syncCartWithUser: (isAuthenticated: boolean) => Promise<void>;
}

const STORAGE_KEY = "smart_shop_guest_cart";
const CartContext = createContext<CartContextType | undefined>(undefined);

function getStoredGuestCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(getStoredGuestCart);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const persistGuest = (next: CartItem[]) => {
    setItems(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const syncCartWithUser = useCallback(async (authed: boolean) => {
    setIsAuthenticated(authed);
    if (!authed) return;

    const guestItems = getStoredGuestCart();

    if (guestItems.length > 0) {
      const merged = await apiFetch<{ items: CartItem[] }>("/api/v1/cart/merge", {
        method: "POST",
        body: JSON.stringify({
          items: guestItems.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
        }),
      });
      localStorage.removeItem(STORAGE_KEY);
      setItems(merged.items.map((i) => ({ ...i, unit_price: Number(i.unit_price) })));
    } else {
      const serverCart = await apiFetch<{ items: CartItem[] }>("/api/v1/cart");
      setItems(serverCart.items.map((i) => ({ ...i, unit_price: Number(i.unit_price) })));
    }
  }, []);

  const addItem = async (newItem: Omit<CartItem, "id">) => {
    if (isAuthenticated) {
      const res = await apiFetch<{ items: CartItem[] }>("/api/v1/cart/items", {
        method: "POST",
        body: JSON.stringify({ variant_id: newItem.variant_id, quantity: newItem.quantity }),
      });
      setItems(res.items.map((i) => ({ ...i, unit_price: Number(i.unit_price) })));
    } else {
      const existing = items.find((i) => i.variant_id === newItem.variant_id);
      const nextQty = Math.min(
        (existing ? existing.quantity : 0) + newItem.quantity,
        newItem.available_stock
      );
      const next = existing
        ? items.map((i) => (i.variant_id === newItem.variant_id ? { ...i, quantity: nextQty } : i))
        : [...items, { ...newItem, quantity: nextQty }];
      persistGuest(next);
    }
    setIsDrawerOpen(true);
  };

  const updateQuantity = async (variantId: string, quantity: number) => {
    if (quantity < 1) return removeItem(variantId);

    if (isAuthenticated) {
      const target = items.find((i) => i.variant_id === variantId);
      if (!target?.id) return;
      const res = await apiFetch<{ items: CartItem[] }>(`/api/v1/cart/items/${target.id}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity }),
      });
      setItems(res.items.map((i) => ({ ...i, unit_price: Number(i.unit_price) })));
    } else {
      const next = items.map((i) =>
        i.variant_id === variantId
          ? { ...i, quantity: Math.min(quantity, i.available_stock) }
          : i
      );
      persistGuest(next);
    }
  };

  const removeItem = async (variantId: string) => {
    if (isAuthenticated) {
      const target = items.find((i) => i.variant_id === variantId);
      if (!target?.id) return;
      const res = await apiFetch<{ items: CartItem[] }>(`/api/v1/cart/items/${target.id}`, {
        method: "DELETE",
      });
      setItems(res.items.map((i) => ({ ...i, unit_price: Number(i.unit_price) })));
    } else {
      persistGuest(items.filter((i) => i.variant_id !== variantId));
    }
  };

  const clearCart = () => {
    setItems([]);
    localStorage.removeItem(STORAGE_KEY);
  };

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + Number(i.unit_price) * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        subtotal,
        isDrawerOpen,
        openDrawer: () => setIsDrawerOpen(true),
        closeDrawer: () => setIsDrawerOpen(false),
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        syncCartWithUser,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
