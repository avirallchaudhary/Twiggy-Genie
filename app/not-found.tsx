import Link from "next/link";
import { AppFooter } from "@/components/AppFooter";
import { BrandLogo } from "@/components/BrandLogo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
      <header className="glass-header border-b border-[#E7DFD4]/80 px-4 py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <BrandLogo />
          <Link
            href="/search"
            className="inline-flex min-h-[40px] items-center rounded-full border border-[#E7DFD4] bg-[#FFFDF9] px-4 text-xs font-semibold text-[#2C1810] hover:border-[#EA580C] hover:text-[#EA580C]"
          >
            Browse Food
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-16">
        <div className="w-full rounded-3xl border border-[#E7DFD4] bg-[#FFFDF9] p-8 text-center shadow-sm">
          <span className="inline-flex rounded-full bg-orange-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#EA580C]">
            404 · Not Found
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#2C1810]">
            This page wandered off the menu.
          </h1>
          <p className="mt-2 text-sm text-[#6B5E57]">
            Try heading back to Home or searching for popular dishes like Masala
            Dosa (₹272), Paneer Biryani (₹286), or Gulab Jamun (₹156).
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#EA580C] px-6 text-sm font-bold text-white transition-colors hover:bg-[#c2410c]"
            >
              Go Home
            </Link>
            <Link
              href="/search"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#E7DFD4] bg-[#FBF8F3] px-6 text-sm font-semibold text-[#2C1810] transition-colors hover:border-[#EA580C] hover:text-[#EA580C]"
            >
              Search Menu
            </Link>
          </div>
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
