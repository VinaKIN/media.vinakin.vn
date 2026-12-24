import { useId } from "react";
import { finishes } from "../../lib/group/model";

export function DesignPreview({
  finish,
  light,
  section = false,
}: {
  finish: (typeof finishes)[number];
  light: string;
  section?: boolean;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const url = (key: string) => "url(#" + id + key + ")";
  const aluminum = {
    Champagne: "#b89a70",
    Graphite: "#343c43",
    "Bạc xước": "#91a0ae",
    "Đồng nâu": "#734737",
  }[finish];
  const lighting =
    light === "3000K" ? "#ffd082" : light === "4000K" ? "#ffebc9" : "#ddf0ff";
  return (
    <svg
      className="design-preview"
      viewBox="0 0 440 260"
      role="img"
      aria-label={"Minh họa khung " + finish + " dưới ánh sáng " + light}
    >
      <defs>
        <linearGradient id={id + "sky"} x2="0%" y2="100%">
          <stop stopColor="#82a2ac" />
          <stop offset=".75" stopColor="#f7edda" />
        </linearGradient>
        <linearGradient id={id + "room"} x2="100%" y2="40%">
          <stop stopColor="#28383f" />
          <stop offset=".41" stopColor="#908774" />
          <stop offset=".91" stopColor={lighting} />
        </linearGradient>
        <linearGradient id={id + "metal"}>
          <stop stopColor={aluminum} />
          <stop offset=".26" stopColor={lighting} />
          <stop offset=".33" stopColor={aluminum} />
          <stop offset=".87" stopColor={aluminum} />
          <stop offset="1" stopColor="#20252b" />
        </linearGradient>
        <linearGradient id={id + "floor"} x2="10%" y2="100%">
          <stop stopColor="#5e5448" />
          <stop offset="1" stopColor="#b2a490" />
        </linearGradient>
      </defs>
      {section ? (
        <g>
          <rect width="440" height="260" fill="#102c48" />
          {Array.from({ length: 24 }, (_, i) => (
            <path
              key={i}
              stroke="#c5dfef"
              opacity=".07"
              d={"M" + i * 20 + " 0v260 M0 " + i * 20 + "h440"}
            />
          ))}
          <g fill="none" stroke={lighting} strokeWidth="2.4">
            <path d="M92 67h70v14h-22v92h106v-47h26v-18h-20V80h29V64h51v121h-15v-5H102v6H92Z" />
            <path d="M104 67v106h26V80h-16v-5h32M291 65v107h30V80h-20v-7h25M164 80h65v40h-12v46h-12v-58h13v-17h-54zM140 155h64m13 0h29M140 145h64m13 0h29" />
            <path
              d="M92 200v16m240-16v16M92 209h240M70 64H54m16 121H54m8 0V64"
              strokeWidth=".8"
            />
          </g>
          <text x="212" y="232" textAnchor="middle" fontSize="12" fill="white">
            MẶT CẮT MINH HỌA
          </text>
        </g>
      ) : (
        <g>
          <rect width="440" height="260" fill={url("room")} />
          <path d="M0 203H440v57H0z" fill={url("floor")} />
          <path d="M0 0H440L365 28H61z" fill="#fff" opacity=".25" />
          <path
            d="M68 203L0 255h218l104-52zm281 0-101 57h51l66-57"
            fill={lighting}
            opacity=".48"
          />
          <path
            d="M0 231h440M189 203l-22 57m135-57 36 57"
            stroke="#494336"
            opacity=".35"
          />
          <rect x="61" y="24" width="306" height="182" fill="#161e20" />
          <rect x="66" y="28" width="296" height="172" fill={url("sky")} />
          <circle cx="285" cy="71" r="20" fill={lighting} />
          <path
            d="M66 105l42-20 45 8 52-21 67 32 55-19 35 7v68H66"
            fill="#739399"
            opacity=".6"
          />
          <path d="M66 121l78-18 101 22 72-17 45 2v47H66" fill="#68817d" />
          <path d="M66 140q45-27 98 1t198-8v67H66" fill="#385758" />
          {Array.from({ length: 17 }, (_, i) => (
            <path
              key={i}
              d={"M" + (72 + i * 17) + " 144v56"}
              stroke="#182c34"
              strokeWidth="1.7"
            />
          ))}
          <path d="M66 144h296" stroke="#1a3236" strokeWidth="4" />
          <path
            d="M90 28h98L66 183v-82zm146 0h18L121 200h-18z"
            fill="white"
            opacity=".17"
          />
          {[64, 161, 262, 358].map((x) => (
            <rect
              key={x}
              x={x}
              y="26"
              width="8"
              height="178"
              fill={url("metal")}
            />
          ))}
          <path d="M63 28h301M63 201h301" stroke={aluminum} strokeWidth="6" />
          <rect x="259" y="106" width="4" height="24" rx="1" fill="#17282b" />
          <path d="M0 0l40 23v190L0 235z" fill="#2a3030" opacity=".75" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect
              key={i}
              x={i * 5}
              width="2"
              height="212"
              fill={aluminum}
              opacity=".5"
            />
          ))}
          <path d="M380 224l-7-36h32l-8 36z" fill="#413d36" />
          {[0, 34, -32, 55, -65].map((deg) => (
            <path
              key={deg}
              transform={"rotate(" + deg + " 389 187)"}
              d="M389 187q-21-39 0-67 20 31 0 67"
              fill={deg < 0 ? "#445a45" : "#304842"}
            />
          ))}
          <rect
            width="440"
            height="260"
            fill={lighting}
            opacity={light === "3000K" ? 0.16 : 0.08}
          />
        </g>
      )}
    </svg>
  );
}
