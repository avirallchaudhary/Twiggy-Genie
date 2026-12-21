"use client";

import { useState } from "react";
import Image from "next/image";
import { getFoodImageSrc } from "@/lib/food-images";

interface FoodImageProps {
  label: string;
  alt: string;
  className?: string;
  sizes?: string;
}

export function FoodImage({
  label,
  alt,
  className = "",
  sizes = "(max-width: 768px) 160px, 320px",
}: FoodImageProps) {
  const [failed, setFailed] = useState(false);
  const src = getFoodImageSrc(label);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-orange-100 via-amber-50 to-stone-100 text-xs font-semibold text-orange-700 ${className}`}
      >
        {label.slice(0, 14)}
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      onError={() => setFailed(true)}
      className={`object-cover object-center ${className}`}
    />
  );
}
