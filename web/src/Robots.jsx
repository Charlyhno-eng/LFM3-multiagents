import React from "react";
const colors = [
  ["#bcb0ff", "#7654ef", "#5030ba"],
  ["#93e7dc", "#26bdb0", "#098b88"],
  ["#ffce98", "#ff9953", "#e36630"],
  ["#a8cdff", "#638cf8", "#3254b8"],
];
function Bot({ x, y, i, s = 1, angle = 0 }) {
  const [light, mid, dark] = colors[i % 4];
  const id = React.useId().replaceAll(":", "");
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(${angle})`}>
      <defs>
        <radialGradient id={id} cx=".38" cy=".12" r=".92">
          <stop stopColor={light} />
          <stop offset=".68" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
        <linearGradient id={id + "eye"} x2="0" y2="1">
          <stop stopColor="#161432" />
          <stop offset="1" stopColor="#393652" />
        </linearGradient>
      </defs>
      <g fill={"url(#" + id + ")"} stroke={dark} strokeWidth=".7">
        <path d="M0 -25V-42" strokeWidth="4" />
        <circle cy="-44" r="6" />
        <rect x="-49" y="-10" width="98" height="23" rx="9" />
        <rect x="-42" y="-32" width="84" height="68" rx="26" />
        <path
          d="M-31 -22 Q-25 -29 -12 -28"
          fill="none"
          stroke="white"
          opacity=".55"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <rect
          x="-34"
          y="-19"
          width="68"
          height="45"
          rx="19"
          fill={"url(#" + id + "eye)"}
          stroke={light}
          strokeWidth="1.6"
        />
      </g>
      <g fill="#fff">
        {[-14, 14].map((dx) => (
          <rect key={dx} x={dx - 4} y="-6" width="8" height="15" rx="4" />
        ))}
        <path
          d="M-5 11 Q0 16 5 11"
          stroke="white"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}
export function Avatar({ i = 0 }) {
  return (
    <svg width="37" height="37" viewBox="-54 -52 108 100">
      <Bot x={0} y={0} i={i} />
    </svg>
  );
}

export function Crew() {
  return (
    <svg className="crew" aria-hidden="true" viewBox="0 0 260 126">
      <g fill="none" stroke="#ad95ff" strokeOpacity=".35" strokeDasharray="3 5">
        <ellipse
          cx="130"
          cy="68"
          rx="125"
          ry="38"
          transform="rotate(-11 130 68)"
        />
        <ellipse
          cx="130"
          cy="68"
          rx="110"
          ry="44"
          transform="rotate(13 130 68)"
        />
      </g>
      <path fill="#94efdf" d="M37 18l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" />
      <path fill="#d9caff" d="M220 8l2 9 9 2-9 2-2 9-2-9-9-2 9-2Z" />
      <Bot x={55} y={80} i={1} s={0.59} angle={-14} />
      <Bot x={204} y={76} i={2} s={0.63} angle={14} />
      <Bot x={129} y={58} i={0} s={0.96} />
    </svg>
  );
}
