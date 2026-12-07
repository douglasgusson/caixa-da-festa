import { useId } from 'react';

export interface BrandLogoProps {
  className?: string;
  alt?: string;
}

/**
 * Renders the "Barraca da Quermesse" vector brand mark at any size.
 */
export function BrandLogo({ className = 'h-9 w-9', alt }: BrandLogoProps) {
  const gradientId = useId();
  const isDecorative = !alt;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      fill="none"
      className={className}
      role={isDecorative ? undefined : 'img'}
      aria-label={alt}
      aria-hidden={isDecorative ? true : undefined}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="0"
          y1="0"
          x2="512"
          y2="512"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#2547c8" />
          <stop offset="100%" stopColor="#172e8a" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${gradientId})`} />
      <path
        d="M96 140C96 122 110 108 128 108H384C402 108 416 122 416 140L432 212H80L96 140Z"
        fill="#ffffff"
      />
      <path d="M168 108H224L216 212H152L168 108Z" fill="#f59e0b" />
      <path d="M288 108H344L360 212H296L288 108Z" fill="#f59e0b" />
      <circle cx="116" cy="212" r="36" fill="#ffffff" />
      <circle cx="186" cy="212" r="36" fill="#f59e0b" />
      <circle cx="256" cy="212" r="36" fill="#ffffff" />
      <circle cx="326" cy="212" r="36" fill="#f59e0b" />
      <circle cx="396" cy="212" r="36" fill="#ffffff" />
      <rect x="112" y="240" width="288" height="164" rx="28" fill="#ffffff" fillOpacity="0.16" />
      <rect x="132" y="264" width="248" height="118" rx="20" fill="#ffffff" />
      <rect x="156" y="286" width="124" height="26" rx="10" fill="#dbeafe" />
      <rect x="156" y="326" width="84" height="32" rx="10" fill="#eff6ff" />
      <rect x="252" y="326" width="44" height="32" rx="10" fill="#bfdbfe" />
      <circle cx="348" cy="330" r="42" fill="#fbbf24" />
      <circle cx="348" cy="330" r="32" fill="#f59e0b" />
      <path
        d="M334 330L344 340L364 318"
        stroke="#ffffff"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
