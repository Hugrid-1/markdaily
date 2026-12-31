import { memo, useId } from "react";
import {
  batteryLine,
  WELLBEING_LEVELS,
  type WellbeingKind,
  type WellbeingLevel,
} from "./day-faces";

const palette = {
  mood: [
    ["#ebe5ff", "#bdb2fa", "#8872dc", "#7460c2"],
    ["#e2f4ff", "#97d3ff", "#638ce6", "#5077cf"],
    ["#fff8cd", "#ffe088", "#f4b94c", "#de8e39"],
    ["#fff0bf", "#ffc37c", "#fa915a", "#e86940"],
    ["#ffe6de", "#ffa895", "#fa728d", "#e64778"],
  ],
  energy: [
    ["#ebe6ff", "#ada5ff", "#8075db", "#7466d6"],
    ["#e1efff", "#93bbff", "#5c92f5", "#497cd8"],
    ["#d6faff", "#74e2fa", "#34bcdf", "#239cc5"],
    ["#dcfff2", "#72eed1", "#28c8ac", "#12a185"],
    ["#e4ffdc", "#8af2ad", "#22cc90", "#0baf7b"],
  ],
} as const;

const ink = "var(--djp-face-ink)";
const blob = "M50 9C74 9 91 29 91 55C91 79 75 91 50 91C25 91 9 79 9 55C9 29 26 9 50 9Z";
const drop = "M0 -7C-1 -3 -5 0 -5 3A5 5 0 0 0 5 3C5 0 1 -3 0 -7";
const twinkle = "M0 -9Q1.6 -1.4 7 0Q1.6 1.4 0 9Q-1.6 1.4 -7 0Q-1.6 -1.4 0 -9";
const love = "M0 6.5C-1 5.5 -8 1 -8 -3C-8 -8 -2 -8 0 -4C2 -8 8 -8 8 -3C8 1 1 5.5 0 6.5";
const bolt = "M1 -11L-7 1Q-8 3 -6 3H-2L-4 11 7 -1Q8 -3 6 -3H1L4 -10Q4 -13 1 -11";

type Props = { kind: WellbeingKind; value: number | null; live?: boolean };
type Art = { id: string; n: WellbeingLevel; cell: boolean; live: boolean };

function Paint({ id, n, cell, live }: Art) {
  const [a, b, c, d] = palette[cell ? "energy" : "mood"][n - 1]!;
  return (
    <defs>
      {!cell && (
        <radialGradient id={id + "body"} cx=".39" cy=".22" r=".81">
          <stop stopColor={a} />
          <stop offset=".52" stopColor={b} />
          <stop offset=".88" stopColor={c} />
          <stop offset=".99" stopColor={d} />
        </radialGradient>
      )}
      {cell && (
        <linearGradient id={id + "beam"} x2=".24" y2="1">
          <stop stopColor={a} />
          <stop offset=".52" stopColor={b} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
      )}
      {cell && (
        <linearGradient id={id + "glass"} x1=".15" y1="0" x2=".68" y2="1">
          <stop stopColor="#f7faff" />
          <stop offset=".46" stopColor="#e3edff" />
          <stop offset="1" stopColor="#b6cce6" />
        </linearGradient>
      )}
      {cell && (
        <linearGradient id={id + "water"} x2=".3" y2="1">
          <stop stopColor={b} />
          <stop offset=".97" stopColor={c} />
        </linearGradient>
      )}
      {!cell && n === 1 && (
        <linearGradient id={id + "aqua"} x2="0" y2="1">
          <stop stopColor="#eefaff" />
          <stop offset="1" stopColor="#54c5ff" />
        </linearGradient>
      )}
      <radialGradient id={id + "pink"}>
        <stop stopColor="var(--djp-face-blush)" stopOpacity=".87" />
        <stop offset="1" stopColor="var(--djp-face-blush)" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id + "ground"}>
        <stop stopColor="var(--djp-face-floor)" />
        <stop offset="1" stopColor="var(--djp-face-floor)" stopOpacity="0" />
      </radialGradient>
      {cell && (
        <clipPath id={id + "case"}>
          <rect x="23.8" y="18" width="52.4" height="67.8" rx="12" />
        </clipPath>
      )}
      {cell && (
        <linearGradient id={id + "ray"} x1="0" y1="1" x2="0" y2="0">
          <stop stopColor="#fff" stopOpacity="0" />
          <stop offset=".68" stopColor="#fff" stopOpacity=".65" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      )}
      {cell && live && (
        <radialGradient id={id + "electric"}>
          <stop stopColor="#ffffdf" />
          <stop offset=".3" stopColor="#fff1a4" stopOpacity=".84" />
          <stop offset="1" stopColor="#ffee65" stopOpacity="0" />
        </radialGradient>
      )}
    </defs>
  );
}

