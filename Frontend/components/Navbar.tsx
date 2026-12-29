"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag, User } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { SearchBar } from "./SearchBar";

const NAV_LINKS = [
  { href: "/products", label: "Shop All" },
  { href: "/products?category=outerwear", label: "Outerwear" },
  { href: "/products?category=hoodies", label: "Hoodies" },
];

export function Navbar() {
  const { totalItems, openDrawer } = useCart();
  const { user } = useAuth();
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-[#FFFFFF]/95 text-[#111315] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        {/* Brand Wordmark + Primary Nav */}
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 text-lg font-extrabold uppercase tracking-[-0.04em] text-[#111315] transition-opacity duration-200 hover:opacity-80"
          >
            <span>Smart Shop</span>
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF5500]" aria-hidden="true" />
          </Link>

          <nav className="hidden items-center gap-5 lg:flex" aria-label="Main navigation">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.href === "/products"
                  ? pathname === "/products"
                  : pathname.startsWith(link.href.split("?")[0]);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`relative py-1 text-[11px] font-bold uppercase tracking-[0.1em] transition-colors duration-200 hover:text-[#111315] ${
                    isActive ? "text-[#111315]" : "text-[#5C6470]"
                  }`}
                >
                  {link.label}
                  {link.href === "/products" && isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#FF5500]" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop Hybrid Search */}
        <div className="hidden flex-1 justify-center md:flex">
          <SearchBar />
        </div>

        {/* Account & Bag Actions */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {user ? (
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 border border-transparent px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#111315] transition-all duration-200 hover:border-[#E5E7EB] hover:bg-[#F8F9FA]"
            >
              <User className="h-4 w-4 text-[#5C6470]" />
              <span className="hidden max-w-[120px] truncate sm:inline">
                {user.full_name}
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 border border-transparent px-2.5 py-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#5C6470] transition-all duration-200 hover:border-[#E5E7EB] hover:bg-[#F8F9FA] hover:text-[#111315]"
            >
              <User className="h-4 w-4" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}

          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open shopping bag${totalItems > 0 ? `, ${totalItems} items` : ""}`}
            className="group relative inline-flex h-10 w-10 items-center justify-center border border-[#E5E7EB] bg-[#F8F9FA] text-[#111315] transition-all duration-200 hover:border-[#111315] hover:bg-[#111315] hover:text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5500]"
          >
            <ShoppingBag className="h-4 w-4 transition-transform duration-200 group-hover:scale-105" />
            {totalItems > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF5500] px-1 text-[10px] font-extrabold tabular-nums text-[#FFFFFF] shadow-sm transition-transform duration-200 group-hover:scale-110">
                {totalItems > 99 ? "99+" : totalItems}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Full-Width Search Row */}
      <div className="border-t border-[#F1F3F5] bg-[#FFFFFF] px-4 py-2.5 md:hidden">
        <SearchBar />
      </div>
    </header>
  );
}