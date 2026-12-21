import type { Metadata } from "next";
import { CheckoutClient } from "@/components/CheckoutClient";

export const metadata: Metadata = {
  title: "Checkout — Twiggy Genie",
  description: "Preview itemized bill and confirm your order.",
};

export default function CheckoutPage() {
  return <CheckoutClient />;
}
