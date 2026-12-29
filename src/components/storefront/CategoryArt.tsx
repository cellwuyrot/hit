import { useId, type CSSProperties, type ReactNode } from "react";

type Artwork = { background: string; shapes: ReactNode };

const artwork: Record<string, Artwork> = {
  "produkty-pitaniya": {
    background: "bg-amber-100",
    shapes: <>
      <path d="M22 18c-9 5-12 15-8 22l7-1c-2-5 0-10 5-14zm109 40c8-1 16 3 19 10l-6 4c-3-5-7-7-12-6z" fill="var(--art-amber)" opacity=".8" />
      <circle cx="87" cy="17" r="4" fill="var(--art-blue)" />
      <path d="m22 72 3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#FFF8E8" />
      <path d="M37 24h38l5 8-4 14 4 25-6 7H36l-6-7 4-25-4-14z" fill="var(--art-amber)" stroke="#984D10" strokeWidth="3" />
      <rect x="37" y="40" width="36" height="22" rx="8" fill="#FFF2CD" />
      <path d="m43 52 6-4 6 5 7-5 5 4M38 31h36m-38 39h40" fill="none" stroke="#984D10" strokeWidth="2.5" strokeLinecap="round" />
      <g transform="rotate(15 108 57)">
        <rect x="81" y="25" width="48" height="59" rx="8" fill="var(--art-blue)" stroke="#104E89" strokeWidth="3" />
        <rect x="88" y="32" width="34" height="45" rx="4" fill="var(--art-light)" />
        <path d="M105 34v41M90 47h30M90 62h30" stroke="#1764AD" strokeWidth="3" />
      </g>
    </>,
  },
  "tovary-dlya-doma": {
    background: "bg-sky-100",
    shapes: <>
      <path d="M131 33q-1-18 17-22 0 16-17 22m-4 0q1-12-9-17-4 11 9 17" fill="var(--art-blue)" opacity=".55" />
      <path d="M27 29h32m-24 8h19" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M96 35h29a8 8 0 0 1 0 22h-13" fill="none" stroke="#104E89" strokeWidth="6" />
      <path d="M79 29h41l-6 37a12 12 0 0 1-12 10h-7a12 12 0 0 1-12-10z" fill="var(--art-blue)" stroke="#104E89" strokeWidth="3" />
      <path d="M84 38h31" stroke="#BFE4FF" strokeWidth="3" strokeLinecap="round" />
      <rect x="29" y="52" width="66" height="23" rx="11" fill="var(--art-amber)" stroke="#9E570C" strokeWidth="3" />
      <rect x="23" y="70" width="77" height="20" rx="10" fill="var(--art-light)" stroke="#104E89" strokeWidth="3" />
      <path d="M78 52a10 10 0 0 1 0 21m8-3a10 10 0 0 1 0 19" fill="none" stroke="#104E89" strokeWidth="2.5" />
    </>,
  },
  elektronika: {
    background: "bg-blue-100",
    shapes: <>
      <path d="M113 28l16-9m-8 18 18-3M20 46l-9-5m13-3-7-10" fill="none" stroke="#1764AD" strokeWidth="2" strokeLinecap="round" opacity=".48" />
      <rect x="101" y="46" width="38" height="32" rx="8" transform="rotate(-13 120 62)" fill="var(--art-blue)" stroke="#104E89" strokeWidth="2.5" />
      <path d="M105 63q12 4 28-4" fill="none" stroke="#BFE4FF" strokeWidth="2" strokeLinecap="round" />
      <rect x="82" y="16" width="37" height="72" rx="9" transform="rotate(13 100 52)" fill="var(--art-blue)" stroke="#104E89" strokeWidth="3" />
      <rect x="88" y="24" width="25" height="53" rx="5" transform="rotate(13 100 52)" fill="var(--art-light)" />
      <path d="M32 64V51a26 26 0 0 1 52 0v13" fill="none" stroke="#104E89" strokeWidth="8" strokeLinecap="round" />
      <path d="M32 57h9v23h-9a7 7 0 0 1-7-7v-9a7 7 0 0 1 7-7zm52 0h-9v23h9a7 7 0 0 0 7-7v-9a7 7 0 0 0-7-7z" fill="var(--art-amber)" stroke="#104E89" strokeWidth="3" />
    </>,
  },
  "bytovaya-khimiya": {
    background: "bg-teal-100",
    shapes: <>
      <circle cx="31" cy="35" r="9" fill="#fff" fillOpacity=".55" stroke="#69ADAE" strokeWidth="2" />
      <circle cx="21" cy="56" r="4.5" fill="#fff" fillOpacity=".65" />
      <circle cx="139" cy="51" r="6.5" fill="#fff" fillOpacity=".65" stroke="#69ADAE" strokeWidth="1.5" />
      <path d="M74 24h-8v13h14l4-8h8v-7H74z" fill="var(--art-amber)" stroke="#104E89" strokeWidth="3" strokeLinejoin="round" />
      <path d="M64 37h15v11l10 12v23a7 7 0 0 1-7 7H50a7 7 0 0 1-7-7V68l21-20z" fill="var(--art-blue)" stroke="#104E89" strokeWidth="3" />
      <path d="M55 65h24v13H55z" fill="#DDF1FF" />
      <path d="M110 32v17m-8-8h16m5 17v11m-5-5h10" stroke="#267753" strokeWidth="3" strokeLinecap="round" />
      <rect x="87" y="75" width="42" height="15" rx="7" fill="var(--art-amber)" stroke="#984D10" strokeWidth="3" />
    </>,
  },
  "igry-dlya-kompanii": {
    background: "bg-orange-100",
    shapes: <>
      <path d="m24 48 5 4-2 6 6-2 4 5 2-6 6-2-5-4v-6l-6 3-6-3z" fill="var(--art-amber)" opacity=".6" />
      <circle cx="116" cy="24" r="12" fill="var(--art-blue)" stroke="#104E89" strokeWidth="2" />
      <circle cx="116" cy="24" r="6" fill="none" stroke="#D3EBFF" strokeWidth="1.5" strokeDasharray="2 2" />
      <path d="M129 43h10m-5-5v10M22 23h10m-5-5v10" stroke="#984D10" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      <rect x="39" y="22" width="43" height="58" rx="7" transform="rotate(-16 60 51)" fill="var(--art-light)" stroke="#104E89" strokeWidth="3" />
      <rect x="61" y="21" width="43" height="58" rx="7" transform="rotate(10 82 50)" fill="var(--art-white)" stroke="#104E89" strokeWidth="3" />
      <path d="m82 34 9 14-9 13-9-13z" fill="var(--art-blue)" />
      <rect x="92" y="58" width="32" height="32" rx="7" transform="rotate(13 108 74)" fill="var(--art-amber)" stroke="#984D10" strokeWidth="3" />
      <path d="M100 67h.1m8 7h.1m7 7h.1" stroke="#733D10" strokeWidth="4" strokeLinecap="round" />
    </>,
  },
};

