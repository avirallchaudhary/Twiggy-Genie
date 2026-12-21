import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchClient } from "@/components/SearchClient";

export const metadata: Metadata = {
  title: "Search Food — Twiggy Genie",
  description:
    "Search restaurants and dishes with exact budget, diet, spice, and allergen filters.",
};

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] p-8 text-sm text-[#747474]">
          Loading search...
        </div>
      }
    >
      <SearchClient />
    </Suspense>
  );
}
