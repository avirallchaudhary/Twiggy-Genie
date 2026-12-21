import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
}

export function BrandLogo({ href = "/", compact = false }: BrandLogoProps) {
  return (
    <Link
      href={href}
      className="inline-flex shrink-0 items-center gap-2.5 text-[#202020] transition-opacity hover:opacity-90"
    >
      <svg
        viewBox="0 0 32 32"
        className="h-8 w-8 shrink-0"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="9" fill="#F26B21" />
        <path
          d="M9 17.5h14a7 7 0 0 1-14 0Z"
          fill="#FFFFFF"
        />
        <path
          d="M12.5 13c0-1.4 1-2 1-3.2M16 13c0-1.4 1-2 1-3.2M19.5 13c0-1.4 1-2 1-3.2"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <span className="text-lg font-extrabold tracking-tight text-[#202020]">
          Twiggy <span className="text-[#F26B21]">Genie</span>
        </span>
      )}
    </Link>
  );
}
