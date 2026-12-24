import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
  responsiveCompact?: boolean;
  dark?: boolean;
}

export function BrandLogo({
  href = "/",
  compact = false,
  responsiveCompact = false,
  dark = false,
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      aria-label="Twiggy Genie Home"
      className="inline-flex shrink-0 items-center gap-2.5 transition-opacity hover:opacity-90"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- Preserve original animated GIF frames without static optimization */}
      <img
        src="/branding/twiggy-genie-logo.gif"
        alt=""
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-xl object-contain"
      />
      {!compact && (
        <span
          className={`text-lg font-extrabold tracking-tight ${
            responsiveCompact ? "hidden sm:inline" : ""
          } ${dark ? "text-[#FBF8F3]" : "text-[#2C1810]"}`}
        >
          Twiggy <span className="text-[#EA580C]">Genie</span>
        </span>
      )}
    </Link>
  );
}
