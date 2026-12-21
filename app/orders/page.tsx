import type { Metadata } from "next";
import { OrdersClient } from "@/components/OrdersClient";

export const metadata: Metadata = {
  title: "My Orders — Twiggy Genie",
  description: "View your past and active food orders.",
};

export default function OrdersPage() {
  return <OrdersClient />;
}
