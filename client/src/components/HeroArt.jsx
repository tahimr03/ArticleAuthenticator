// Hand-drawn style illustration: a stack of papers under a magnifying glass with a check seal.
export default function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 220 180" aria-hidden="true" focusable="false">
      <g transform="rotate(-8 90 95)">
        <rect x="38" y="38" width="104" height="128" rx="10" fill="#E9DFCC" />
      </g>
      <g transform="rotate(4 100 90)">
        <rect x="52" y="26" width="104" height="128" rx="10" fill="#F6F1E7" />
        <rect x="68" y="48" width="58" height="7" rx="3.5" fill="#1D1B18" />
        <rect x="68" y="64" width="72" height="5" rx="2.5" fill="#C9BCA6" />
        <rect x="68" y="76" width="66" height="5" rx="2.5" fill="#C9BCA6" />
        <rect x="68" y="88" width="72" height="5" rx="2.5" fill="#C9BCA6" />
        <rect x="68" y="100" width="44" height="5" rx="2.5" fill="#C9BCA6" />
        <rect x="68" y="118" width="72" height="5" rx="2.5" fill="#C9BCA6" />
        <rect x="68" y="130" width="52" height="5" rx="2.5" fill="#C9BCA6" />
      </g>
      <circle cx="150" cy="104" r="30" fill="none" stroke="#F6F1E7" strokeWidth="9" />
      <circle cx="150" cy="104" r="25" fill="#F6F1E7" fillOpacity="0.18" />
      <path d="M172 126l22 22" stroke="#F6F1E7" strokeWidth="11" strokeLinecap="round" />
      <circle cx="176" cy="44" r="20" fill="#B9C7A9" />
      <path d="M167 44l6 6 12-13" fill="none" stroke="#1D1B18" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
