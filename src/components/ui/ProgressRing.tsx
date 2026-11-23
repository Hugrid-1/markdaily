import type { CSSProperties, ReactNode } from "react";

interface ProgressRingProps {
  ratio: number;
  color: string;
  label: ReactNode;
  size?: number;
  segments?: number;
  className?: string;
}

export function ProgressRing({
  ratio,
  color,
  label,
  size = 46,
  segments = 40,
  className,
}: ProgressRingProps): ReactNode {
  const normalized = Math.max(0, Math.min(1, ratio));
  const radius = size / 2 - 4;
  const dotSize = Math.max(3, Math.round(size / 14));

  return (
    <div
      className={`djp-ring${normalized >= 1 ? " is-complete" : ""}${className ? ` ${className}` : ""}`}
      style={{ width: size, height: size } as CSSProperties}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(normalized * 100)}
    >
      {Array.from({ length: segments }, (_, index) => {
        const angle = (index * 360) / segments - 90;
        const filled = index / segments < normalized;

        return (
          <span
            key={index}
            className={`djp-ring__dot${filled ? " is-filled" : ""}`}
            style={
              {
                width: dotSize,
                height: dotSize,
                marginLeft: -dotSize / 2,
                marginTop: -dotSize / 2,
                backgroundColor: color,
                transform: `rotate(${angle}deg) translateY(-${radius}px)`,
                transitionDelay: `${index * 7}ms`,
              } as CSSProperties
            }
          />
        );
      })}
      <div className="djp-ring__center">{label}</div>
    </div>
  );
}
