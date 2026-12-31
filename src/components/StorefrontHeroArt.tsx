import { useId } from "react";

export default function StorefrontHeroArt() {
  const id = useId();
  const paint = (name: string) => "url(#" + id + "-" + name + ")";
  return <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-[39%] sm:w-[47%]">
    <svg viewBox="0 0 520 360" focusable="false" className="h-full w-full overflow-hidden" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={id + "-shirt"} x2="1" y2="1"><stop stopColor="#FFFEF4" /><stop offset="1" stopColor="#B9E0FB" /></linearGradient>
        <linearGradient id={id + "-blue"} x2="1" y2="1"><stop stopColor="#85C8F5" /><stop offset="1" stopColor="#3979B8" /></linearGradient>
        <linearGradient id={id + "-amber"} x2="1" y2="1"><stop stopColor="#FFE3A0" /><stop offset="1" stopColor="#F2A52D" /></linearGradient>
        <linearGradient id={id + "-screen"} x2="1" y2="1"><stop stopColor="#C6ECFF" /><stop offset="1" stopColor="#3F83C4" /></linearGradient>
      </defs>
      <ellipse cx="284" cy="304" rx="222" ry="32" fill="#78B3E4" opacity=".22" />
      <ellipse cx="284" cy="298" rx="188" ry="18" fill="#0B3C70" opacity=".3" />
      <circle cx="319" cy="158" r="135" fill="#8CCAF5" opacity=".1" />
      <circle cx="319" cy="158" r="104" fill="none" stroke="#BCE5FF" strokeOpacity=".15" />
      <path d="m99 94 5-14 5 14 14 5-14 5-5 14-5-14-14-5zm345 109 4-10 4 10 10 4-10 4-4 10-4-10-10-4z" fill="#FFD37B" />
      <circle cx="414" cy="54" r="5" fill="#A4D8F7" /><circle cx="112" cy="241" r="4" fill="#A4D8F7" />
      <path d="m451 112 12-7m-14 20 14 1M152 55l-9-12m-4 24-14-3" fill="none" stroke="#BCE5FF" strokeWidth="3" strokeLinecap="round" opacity=".65" />
      <g transform="translate(118 37) rotate(-12 108 132)" stroke="#164F82" strokeWidth="3.5" strokeLinejoin="round">
        <path d="m69 24-29 14-35 43 35 27 19-21-5 149h125l-5-149 19 21 35-27-35-43-29-14c-9 17-46 17-55 0z" fill="#0A3C6B" opacity=".2" stroke="none" transform="translate(5 9)" />
        <path d="m69 24-29 14-35 43 35 27 19-21-5 149h125l-5-149 19 21 35-27-35-43-29-14c-9 17-46 17-55 0z" fill={paint("shirt")} />
        <path d="M69 24c6 35 49 35 55 0" fill="none" stroke="#77A9CF" />
        <path d="M41 40 61 77m112 0 20-37M58 222h117" fill="none" stroke="#8DB9D9" strokeWidth="2.5" />
        <path d="m62 88 8 112m99-112-9 112" fill="none" stroke="#FFF" strokeWidth="4" strokeOpacity=".6" />
        <rect x="82" y="91" width="47" height="43" rx="12" fill={paint("blue")} stroke="none" />
        <path d="m93 113 8 8 16-18" fill="none" stroke="#EFFAFF" strokeWidth="5" strokeLinecap="round" />
        <path d="m57 182 23 7m76-19 16-5" fill="none" stroke="#92BFDF" strokeWidth="2" />
      </g>
      <g transform="rotate(12 375 168)">
        <rect x="330" y="63" width="96" height="191" rx="22" fill="#0B3C70" opacity=".25" transform="translate(5 8)" />
        <rect x="330" y="63" width="96" height="191" rx="22" fill="#D8EDFC" stroke="#103F6C" strokeWidth="4" />
        <rect x="338" y="72" width="80" height="173" rx="16" fill={paint("screen")} />
        <rect x="355" y="76" width="46" height="9" rx="4.5" fill="#174F7B" />
        <path d="m344 174 68-64v52l-66 65z" fill="#DBF6FF" opacity=".35" />
        <circle cx="378" cy="218" r="12" fill="#DAF0FF" opacity=".6" /><path d="M365 237h26" stroke="#236897" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g transform="translate(289 153) rotate(9 76 68)" stroke="#103F6C" strokeWidth="4">
        <path d="M20 69V49a56 56 0 0 1 112 0v20" fill="none" strokeWidth="14" />
        <path d="M20 45a56 56 0 0 1 111 0" fill="none" stroke="#8ACCF7" strokeWidth="5" />
        <rect x="9" y="52" width="32" height="63" rx="15" fill={paint("amber")} /><rect x="111" y="52" width="32" height="63" rx="15" fill={paint("amber")} />
        <path d="M25 65v36m101-36v36" stroke="#FFF1CB" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g transform="translate(171 199) rotate(11 66 54)" stroke="#6E3B29" strokeWidth="3" strokeLinejoin="round">
        <rect width="101" height="111" rx="10" fill="#9B6348" />
        <path d="M8 9h39v38H8zm47 0h38v38H55zM8 55h39v38H8zm47 0h38v38H55z" fill="#B88260" />
        <path d="M13 15h28m20 0h26M13 61h28m20 0h26" stroke="#E4B393" strokeWidth="3" strokeLinecap="round" />
        <path d="m-7 73 17-10 19 13 18-11 19 12 19-11 23 12v38H-7z" fill="#A7D8F5" stroke="#174F82" />
        <path d="M-7 89h115v27H-7z" fill={paint("amber")} stroke="#A6691F" /><path d="M28 102h44" stroke="#FFF3D3" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g transform="translate(306 276) rotate(-14 54 15)" stroke="#A96619" strokeWidth="3" strokeLinejoin="round">
        <path d="m20 8-19-7 4 17-4 17 20-8m67-19 20-7-5 17 5 17-20-8" fill="#FFCF72" />
        <rect x="16" width="76" height="35" rx="17" fill={paint("amber")} /><path d="M36 4 50 31m6-29 15 29" stroke="#FFF1C9" strokeWidth="6" />
      </g>
    </svg>
  </div>;
}
