export default function StreamerEffectIcon({ name, ...props }) {
  const shapes = {
    rose: (
      <>
        <path d="m19 14-3-4 1-5 5 1 4-2 4 4-1 5-5 4Z" fill="currentColor" />
        <path d="m22 9-3 2 4 2 3-4M22 17v12m0-5c-5 0-8-3-8-5 5 0 8 2 8 5m0 3c4 0 7-2 8-5-5 0-8 2-8 5" />
      </>
    ),
    donut: (
      <>
        <path
          d="M28 16A12 12 0 1 1 4 16a12 12 0 0 1 24 0ZM20 16a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z"
          fill="currentColor"
          fillRule="evenodd"
          fillOpacity=".2"
        />
        <path d="m7 11 3 1m8-5 1 3m6 5-3 1M10 21l-1 2m10 1 2-2" />
      </>
    ),
    cap: (
      <>
        <path d="M5 20V15a11 11 0 0 1 22 0v7L16 19Z" fill="currentColor" fillOpacity=".2" />
        <path d="M5 20 2 24c7 4 14 3 21-1l4-1M16 4v15m-5-8h4" />
      </>
    ),
    glasses: (
      <>
        <path
          d="m3 12 1 10h9l2-8h2l2 8h9l1-10ZM6 12l6 10m9-10 6 10"
          fill="currentColor"
          fillOpacity=".2"
        />
        <path d="M3 12 1 9m28 3 2-3" />
      </>
    ),
    heart: (
      <>
        <path
          d="M16 28S2 20 2 12c0-7 10-9 14-2 4-7 14-5 14 2 0 8-14 16-14 16Z"
          fill="currentColor"
          fillOpacity=".25"
        />
        <path d="m11 3 2 3h6l2-3M10 15h1m10 0h1m-10 5c2 2 6 2 8 0" />
      </>
    ),
    galaxy: (
      <>
        <ellipse cx="16" cy="16" rx="14" ry="8" transform="rotate(-30 16 16)" />
        <ellipse cx="16" cy="16" rx="10" ry="5" transform="rotate(-30 16 16)" />
        <path d="M20 15c-1-5-8-4-8 1 0 4 7 5 9 1" />
        <circle cx="16" cy="16" r="2" fill="currentColor" />
      </>
    ),
    follow: (
      <>
        <circle cx="12" cy="10" r="6" />
        <path d="M2 28v-4a10 10 0 0 1 18-6m6-7v12m-6-6h12" />
      </>
    ),
    dice: (
      <>
        <rect x="4" y="4" width="24" height="24" rx="5" />
        <path d="M10 10h.1M22 10h.1M16 16h.1M10 22h.1M22 22h.1" strokeWidth="4" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="13" width="22" height="16" rx="3" fill="currentColor" fillOpacity=".15" />
        <path d="M10 13V8a6 6 0 0 1 12 0v5m-6 7v3" />
      </>
    ),
    eye: (
      <>
        <path d="M1 16S7 6 16 6s15 10 15 10-6 10-15 10S1 16 1 16Z" />
        <circle cx="16" cy="16" r="5" />
      </>
    ),
    undo: (
      <>
        <path d="M8 10h10a10 10 0 0 1 0 20M8 2 1 10l7 8" />
      </>
    ),
    minus: (
      <>
        <circle cx="16" cy="16" r="13" />
        <path d="M8 16h16" />
      </>
    ),
    gg: (
      <text
        x="16"
        y="22"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontSize="18"
        fontWeight="900"
      >
        GG
      </text>
    ),
    spark: (
      <path d="m16 2 4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="currentColor" fillOpacity=".2" />
    )
  }
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={name}
      {...props}
    >
      {shapes[name] || shapes.spark}
    </svg>
  )
}
