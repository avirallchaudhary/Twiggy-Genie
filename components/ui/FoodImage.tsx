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
  priority?: boolean;
}

export function FoodImage({
  label,
  fallbackLabel,
  alt,
  className = "",
  sizes = "(max-width: 768px) 160px, 320px",
  priority = false,
}: FoodImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = getFoodImageSrc(label, fallbackLabel);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-stone-100 via-orange-50 to-amber-50 p-2 text-center ${className}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6 text-[#F26B21]/75"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M5 12h14a7 7 0 0 1-14 0Z" />
          <path d="M9 8.5c0-1 .8-1.5.8-2.5M12 8.5c0-1 .8-1.5.8-2.5M15 8.5c0-1 .8-1.5.8-2.5" strokeLinecap="round" />
        </svg>
        <span className="mt-1 line-clamp-1 text-[10px] font-semibold text-stone-600">
          {label}
        </span>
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
        priority={priority}
        loading={priority ? "eager" : "lazy"}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`object-cover object-center transition-opacity duration-200 ${
          loaded ? "opacity-100" : "opacity-0"
        } ${className}`}
      />
    </>
  );
}
