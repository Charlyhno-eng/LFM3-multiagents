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
export default function Robots() {
  return (
    <svg
      className="w-[345px] max-w-full mx-auto"
      viewBox="0 0 360 148"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="shadow">
          <stop stopColor="#675295" stopOpacity=".23" />
          <stop offset="1" stopColor="#826dbd" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d="M60 94 Q104 22 180 65 Q256 22 300 94"
        fill="none"
        stroke="#afa3ef"
        strokeDasharray="3 6"
        strokeLinecap="round"
        strokeWidth="2"
      />
      {[57, 180, 303].map((x) => (
        <ellipse
          key={x}
          cx={x}
          cy={x === 180 ? 123 : 134}
          rx={x === 180 ? 52 : 37}
          ry="7"
          fill="url(#shadow)"
        />
      ))}
      <Bot x={57} y={93} i={1} s={0.72} angle={-11} />
      <Bot x={303} y={93} i={2} s={0.72} angle={11} />
      <Bot x={180} y={66} i={0} s={1.07} />
      {[
        [92, 23, 1],
        [259, 103, 0.6],
        [332, 45, 0.8],
        [109, 115, 0.55],
        [234, 21, 0.55],
      ].map(([x, y, s]) => (
        <path
          key={x}
          transform={`translate(${x} ${y}) scale(${s})`}
          d="M0 -10 Q1 -1 9 0 Q1 1 0 10 Q-1 1 -9 0 Q-1 -1 0 -10"
          fill="#9a80ff"
        />
      ))}
    </svg>
  );
}