function stroke(d: string, width = 3, color = ink) {
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function Eye({
  x,
  small,
  sleep,
  live,
}: {
  x: number;
  small: boolean;
  sleep: number;
  live: boolean;
}) {
  const r = small ? 0.84 : 1;
  const h = 7.2 * r,
    w = 5.3 * r;
  const iris = (
    <>
      <ellipse rx={w} ry={h} fill={ink} />
      <ellipse cx=".35" cy={h * 0.56} rx={w * 0.69} ry={h * 0.23} fill="#93546c" opacity=".54" />
      <g className="djp-face__reflex" fill="#fff">
        <ellipse cx={-1.42 * r} cy={-2.66 * r} rx={r * 1.85} ry={r * 2.04} />
        <circle cx={2.05 * r} cy={0.3 * r} r={r * 0.86} />
      </g>
    </>
  );
  const half = (
    <>
      <ellipse cy="1" rx="4.5" ry="4.15" fill={ink} />
      <circle cx="-1.3" cy=".1" r="1.2" fill="#fff" />
    </>
  );
  const closed = stroke("M-5.5 -1 Q0 5.7 5.5 -1", 3.05);
  return (
    <g transform={`translate(${x} 51)`}>
      <g className="djp-face__iris">
        <g className="djp-face__eye">{sleep === 1 ? closed : sleep === 2 ? half : iris}</g>
        {live && (
          <>
            <g className="djp-face__curve" opacity="0">
              {stroke("M-6 1 Q-.5 -7 6 1", 3.5)}
            </g>
            <g className="djp-face__lid" opacity="0">
              {closed}
            </g>
            {sleep === 2 && (
              <g className="djp-face__opening" opacity="0">
                {iris}
              </g>
            )}
          </>
        )}
      </g>
    </g>
  );
}

function mouth(cell: boolean, n: WellbeingLevel) {
  if (cell) {
    if (n === 1) return <ellipse cx="50" cy="59" rx="3.2" ry="3.7" fill={ink} />;
    if (n === 2) return stroke("M46 60Q50 62 54 60", 2.6);
    return n === 5 ? stroke("M44 59Q50 67 56 59", 3.1) : stroke("M45 59Q50 64 55 59", 2.8);
  }
  switch (n) {
    case 1:
      return stroke("M43.5 64Q50 56 56.5 64", 3.5);
    case 2:
      return stroke("M44 62Q47 62 50 60Q53 58 56 60");
    case 3:
      return stroke("M45 61H55", 3.2);
    case 4:
      return stroke("M42.5 59 Q50 69 57.5 59", 3.6);
    case 5:
      return (
        <>
          <path
            d="M40 58Q50 61 60 58C60 73 41 73 40 58Z"
            fill={ink}
            stroke={ink}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M43 65Q50 61 57 65Q50 73 43 65Z" fill="#ff92a0" />
        </>
      );
  }
}

function Expression({ id, n, cell, live }: Art) {
  const x = cell ? 12 : 15;
  return (
    <g transform={cell ? "translate(50 49) scale(.9) translate(-50 -50)" : undefined}>
      <g className="djp-face__face">
        {[-1, 1].map((s) => (
          <g key={s} transform={`translate(${50 + s * (x + 6)} 60)`}>
            <g className="djp-face__blush">
              <ellipse rx="10.1" ry="6.7" fill={`url(#${id}pink)`} opacity=".83" />
              {stroke("M-3 1l1 -2 M1 1l1 -2", 1.35, "#ee667c")}
            </g>
          </g>
        ))}
        {!cell && n === 1 && stroke("M27 38Q32 39 37 34 M63 34Q68 39 73 38", 2.55)}
        {!cell && n === 2 && (
          <>
            <g className="djp-face__brow">{stroke("M27 38Q33 39 37 35", 2.55)}</g>
            {stroke("M64 36L73 37", 2.55)}
          </>
        )}
        {!cell && n === 5 && stroke("M29 37Q34 33 38 36 M62 36Q66 33 71 37", 2.55)}
        {[50 - x, 50 + x].map((pos) => (
          <Eye key={pos} x={pos} small={cell || n === 3} sleep={cell ? n : 0} live={live} />
        ))}
        <g className="djp-face__mouth">{mouth(cell, n)}</g>
        {!cell && n === 1 && (
          <g transform="translate(29 60)">
            <g className="djp-face__tear">
              <path d={drop} fill={`url(#${id}aqua)`} />
              <ellipse cx="-1.6" cy="1" rx="1.1" ry="1.7" fill="#fff" />
            </g>
          </g>
        )}
      </g>
    </g>
  );
}

function mark(x: number, y: number, scale: number, color: string, shape = twinkle, part = "spark") {
  return (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
      <g className={`djp-face__${part}`} opacity={part === "spark" || part === "bolt" ? 1 : 0}>
        <path transform={`scale(${scale})`} d={shape} fill={color} />
      </g>
    </g>
  );
}

function Mood(art: Art) {
  const { id, n, live } = art;
  return (
    <>
      <path d={blob} fill={`url(#${id}body)`} />
      <path
        d="M15 58C18 84 42 86 66 82Q81 79 86 65C78 93 19 100 15 58Z"
        fill="#fff2c6"
        opacity=".23"
      />
      <g opacity=".72" fill="#fff">
        {stroke("M24 32 Q29 23 39 21", 5, "#fff")}
        <ellipse cx="46" cy="19" rx="2.7" ry="2.3" />
        <ellipse cx="77" cy="34" rx="1.8" ry="2.2" opacity=".53" />
      </g>
      <Expression {...art} />
      {n === 5 && (
        <>
          {mark(84, 22, 0.89, "#ffbf3b")}
          {mark(91, 31, 0.43, "#ffdf59")}
        </>
      )}
      {live && n === 1 && (
        <>
          {mark(50, 76, 1.43, "#ff4c80", love, "heart")}
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${50 + 17.4 * s} 80) rotate(${-s * 20})`}>
              <g className="djp-face__paw" opacity="0">
                <ellipse
                  rx="9.35"
                  ry="7.3"
                  fill={`url(#${id}body)`}
                  stroke="#9480e0"
                  strokeWidth="1.4"
                />
                {stroke("M-5 -3q2 -2 5 -1.8", 2, "#ebe8ff")}
              </g>
            </g>
          ))}
        </>
      )}
    </>
  );
}

