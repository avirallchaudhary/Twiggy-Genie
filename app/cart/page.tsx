import type { Metadata } from "next";
import { CartPageClient } from "@/components/CartPageClient";

export const metadata: Metadata = {
  title: "Cart — Twiggy Genie",
  description: "Review your items and proceed to order preview and checkout.",
};

export default function CartPage() {
  return <CartPageClient />;
}
