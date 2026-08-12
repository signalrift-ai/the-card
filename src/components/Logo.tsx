import { useId } from 'react';

/**
 * The brand mark, rebuilt as vector so it scales and themes cleanly: two stacked
 * cards with the return swoosh sweeping behind them and breaking out front as an
 * arrow. Geometry and colours follow the supplied logo sheet.
 */
export function LogoMark({ size = 40, animated = false }: { size?: number; animated?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const cardGrad = `cg-${uid}`;
  const backGrad = `bg-${uid}`;
  const swooshGrad = `sg-${uid}`;
  const sheen = `sh-${uid}`;

  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-label="THE CARD"
    >
      <defs>
        <linearGradient id={cardGrad} x1="30" y1="28" x2="92" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1E4FD8" />
          <stop offset="1" stopColor="#082A6B" />
        </linearGradient>
        <linearGradient id={backGrad} x1="22" y1="22" x2="84" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#48C4FF" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id={swooshGrad} x1="18" y1="90" x2="110" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="0.6" stopColor="#00A8F0" />
          <stop offset="1" stopColor="#00C2FF" />
        </linearGradient>
        <linearGradient id={sheen} x1="34" y1="30" x2="70" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Swoosh tail — passes behind the cards */}
      <path
        d="M18 60C17 82 40 94 64 89C78 86 88 79 94 71"
        stroke={`url(#${swooshGrad})`}
        strokeWidth="9"
        strokeLinecap="round"
      >
        {animated && (
          <animate attributeName="stroke-dasharray" from="0 200" to="200 0" dur="0.9s" fill="freeze" />
        )}
      </path>

      <g transform="rotate(-16 60 50)">
        {/* Back card */}
        <rect x="20" y="20" width="62" height="42" rx="8" fill={`url(#${backGrad})`} opacity="0.92" />
        {/* Front card */}
        <rect x="31" y="27" width="62" height="42" rx="8" fill={`url(#${cardGrad})`} />
        <rect x="31" y="27" width="62" height="42" rx="8" fill={`url(#${sheen})`} />

        {/* Chip */}
        <rect x="39" y="40" width="15" height="12" rx="2.6" fill="#DCE4F2" />
        <path d="M46.5 40v12M39 46h15" stroke="#9BA9C4" strokeWidth="1.1" />

        {/* Contactless waves */}
        <g stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none">
          <path d="M75 38a7 7 0 0 1 0 10" />
          <path d="M79.5 34.5a13 13 0 0 1 0 17" />
          <path d="M84 31a19 19 0 0 1 0 24" />
        </g>
      </g>

      {/* Arrow head — breaks out in front of the cards */}
      <path d="M110 52L85.6 63.9L102.4 78.1Z" fill={`url(#${swooshGrad})`} />
    </svg>
  );
}

/** Type lockup: light letterspaced THE over a cyan rule, then a heavy CARD. */
export function Wordmark({
  size = 'md',
  onDark = false,
}: {
  size?: 'md' | 'lg';
  onDark?: boolean;
}) {
  return (
    <span className={`wordmark${size === 'lg' ? ' wordmark--lg' : ''}${onDark ? ' wordmark--onDark' : ''}`}>
      <span className="wordmark__the">The</span>
      <span className="wordmark__card">Card</span>
    </span>
  );
}

export function BrandLockup({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <div className="brand-lockup">
      <LogoMark size={size === 'lg' ? 96 : 56} />
      <Wordmark size={size} />
    </div>
  );
}