function Battery(art: Art) {
  const { id, n, live } = art;
  const [, tint, outline, deep] = palette.energy[n - 1]!;
  return (
    <>
      <g className="djp-face__cap">
        <rect
          x="39"
          y="6"
          width="22"
          height="15"
          rx="6.2"
          fill={`url(#${id}beam)`}
          stroke={outline}
          strokeWidth="1.6"
        />
      </g>
      <rect
        x="19.5"
        y="14"
        width="61"
        height="76"
        rx="16"
        fill={`url(#${id}glass)`}
        stroke={outline}
        strokeWidth="2.7"
      />
      <g clipPath={`url(#${id}case)`}>
        <g transform={`translate(0 ${batteryLine[n]})`}>
          <g className="djp-face__water">
            <g className="djp-face__wave">
              <path d="M0 0Q15 5 28 0T56 0T84 0T112 0V100H0Z" fill={`url(#${id}water)`} />
              {stroke("M0 0Q15 5 28 0T56 0T84 0T112 0", 1.9, "#fff")}
            </g>
            <circle cx="33" cy="7" r="2.1" fill="#fff" opacity=".54" />
            <circle cx="64" cy="15" r="1.5" fill="#fff" opacity=".34" />
          </g>
        </g>
        {live && (
          <>
            {[
              [30, 79, 2.3],
              [67, 82, 2],
              [57, 79, 1.4],
              [40, 82, 1.5],
            ].map(([x, y, r]) => (
              <g key={x} transform={`translate(${x} ${y})`}>
                <circle
                  className="djp-face__mote"
                  r={r}
                  stroke="#fff"
                  strokeWidth="1"
                  fill="#edffff"
                  fillOpacity=".5"
                  opacity="0"
                />
              </g>
            ))}
            {n >= 4 && (
              <path
                className="djp-face__ray"
                d="M6 56L90 32V73L6 95Z"
                fill={`url(#${id}ray)`}
                opacity="0"
              />
            )}
          </>
        )}
      </g>
      <path
        d="M26 36L26 30Q26 21 36 21H48"
        stroke="#fff"
        strokeWidth="4.6"
        fill="none"
        strokeLinecap="round"
        opacity=".83"
      />
      <path
        d="M74 35V72Q74 82 66 82H58"
        fill="none"
        opacity=".33"
        stroke="#fff"
        strokeWidth="2.7"
        strokeLinecap="round"
      />
      <Expression {...art} />
      {live && (
        <ellipse
          className="djp-face__charge"
          cx="50"
          cy="73"
          rx="18"
          ry="17"
          fill={`url(#${id}electric)`}
          opacity="0"
        />
      )}
      {mark(50, 73, 0.69, n === 1 ? deep : "#fff", bolt, "bolt")}
      {n === 1 && (
        <>
          <g transform="translate(82 30)">
            <g className="djp-face__spark">{stroke("M-3 -3H3L-3 4H3", 2.5, deep)}</g>
          </g>
          <g transform="translate(85 15.5)">
            <g className="djp-face__spark">{stroke("M-4.5 -5H4.5L-4.5 5H4.5", 2.65, deep)}</g>
          </g>
          {live && (
            <g transform="translate(59 53)">
              <g className="djp-face__orb" opacity="0">
                <circle
                  r="10"
                  fill="#cef2ff"
                  fillOpacity=".76"
                  stroke="#72c7ef"
                  strokeWidth="1.45"
                />
                {stroke("M-5 -3Q-4 -6 -1 -6", 2.5, "#fff")}
              </g>
            </g>
          )}
        </>
      )}
      {live && n === 3 && (
        <g transform="translate(64 72)">
          <g className="djp-face__orb" opacity="0">
            <circle r="5.6" fill="#c5fcff" fillOpacity=".8" stroke="#f7ffff" strokeWidth="1.6" />
            <circle cx="-1.9" cy="-1.9" r="1.75" fill="#fff" />
          </g>
        </g>
      )}
      {live && n === 4 && mark(24, 20, 0.91, "#ffbf43", twinkle, "glimmer")}
      {n === 5 && (
        <>
          {mark(79, 18, 0.87, "#ffd95c")}
          {mark(88, 26, 0.52, "#ffba44")}
          {mark(16, 64, 0.56, tint)}
        </>
      )}
    </>
  );
}

