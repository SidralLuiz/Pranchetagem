export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="46" height="46" rx="14" fill="#173f35" />
      <path d="M9 10h30v28H9zM24 10v28M9 24h30" fill="none" stroke="#f5f4ed" strokeOpacity=".22" strokeWidth="1.2" />
      <path d="M17 36V12h8a7 7 0 1 1 0 14h-8" fill="none" stroke="#f5f4ed" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4.2" />
      <path className="brand-route" d="M25 30c3 .2 4.5 2 7 4.8" fill="none" stroke="#f07850" strokeLinecap="round" strokeWidth="2.3" />
      <circle className="brand-ball" cx="33" cy="35" r="3.3" fill="#f07850" />
    </svg>
  )
}
