import type { ReactElement } from 'react'
import { XWORKMATE_BRAND_METADATA } from './brand-tokens.js'

export interface BrandMarkProps {
  size?: number
  className?: string
}

export interface BrandNameProps {
  showTagline?: boolean
  className?: string
}

/** Inline Worky-Bot mascot SVG matching assets/xworkmate-logo.svg. */
export function XWorkmateBrandMark({ size = 24, className }: BrandMarkProps): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={XWORKMATE_BRAND_METADATA.name}
      data-xw-brand-mark="xworkmate"
    >
      <rect width="512" height="512" rx="136" fill="#FFF7ED" />
      <g transform="translate(64, 48) scale(1.92)">
        <rect x="24" y="74" width="20" height="42" rx="10" fill="#F97316" />
        <rect x="156" y="74" width="20" height="42" rx="10" fill="#F97316" />
        <rect x="38" y="46" width="124" height="104" rx="46" fill="#F97316" />
        <rect x="52" y="62" width="96" height="66" rx="26" fill="#FFFFFF" />
        <circle cx="80" cy="94" r="7" fill="#C2410C" />
        <circle cx="120" cy="94" r="7" fill="#C2410C" />
        <rect x="88" y="112" width="24" height="8" rx="4" fill="#FDBA74" />
      </g>
      <g transform="translate(396, 396)">
        <rect width="80" height="80" rx="22" fill="#FFFFFF" fillOpacity="0.96" />
        <rect x="14" y="14" width="22" height="22" rx="6" fill="#0B57D0" />
        <rect x="44" y="14" width="22" height="22" rx="6" fill="#0F172A" />
        <rect x="14" y="44" width="22" height="22" rx="6" fill="#0F172A" />
        <rect x="44" y="44" width="22" height="22" rx="6" fill="#0B57D0" />
      </g>
    </svg>
  )
}

/** Render XWorkmate brand title (and optional distro tagline). */
export function XWorkmateBrandName({ showTagline = false, className }: BrandNameProps): ReactElement {
  return (
    <span className={className} data-xw-brand-name="xworkmate">
      <span style={{ fontWeight: 600, letterSpacing: '-0.01em' }}>
        {XWORKMATE_BRAND_METADATA.displayName}
      </span>
      {showTagline && (
        <span style={{ marginLeft: 8, fontSize: 12, opacity: 0.72 }}>
          {XWORKMATE_BRAND_METADATA.tagline}
        </span>
      )}
    </span>
  )
}
