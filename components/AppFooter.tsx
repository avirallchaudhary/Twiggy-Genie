import Link from "next/link";
import { BrandLogo } from "./BrandLogo";

export function AppFooter() {
  return (
    <footer className="border-t border-stone-200 bg-white px-4 py-10 text-sm text-[#747474]">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <BrandLogo />
          <p className="mt-3 text-xs leading-relaxed text-[#747474]">
            Food discovery and natural-language ordering with server-enforced
            diet, allergen, and budget guardrails.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#202020]">
            Explore
          </h3>
          <ul className="mt-3 space-y-2 text-xs">
            <li>
              <Link href="/" className="hover:text-[#F26B21]">
                Home
              </Link>
            </li>
            <li>
              <Link href="/search" className="hover:text-[#F26B21]">
                Search &amp; Filters
              </Link>
            </li>
            <li>
              <Link href="/genie" className="hover:text-[#F26B21]">
                Genie AI Assistant
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#202020]">
            Account &amp; Orders
          </h3>
          <ul className="mt-3 space-y-2 text-xs">
            <li>
              <Link href="/cart" className="hover:text-[#F26B21]">
                Your Cart
              </Link>
            </li>
            <li>
              <Link href="/orders" className="hover:text-[#F26B21]">
                My Orders
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:text-[#F26B21]">
                Account Settings
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#202020]">
            Supported Cities
          </h3>
          <p className="mt-3 text-xs leading-relaxed">
            Bengaluru, Mumbai, Delhi, Hyderabad, Pune, and Chennai.
          </p>
        </div>
      </div>

      <div className="mx-auto mt-8 flex max-w-7xl flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-6 text-xs text-[#747474]">
        <span>© 2026 Twiggy Genie</span>
        <span>Built with strict server-side guardrails</span>
      </div>
    </footer>
  );
}
