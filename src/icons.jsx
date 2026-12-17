// Small line icons drawn with SVG so they never fall back to colored emoji glyphs.
export function ArrowIcon({ up }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor"
      strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {up ? <path d="M5 8.5V1.5M2 4.5l3-3 3 3" /> : <path d="M5 1.5v7M2 5.5l3 3 3-3" />}
    </svg>
  )
}

export function CrossIcon() {
  return (
    <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor"
      strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <path d="M2 2l6 6M8 2l-6 6" />
    </svg>
  )
}
