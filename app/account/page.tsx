import { Suspense } from "react";
import type { Metadata } from "next";
import { AccountClient } from "@/components/AccountClient";

export const metadata: Metadata = {
  title: "Account — Twiggy Genie",
  description:
    "Manage your profile, delivery address, dietary preferences, allergens, and orders.",
};

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] p-8 text-sm text-[#747474]">
          Loading account...
        </div>
      }
    >
      <AccountClient />
    </Suspense>
  );
}
