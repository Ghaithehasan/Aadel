interface BrandLogoProps {
  dark?: boolean;
  showTagline?: boolean;
}

export function BrandLogo({ dark = false, showTagline = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg className="h-10 w-10 shrink-0" viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill={dark ? "#FFFFFF" : "#14283F"} />
        <rect x="10" y="13" width="20" height="5" rx="2.5" fill={dark ? "#14283F" : "#FFFFFF"} />
        <rect x="10" y="22" width="20" height="5" rx="2.5" fill="#059669" />
      </svg>
      <span className="leading-tight">
        <strong className="flex items-baseline gap-1.5 text-xl font-bold">
          <span>عادل</span>
          <span className="en text-xs font-semibold tracking-wide opacity-70">AADEL</span>
        </strong>
        {showTagline ? (
          <span className="block text-xs opacity-75">خطوتك الأكاديمية القادمة، أوضح.</span>
        ) : null}
      </span>
    </span>
  );
}