// These live outside the moving body, in the same coordinate system as
// its shadow. Their order is the launch order in wellbeing-motion.
function Effects({ cell, n }: Art) {
  const particle = (x: number, y: number, s: number, color: string, shape = twinkle) =>
    mark(x, y, s, color, shape, "flair");
  if (cell) {
    if (n === 4)
      return (
        <>
          {particle(23, 45, 0.91, "#ffbe44")}
          {particle(74, 58, 0.63, "#6bdcca")}
        </>
      );
    if (n === 5)
      return (
        <>
          {particle(24, 46, 0.95, "#ffd34f", bolt)}
          {particle(76, 52, 0.95, "#ffc62a", bolt)}
          {particle(33, 14, 0.68, "#ffda42")}
          {particle(72, 27, 0.68, "#61dfad")}
          {particle(25, 70, 0.68, "#4de2c1")}
          {particle(76, 70, 0.68, "#ffcf63")}
          {mark(21, 21, 0.65, "#ffcb42", bolt, "glimmer")}
        </>
      );
    return null;
  }
  switch (n) {
    case 1:
      return mark(26, 62, 0.51, "#f6ffff", twinkle, "glimmer");
    case 2:
      return (
        <g transform="translate(75 63)">
          <g className="djp-face__puff" opacity="0">
            <path
              d="M-8 1Q-3 1 0 -3C1 -10 9 -10 11 -5C17 -7 21 -2 17 3C19 9 12 12 8 8Q4 10 1 7Q0 4 -8 1Z"
              stroke="#88c3f9"
              strokeWidth="1.7"
              fill="#f8fcff"
              strokeLinejoin="round"
            />
            <circle cx="22" cy="-7" r="2.45" fill="#b8e3ff" />
            <circle cx="24" cy="2" r="1.85" fill="#adceff" />
          </g>
        </g>
      );
    case 3:
      return (
        <>
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${50 + 35 * s} 36)`}>
              <g className="djp-face__flair" opacity="0">
                {stroke(`M0 -2l${s * 4} -7 M${s * 4} 4l${s * 7} -2`, 3.6, "#f4a52f")}
              </g>
            </g>
          ))}
        </>
      );
    case 4:
      return (
        <>
          {particle(22, 34, 1.29, "#ff5484", love)}
          {particle(29, 27, 0.68, "#ff97ab", love)}
          {particle(74, 48, 0.74, "#ffc747")}
        </>
      );
    case 5:
      return (
        <>
          {particle(21, 30, 1.1, "#ffba37")}
          {particle(78, 34, 1.1, "#ffce51")}
          {particle(86, 55, 0.77, "#ff9181")}
          {particle(18, 65, 0.77, "#ffc751")}
          {particle(49, 14, 0.77, "#ffe077")}
        </>
      );
  }
}

// Every copy owns its paint servers. A cover, a modal and two panes can
// show the same level at the same time, even when one is hidden.
export const WellbeingIcon = memo(function WellbeingIcon({ kind, value, live = false }: Props) {
  const id = "djp-face-" + useId().replace(/:/g, "");
  const n = WELLBEING_LEVELS.find((level) => level === value);
  if (!n) return <>—</>;
  const art = { id, n, live, cell: kind === "energy" };
  return (
    <svg
      className="djp-face"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      data-kind={kind}
      data-level={n}
    >
      <Paint {...art} />
      <ellipse
        className="djp-face__puddle"
        cx="50"
        cy="92"
        rx={art.cell ? 34 : 41}
        ry="5.4"
        fill={`url(#${id}ground)`}
        opacity=".9"
      />
      <g className="djp-face__bell">
        <g className="djp-face__puppet">{art.cell ? <Battery {...art} /> : <Mood {...art} />}</g>
      </g>
      {live && <Effects {...art} />}
    </svg>
  );
});
