"use client";

import { useState } from "react";
import Link from "next/link";
import { BrandLogo } from "./BrandLogo";

export function AppFooter() {
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="pb-mobile-nav bg-[#2C1810] px-4 pt-12 text-sm text-[#E7DFD4]">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <BrandLogo dark />
            <p className="mt-3 text-xs leading-relaxed text-[#C8B9AE]">
              Food discovery and natural-language ordering with server-enforced
              diet, allergen, and budget guardrails.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FBF8F3]">
              Explore
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#D6C8BE]">
              <li>
                <Link href="/" className="hover:text-[#FB923C]">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/search" className="hover:text-[#FB923C]">
                  Search &amp; Filters
                </Link>
              </li>
              <li>
                <Link href="/genie" className="hover:text-[#FB923C]">
                  Genie AI Assistant
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FBF8F3]">
              Account &amp; Orders
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#D6C8BE]">
              <li>
                <Link href="/cart" className="hover:text-[#FB923C]">
                  Your Cart
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-[#FB923C]">
                  My Orders
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-[#FB923C]">
                  Account Settings
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#FBF8F3]">
              Platform
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#D6C8BE]">
              <li>
                <Link href="/connect-ai" className="hover:text-[#FB923C]">
                  Connect AI (MCP)
                </Link>
              </li>
              <li>
                <Link href="/evaluations" className="hover:text-[#FB923C]">
                  Evals
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setPrivacyOpen((v) => !v)}
                  className="hover:text-[#FB923C]"
                >
                  Privacy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={scrollToTop}
                  className="hover:text-[#FB923C]"
                >
                  Back to top ↑
                </button>
              </li>
            </ul>
          </div>
        </div>

        {privacyOpen && (
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-[#E7DFD4]">
            Twiggy Genie stores only your profile preferences, carts, and demo
            order history in PostgreSQL. No real payments are processed, and
            allergen/diet checks run server-side before every cart or order
            action.
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-[#C8B9AE]">
          <span>Simulated orders · No payments.</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/connect-ai" className="hover:text-[#FB923C]">
              Connect AI
            </Link>
            <Link href="/evaluations" className="hover:text-[#FB923C]">
              Evals
            </Link>
            <button
              type="button"
              onClick={scrollToTop}
              className="hover:text-[#FB923C]"
            >
              Back to top
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