const fallback: Artwork = {
  background: "bg-blue-100",
  shapes: <path d="m49 39 31-15 31 15v31L80 85 49 70zm0 0 31 15 31-15M80 54v31" fill="var(--art-light)" stroke="#104E89" strokeWidth="3" strokeLinejoin="round" />,
};

export function getCategoryArtwork(slug: string): Artwork {
  return artwork[slug] ?? fallback;
}

export function CategoryArt({ shapes }: { shapes: ReactNode }) {
  const id = useId();
  const palette = {
    "--art-blue": `url(#${id}-blue)`,
    "--art-amber": `url(#${id}-amber)`,
    "--art-light": `url(#${id}-light)`,
    "--art-white": `url(#${id}-white)`,
  } as CSSProperties;
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 160 105" className="h-full w-full overflow-visible" style={palette}>
      <defs>
        <linearGradient id={`${id}-blue`} x1="0%" y1="0%" x2="95%" y2="100%">
          <stop stopColor="#85C6FA" /><stop offset=".52" stopColor="#4384C1" /><stop offset="1" stopColor="#104E89" />
        </linearGradient>
        <linearGradient id={`${id}-amber`} x1="0%" y1="0%" x2="100%" y2="90%">
          <stop stopColor="#FFE5A0" /><stop offset=".52" stopColor="#FFBF53" /><stop offset="1" stopColor="#D47F0C" />
        </linearGradient>
        <linearGradient id={`${id}-light`} x1="0%" y1="0%" x2="85%" y2="100%">
          <stop stopColor="#E0F5FF" /><stop offset="1" stopColor="#72B8EA" />
        </linearGradient>
        <linearGradient id={`${id}-white`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop stopColor="#FFF" /><stop offset="1" stopColor="#DAEAF8" />
        </linearGradient>
        <radialGradient id={`${id}-halo`}>
          <stop stopColor="#FFF" stopOpacity=".9" /><stop offset="1" stopColor="#FFF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="85" cy="54" rx="72" ry="51" fill={`url(#${id}-halo)`} />
      <ellipse cx="82" cy="92" rx="59" ry="8" fill="#104E89" opacity=".12" />
      <ellipse cx="83" cy="92" rx="43" ry="3" fill="#104E89" opacity=".12" />
      {shapes}
    </svg>
  );
}
