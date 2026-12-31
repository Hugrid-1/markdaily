import type { WellbeingLevel } from "./day-faces";
import { batteryLine } from "./day-faces";

// Time in milliseconds, translation in a 100 × 100 SVG, scale around each
// part's own pivot, then rotation, opacity and easing to the next pose.
type Pose = [
  ms: number,
  x?: number,
  y?: number,
  scaleX?: number,
  scaleY?: number,
  degrees?: number,
  opacity?: number,
  easing?: string,
];
type Flight = [x: number, y: number, size?: number, rotation?: number];
type Point = [ms: number, x?: number, y?: number];

export function playExpression(
  svg: SVGSVGElement,
  action: "idle" | "pick" | "reset" | "hover",
  compact: boolean,
  pointer?: { x: number; y: number },
): void {
  const mood = svg.dataset.kind === "mood";
  const n = Number(svg.dataset.level) as WellbeingLevel;
  const list = (part: string) => Array.from(svg.querySelectorAll<SVGElement>(".djp-face__" + part));
  const move = (item: string | SVGElement | undefined, seq: Pose[]) => {
    const el =
      typeof item === "string" ? svg.querySelector<SVGElement>(".djp-face__" + item) : item;
    const first = seq[0],
      last = seq[seq.length - 1];
    if (!el?.animate || !first || !last || first[0] >= last[0]) return;
    const start = first[0],
      length = last[0] - start;
    const frames = seq.map(([t, x = 0, y = 0, sx = 1, sy = sx, deg = 0, opacity, ease]) => {
      const f: Keyframe = {
        offset: (t - start) / length,
        transform: `translate(${x}px,${y}px) rotate(${deg}deg) scale(${sx},${sy})`,
        easing: ease || "cubic-bezier(.38,0,.23,1)",
      };
      if (opacity !== undefined) f.opacity = opacity;
      return f;
    });
    el.animate(frames, { delay: start, duration: length });
  };
  const body = (seq: Pose[]) => {
    const power = compact ? 0.83 : 1;
    const poses = seq.map<Pose>(([t, x = 0, y = 0, sx = 1, sy = sx, r = 0, , ease]) => [
      t,
      x * power,
      y * power,
      sx,
      sy,
      r * power,
      1,
      ease,
    ]);
    move("puppet", poses);
    move(
      "puddle",
      poses.map(([t, x = 0, y = 0, sx = 1, , , , ease]) => [
        t,
        x * 0.4,
        0,
        sx + Math.min(y, 0) * 0.023,
        1,
        0,
        Math.max(0.17, 0.89 + y * 0.03),
        ease,
      ]),
    );
  };
  const gaze = (seq: Point[]) => {
    move(
      "face",
      seq.map(([t, x = 0, y = 0]) => [t, x * 2.7, y * 2.1, 1, 1, x * 2.25]),
    );
    list("iris").forEach((node) =>
      move(
        node,
        seq.map(([t, x = 0, y = 0]) => [t, x * (!mood ? 2 : 2.6), y * 1.55]),
      ),
    );
  };
  const lids = (start: number, d = 170, shape = "blink", idx = -1) => {
    list("eye").forEach((eye, i) => {
      if (idx !== -1 && idx !== i) return;
      const a = start,
        b = start + Math.min(105, d * 0.34),
        c = start + d - Math.min(145, d * 0.36),
        end = start + d;
      const simple = shape === "blink",
        alpha = simple ? 1 : 0;
      move(eye, [
        [a, 0, 0, 1, 1, 0, 1],
        [b, 0, 0, 1.03, 0.15, 0, alpha],
        [c, 0, 0, 1.03, 0.15, 0, alpha],
        [end, 0, 0, 1, 1, 0, 1],
      ]);
      if (!simple)
        move(list(shape)[i], [
          [a, 0, 0, 0.8, 0.3, 0, 0],
          [b, 0, 0, 1, 0.96, 0, 1],
          [c, 0, 0, 1, 1, 0, 1],
          [end, 0, 0, 0.8, 0.3, 0, 0],
        ]);
    });
  };
  const cheek = (a: number, b: number, factor = 1.26) =>
    list("blush").forEach((el) =>
      move(el, [
        [a],
        [(b - a) * 0.39 + a, 0, -1, factor, factor * 1.07],
        [(b - a) * 0.64 + a, 0, -1, factor * 1.04, factor],
        [b],
      ]),
    );
  const shine = (a: number, b: number) =>
    list("spark").forEach((el, i) => {
      const d = i * 65;
      move(el, [
        [a + d],
        [a + d + (b - a) * 0.32, 0, -1, 1.3, 1.34, 17],
        [a + d + (b - a) * 0.7, 0, 0, 0.73, 0.76, -13],
        [b + d],
      ]);
    });
  const twinkle = (el: string, a: number, d: number, amp = 1.2) =>
    move(el, [
      [a, 0, 0, 0.2, 0.2, -25, 0],
      [a + 0.38 * d, 0, -1, amp, amp, 6, 1],
      [a + 0.67 * d, 0, -2, 0.85, 0.85, 21, 0.97],
      [a + d, 0, -3, 0.1, 0.1, 47, 0],
    ]);
  const glint = (a: number, d: number) =>
    list("reflex").forEach((el) =>
      move(el, [[a], [a + d * 0.43, 0.45, -0.4, 1.3, 1.32, -10], [a + d]]),
    );
  const scatter = (motions: Flight[], start: number, delay: number, d: number) => {
    list("flair").forEach((el, i) => {
      if (!motions[i]) return;
      const [x, y, size = 1, angle = 18] = motions[i],
        a = start + i * delay;
      const dx = compact ? 0.8 * x : x,
        dy = compact ? 0.74 * y : y;
      move(el, [
        [a, 0, 0, 0.08, 0.08, -angle, 0],
        [a + d * 0.25, dx * 0.48, dy * 0.47, size * 1.06, size * 1.06, angle * 0.6, 1],
        [a + d * 0.53, dx * 0.8, dy * 0.73, size * 0.94, size * 0.94, angle, 1],
        [a + d * 0.8, dx * 0.98, dy * 0.93, size * 0.66, size * 0.66, angle * 0.6, 0.84],
        [a + d, dx, dy, 0.15, 0.15, -angle * 0.1, 0],
      ]);
    });
  };
  const swish = (duration: number, amount = 1) => {
    move("wave", [
      [0],
      [0.29 * duration, 12 * amount, 0.4, 1, 1, -0.7 * amount],
      [duration * 0.59, -11 * amount, 0, 1, 1, 0.6 * amount],
      [duration * 0.84, 3 * amount],
      [duration],
    ]);
  };
  const rise = (duration: number, power = 1) => {
    move("water", [
      [0, 0, (87 - batteryLine[n]) * 0.83],
      [duration * 0.42, 0, -3.75 * power],
      [duration * 0.64, 0, 2.8 * power],
      [duration * 0.81, 0, -1.15 * power],
      [duration],
    ]);
    swish(duration, power);
  };
  const fizz = (a: number, d: number, count = 3) => {
    list("mote")
      .slice(0, count)
      .forEach((el, i) => {
        const s = a + i * 54,
          dy = Math.max(2, 78 - batteryLine[n]) * (1 - 0.08 * i),
          dx = i % 2 ? 3 : -2;
        move(el, [
          [s, 0, 0, 0.3, 0.3, 0, 0],
          [s + d * 0.18, dx, -dy * 0.2, 0.94, 0.94, 0, 0.91],
          [s + d * 0.55, -dx, -dy * 0.61, 1.3, 1.3, 0, 0.78],
          [s + d * 0.92, dx * 0.5, -dy, 1, 1, 0, 0.7],
          [s + d, dx * 0.3, -dy - 2, 1.4, 1.4, 0, 0],
        ]);
      });
  };
  const pulse = (a: number, d: number, amp = 1) => {
    move("charge", [
      [a, 0, 0, 0.1, 0.1, 0, 0],
      [a + d * 0.43, 0, 0, amp, amp, 0, 0.87],
      [a + d * 0.67, 0, 0, amp * 0.84, amp * 0.84, 0, 0.64],
      [a + d, 0, 0, 0.2, 0.2, 0, 0],
    ]);
    move("bolt", [
      [a],
      [a + d * 0.42, 0, -1, 1 + 0.48 * amp, 1 + 0.48 * amp, -6],
      [a + d * 0.72, 0, 0, 0.9, 0.9, 6],
      [a + d],
    ]);
  };
  const ray = (a: number, d: number) =>
    move("ray", [
      [a, 0, 56, 1, 1, 0, 0],
      [a + d * 0.36, 0, 15, 1, 1, 0, 0.86],
      [a + d * 0.68, 0, -15, 1, 1, 0, 0.85],
      [a + d, 0, -62, 1, 1, 0, 0],
    ]);
  const drift = (a: number, d: number, lift: number) => {
    list("spark").forEach((el, i) => {
      const s = a + i * 115;
      move(el, [
        [s, 0, 0, 1, 1, 0, 1],
        [s + d * 0.46, 2, -lift * 0.52, 1.08, 1.08, -8, 0.93],
        [s + d * 0.71, 5, -lift, 0.88, 0.88, 10, 0],
        [s + d * 0.73, -3, 4, 0.4, 0.4, -9, 0],
        [s + d, 0, 0, 1, 1, 0, 1],
      ]);
    });
  };
  const up = "cubic-bezier(.18,.58,.45,1)",
    down = "cubic-bezier(.55,0,.86,.52)",
    pop = "cubic-bezier(.16,.79,.34,1)";

  // Resting expressions play singly and return to the base pose.
  const idle = () => {
    if (mood) {
      switch (n) {
        case 1: {
          // Tear
          body([[0], [590, 0, 0, 0.986, 1.027, -1], [1220, 0, 0, 1.028, 0.953, 2], [1800]]);
          gaze([[0], [345, 0.55, 0.77], [1200, 0.3, 1], [1740]]);
          move("tear", [[0], [760, 0, 1, 0.93, 1.12], [1230, 0.15, 3.1, 1.11, 1.16], [1780]]);
          twinkle("glimmer", 660, 720, 1.39);
          lids(970, 440, "lid");
          break;
        }
        case 2: {
          // Raised eyebrow
          gaze([[0], [340, 1, -0.3], [1030, 1, -0.32], [1450, -0.12, 0.05], [1600]]);
          body([[0], [550, -1, 0, 1, 0.99, -4.5], [1060, -1, 0, 1, 0.99, -3], [1600]]);
          move("brow", [[80], [497, 0, -4.2, 1, 1, -13], [945, 0, -4.4, 1, 1, -14], [1430]]);
          move("mouth", [[80], [480, 1, 0, 0.83, 1.2, 12], [1040, 1, 0, 0.77, 1, 12], [1450]]);
          lids(1055, 240);
          break;
        }
        case 3: {
          // Look both ways
          gaze([
            [0],
            [215, -1.27, 0.03],
            [710, -1.27, 0.03],
            [955, 1.28, -0.1],
            [1460, 1.28, -0.1],
            [1800],
          ]);
          body([
            [0],
            [365, -1, 0, 1, 1, -1.8],
            [715, -1, 0, 1, 1, -1.8],
            [1140, 1, 0, 1, 1, 1.8],
            [1450, 1, 0, 1, 1, 1.8],
            [1800],
          ]);
          lids(745, 155);
          break;
        }
        case 4: {
          // Blush
          gaze([[0], [310, -1.03, -0.2], [920, -1, -0.1], [1390]]);
          body([[0], [460, -1, -1, 1, 1.02, -3.7], [845, -1, -1, 1, 1.01, -3], [1500]]);
          move("mouth", [[180], [680, 0, -0.3, 1.17, 1.18], [1230]]);
          cheek(260, 1480, 1.43);
          lids(960, 270, "curve");
          break;
        }
        case 5: {
          // Giggle
          gaze([[0], [265, 0.83, -0.86], [876, 0.85, -0.85], [1210]]);
          glint(170, 556);
          shine(185, 1050);
          lids(805, 565, "curve");
          body([
            [0],
            [465, 0, 0, 0.99, 1.015, 3],
            [750, 0, 0, 1.04, 0.95, 2],
            [945, 0, -2, 0.98, 1.025, -1],
            [1110, 0, 0, 1.046, 0.942, -2],
            [1310, 0, -2, 0.985, 1.026, 0.6],
            [1510, 0, 0, 1.02, 0.98, 0],
            [1700],
          ]);
          move("mouth", [
            [550],
            [900, 0, 0.3, 1.12, 1.2],
            [1110, 0, 0, 0.98, 0.92],
            [1295, 0, 0, 1.12, 1.2],
            [1600],
          ]);
          break;
        }
      }
    } else {
      switch (n) {
        case 1: {
          // Sleeping
          body([[0], [925, 0, 0, 0.984, 1.04, -1], [1680, 0, 0, 1.034, 0.948, 1], [2200]]);
          move("mouth", [[0], [878, 0, 0, 1.42, 1.64], [1660, 0, 0, 0.8, 0.72], [2200]]);
          swish(2200, 0.48);
          drift(165, 1800, 9);
          break;
        }
        case 2: {
          // Heavy eyelids
          gaze([[0], [545, 0, 0.97], [1190, 0.2, 0.92], [1590, -0.54, -0.17], [1900]]);
          body([
            [0],
            [630, 0, 0, 1.027, 0.96, 3.2],
            [1090, 1, 0, 1.043, 0.936, 5.7],
            [1345, 0, 0, 0.988, 1.021, -1.7],
            [1550, 0, 0, 1.01, 0.99, 1],
            [1900],
          ]);
          lids(450, 865, "lid");
          lids(1500, 170);
          swish(1900, 0.66);
          break;
        }
        case 3: {
          // Follow the bubble
          move("orb", [
            [0, 3, 0, 0.22, 0.22, 0, 0],
            [260, 4, -5, 0.82, 0.82, 0, 0.88],
            [710, 5, -19, 0.94, 0.94, 0, 0.97],
            [1130, -1, -34, 1.06, 1.06, 0, 0.92],
            [1450, -7, -43, 1.12, 1.12, 0, 0.97],
            [1540, -8, -44, 1.36, 1.36, 0, 0],
          ]);
          gaze([
            [0],
            [310, 0.72, 0.79],
            [755, 1, 0.2],
            [1210, 0.7, -1],
            [1480, 0.25, -1.1],
            [1800],
          ]);
          swish(1740, 0.8);
          lids(1440, 176);
          break;
        }
        case 4: {
          // Stretch
          body([
            [0],
            [245, 0, 0, 1.025, 0.969, -1.1],
            [708, 0, -1, 0.964, 1.066, -2.8],
            [1000, 0, -1, 0.97, 1.047, -1.3],
            [1330, 0, 0, 1.012, 0.98, 1],
            [1600],
          ]);
          gaze([[0], [440, -0.5, -0.72], [1020, -0.3, -0.85], [1430]]);
          twinkle("glimmer", 385, 880, 1.35);
          swish(1510, 0.65);
          fizz(440, 775, 2);
          lids(890, 328, "curve");
          break;
        }
        case 5: {
          // Spark
          body([
            [0],
            [320, 0, 0, 1.027, 0.97, -1],
            [505, 0, -2, 0.98, 1.028, 1],
            [644, 0, 0, 1.01, 0.99, -1.7],
            [785, 0, -1, 1, 1, 1],
            [1050],
          ]);
          gaze([[0], [308, -0.47, -0.88], [805, -0.5, -0.84], [1220]]);
          swish(1400);
          pulse(74, 690, 0.88);
          fizz(450, 730, 4);
          shine(180, 1000);
          twinkle("glimmer", 350, 672, 1.31);
          move("cap", [[260], [490, 0, -3], [650, 0, 0.6], [830]]);
          lids(922, 185);
          break;
        }
      }
    }
  };

  // Responses only run on direct input, never when opening a saved entry.
  const pick = () => {
    if (mood) {
      switch (n) {
        case 1: {
          // Hug
          body([
            [0],
            [205, 0, 0, 0.98, 1.036, -1],
            [460, 0, 0, 1.064, 0.907, 2],
            [897, 0, 0, 1.052, 0.926, 1.7],
            [1160, 0, 0, 0.994, 1.014, -1],
            [1300],
          ]);
          lids(195, 820, "lid");
          cheek(180, 1140, 1.2);
          move("tear", [
            [0, 0, 0, 1, 1, 0, 1],
            [470, -2, 8, 0.9, 1.12, 0, 1],
            [660, -3, 14, 0.76, 0.88, 0, 0],
            [765, 0, -3, 0.1, 0.1, 0, 0],
            [1240, 0, 0, 1, 1, 0, 1],
          ]);
          move("heart", [
            [90, 0, 5, 0.18, 0.18, -13, 0],
            [380, 0, 0, 1.1, 1.1, 7, 1],
            [602, 0, -1, 0.92, 0.92, -1, 1],
            [780, 0, -2, 1.03, 1.03, 0, 1],
            [999, 0, -2, 0.93, 0.93, 0, 1],
            [1260, 0, 0, 0.3, 0.3, 0, 0],
          ]);
          list("paw").forEach((el, i) => {
            const s = i ? 1 : -1;
            move(el, [
              [90, 11 * s, 6, 0.55, 0.55, 30 * s, 0],
              [392, -4 * s, 0, 1, 1, 0, 1],
              [575, -5 * s, -1, 0.98, 1.05, -7 * s, 1],
              [803, -3 * s, -1, 1, 1, 1 * s, 1],
              [985, -3 * s, -1, 1, 1, 1 * s, 1],
              [1250, 11 * s, 6, 0.63, 0.61, 16 * s, 0],
            ]);
          });
          break;
        }
        case 2: {
          // Sigh
          body([
            [0],
            [195, 0, 0, 0.966, 1.054, -4],
            [515, 1, 0, 1.055, 0.89, 8],
            [690, 1, 0, 1.04, 0.93, 7],
            [937, 0, 0, 0.991, 1.02, -1],
            [1100],
          ]);
          gaze([[0], [260, 0.54, -0.15], [615, 0.82, 0.9], [1030]]);
          lids(211, 570, "lid");
          move("mouth", [[54], [380, 3, 0, 0.41, 1.12, -16], [675, 3, 0, 0.43, 1.12, -11], [1080]]);
          move("puff", [
            [265, -15, 1, 0.22, 0.22, -8, 0],
            [505, 0, 5, 0.74, 0.74, 5, 0.94],
            [730, 4, 1, 1.09, 1.09, -7, 0.94],
            [1080, 8, -9, 0.91, 0.91, -4, 0],
          ]);
          break;
        }
        case 3: {
          // Nod
          body([
            [0],
            [117, 0, 0, 0.973, 1.049],
            [285, 0, 0, 1.08, 0.866],
            [466, 0, 0, 0.981, 1.036],
            [625, 0, 0, 1.022, 0.972],
            [800],
          ]);
          gaze([[0], [131, 0, -0.56], [300, 0, 1.14], [548, 0, 0.03], [800]]);
          lids(185, 176);
          lids(472, 162);
          scatter(
            [
              [-9, -5, 1, -8],
              [9, -5, 1, 8],
            ],
            201,
            0,
            413,
          );
          break;
        }
        case 4: {
          // Wink
          body([
            [0],
            [134, 0, 0, 1.085, 0.87, 2, 1, up],
            [374, -2, -8, 0.984, 1.042, -6, 1, down],
            [596, 0, 0, 1.068, 0.927, 2],
            [792, 0, 0, 0.987, 1.025, -2],
            [1000],
          ]);
          lids(172, 548, "curve", 0);
          glint(200, 512);
          move("mouth", [[0], [335, 0, -1, 1.22, 1.16, -4], [641, 0, 0, 1.1, 1.1, 3], [925]]);
          cheek(150, 919, 1.48);
          scatter(
            [
              [-22, -32, 1.08, -18],
              [-13, -32, 1.11, 16],
              [19, -17, 0.87, 25],
            ],
            156,
            69,
            704,
          );
          break;
        }
        case 5: {
          // Double jump
          body([
            [0],
            [132, 0, 0, 1.11, 0.836, -4, 1, up],
            [365, 2, -15, 0.967, 1.076, 8, 1, down],
            [594, 0, 0, 1.12, 0.854, -2, 1, up],
            [755, -1, -6, 0.983, 1.048, -6, 1, down],
            [923, 0, 0, 1.05, 0.937, 2],
            [1070, 0, 0, 0.99, 1.013, -0.4],
            [1200],
          ]);
          lids(135, 755, "curve");
          cheek(107, 937, 1.29);
          shine(25, 1012);
          move("mouth", [
            [0],
            [343, 0, -0.4, 1.18, 1.28],
            [561, 0, 0, 1, 0.92],
            [767, 0, -0.4, 1.19, 1.23],
            [1098],
          ]);
          scatter(
            [
              [-24, -28, 1.09, 24],
              [20, -26, 1, -19],
              [18, -9, 0.88, 12],
              [-18, -11, 1.03, -19],
              [-2, -20, 1, 21],
            ],
            170,
            51,
            730,
          );
          break;
        }
      }
    } else {
      switch (n) {
        case 1: {
          // Yawn
          body([
            [0],
            [266, 0, 0, 0.949, 1.062, 2],
            [697, -2, 0, 1.082, 0.87, -9],
            [979, -2, 0, 1.073, 0.889, -9],
            [1340, 0, 0, 0.997, 1.013, 1],
            [1500],
          ]);
          move("mouth", [
            [30],
            [285, 0, 0, 1.59, 1.89],
            [596, 0, 0, 1.3, 1.18],
            [1083, 0, 0, 0.83, 0.76],
            [1500],
          ]);
          move("orb", [
            [260, -6, 3, 0.05, 0.05, 0, 0],
            [640, 2, -6, 0.94, 0.94, 0, 0.96],
            [885, 4, -9, 1.05, 1.05, 0, 0.97],
            [1130, 4, -9, 0.83, 0.83, 0, 0.9],
            [1375, -5, 1, 0.07, 0.07, 0, 0],
          ]);
          swish(1350, 0.68);
          drift(116, 1190, 10);
          break;
        }
        case 2: {
          // Wake up
          body([
            [0],
            [255, 0, 0, 1.063, 0.905, 6],
            [523, 0, 0, 0.969, 1.046, -3],
            [725, 0, 0, 1.025, 0.965, -1],
            [934, 0, 0, 0.987, 1.018, 2],
            [1300],
          ]);
          lids(73, 424, "lid", 0);
          lids(73, 634, "lid", 1);
          list("opening").forEach((el, i) => {
            const t = 450 + 210 * i;
            move(list("eye")[i], [
              [t, 0, 0, 1, 1, 0, 0],
              [1050, 0, 0, 1, 1, 0, 0],
              [1200, 0, 0, 1, 1, 0, 1],
            ]);
            move(el, [
              [t, 0, 0, 0.7, 0.1, 0, 0],
              [t + 125, 0, 0, 1, 1.18, 0, 1],
              [t + 210, 0, 0, 1, 1, 0, 1],
              [1040, 0, 0, 1, 1, 0, 1],
              [1200, 0, 0, 0.9, 0.5, 0, 0],
            ]);
          });
          rise(1040, 0.82);
          fizz(325, 685, 2);
          pulse(471, 681, 0.69);
          break;
        }
        case 3: {
          // Ripple
          body([
            [0],
            [153, 0, 0, 1.041, 0.94, -2],
            [406, 0, -1, 0.962, 1.06, 2],
            [612, 0, 0, 1.018, 0.963, -1.5],
            [810, 0, 0, 0.99, 1.017],
            [1000],
          ]);
          rise(960, 1.16);
          fizz(224, 599, 4);
          pulse(218, 706, 0.89);
          gaze([[0], [136, 0, 0.76], [453, 0, -0.69], [831]]);
          lids(560, 242, "curve");
          break;
        }
        case 4: {
          // Kick
          body([
            [0],
            [131, 0, 0, 1.065, 0.886, 3, 1, up],
            [339, 0, -9, 0.976, 1.037, -7, 1, down],
            [533, 0, 0, 1.055, 0.928, 3],
            [714, 0, 0, 0.985, 1.019, -1.8],
            [900],
          ]);
          lids(144, 460, "curve", 1);
          rise(816, 1.12);
          fizz(98, 592, 3);
          ray(183, 520);
          pulse(98, 676, 1);
          scatter(
            [
              [-19, -24, 1.04, 16],
              [19, -23, 1.05, 37],
            ],
            211,
            44,
            600,
          );
          break;
        }
        case 5: {
          // Lightning
          body([
            [0],
            [119, 0, 0, 1.074, 0.866, -2, 1, pop],
            [238, 0, -10, 0.95, 1.091, 5, 1, up],
            [381, 1, -16, 1, 1, 7, 1, down],
            [635, 0, 0, 1.095, 0.864, -4, 1, up],
            [768, 0, -3, 0.983, 1.032, 1.7, 1, down],
            [884, 0, 0, 1.035, 0.96, -1],
            [1100],
          ]);
          lids(151, 611, "curve");
          cheek(157, 805);
          move("cap", [[0], [120, 0, 4], [321, 0, -2], [479], [661, 0, 3], [850]]);
          rise(972, 1.18);
          fizz(143, 745, 4);
          pulse(113, 847, 1.18);
          shine(62, 880);
          ray(190, 530);
          scatter(
            [
              [-21, -10, 1.31, 13],
              [21, -15, 1.31, -12],
              [-15, -18, 1.21, 25],
              [19, -16, 1.16, -36],
              [-19, -9, 1, 18],
              [16, -6, 1, -26],
            ],
            154,
            36,
            751,
          );
          break;
        }
      }
    }
  };
  const hover = (x: number, y: number) => {
    if (!mood && n === 1) {
      drift(0, 640, 6);
      return;
    }
    gaze([[0], [152, x, y], [433, x, y], [755]]);
    move("bell", [[0], [170, 0, -3.2], [412, 0, -2], [740]]);
  };
  const reset = () => body([[0], [106, 0, 0, 1.042, 0.924], [274]]);
  switch (action) {
    case "idle":
      idle();
      break;
    case "pick":
      pick();
      break;
    case "reset":
      reset();
      break;
    case "hover":
      hover(pointer?.x ?? 0, pointer?.y ?? 0);
      break;
  }
}
