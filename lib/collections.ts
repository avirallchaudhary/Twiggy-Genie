export interface CuratedCollection {
  id: string;
  title: string;
  subtitle: string;
  imageLabel: string;
  params: Record<string, string>;
}

export const CURATED_COLLECTIONS: CuratedCollection[] = [
  {
    id: "best-biryani",
    title: "Best biryani near you",
    subtitle: "Top rated biryani spots",
    imageLabel: "biryani",
    params: { cuisine: "Biryani" },
  },
  {
    id: "light-healthy",
    title: "Light and healthy",
    subtitle: "Healthy vegetarian picks",
    imageLabel: "healthy",
    params: { cuisine: "Healthy", vegType: "veg" },
  },
  {
    id: "sweet-tooth",
    title: "Sweet tooth",
    subtitle: "Desserts & quick treats",
    imageLabel: "desserts",
    params: { cuisine: "Desserts" },
  },
];

export function getCollectionById(id: string): CuratedCollection | undefined {
  return CURATED_COLLECTIONS.find((c) => c.id === id);
}

export function buildCollectionHref(
  collection: CuratedCollection,
  city: string
): string {
  const qs = new URLSearchParams({
    ...collection.params,
    collection: collection.id,
    city,
  });
  return `/search?${qs.toString()}`;
}
