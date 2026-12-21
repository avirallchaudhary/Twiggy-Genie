import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderDetailClient } from "@/components/OrderDetailClient";

export const metadata: Metadata = {
  title: "Track Order — Twiggy Genie",
  description: "Live order status timeline and details.",
};

async function OrderDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderDetailClient orderId={id} />;
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] p-8 text-sm text-[#747474]">
          Loading order details...
        </div>
      }
    >
      <OrderDetailLoader params={params} />
    </Suspense>
  );
}
