import { Suspense } from "react";
import { connection } from "next/server";
import { GroupOrderClient } from "@/components/GroupOrderClient";
import { getGroupOrderView } from "@/lib/group-orders";
import { getMenu } from "@/lib/search";

async function GroupTokenContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  const view = await getGroupOrderView(token);
  const menu = view.ok ? getMenu(view.group.restaurantId) : null;
  const dishes =
    menu?.dishes.map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      veg_type: d.veg_type,
      allergens: d.allergens,
    })) ?? [];

  return <GroupOrderClient shareToken={token} menuDishes={dishes} />;
}

export default function GroupTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] p-8">
          <div className="mx-auto h-48 max-w-4xl animate-pulse rounded-2xl border border-stone-200 bg-white" />
        </div>
      }
    >
      <GroupTokenContent params={params} />
    </Suspense>
  );
}
