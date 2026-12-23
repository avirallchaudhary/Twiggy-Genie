"use client";

import { useState } from "react";
import Image from "next/image";
import { getFoodImageSrc } from "@/lib/food-images";

interface FoodImageProps {
  label: string;
  fallbackLabel?: string;
  alt: string;
  className?: string;
  sizes?: string;
}

export function FoodImage({
  label,
  fallbackLabel,
  alt,
  className = "",
  sizes = "(max-width: 768px) 160px, 320px",
}: FoodImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = getFoodImageSrc(label, fallbackLabel);

  if (failed) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-orange-100 via-amber-50 to-stone-100 text-xs font-semibold text-orange-700 ${className}`}
      >
        {label.slice(0, 14)}
      </div>
    );
  }

  return (
    <>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-stone-200/70"
        />
      )}
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`object-cover object-center transition-opacity duration-200 ${
          loaded ? "opacity-100" : "opacity-0"
        } ${className}`}
      />
    </>
  );
}
