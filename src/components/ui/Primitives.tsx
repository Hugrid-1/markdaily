import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../utils/classnames";

export type ButtonTone = "primary" | "soft" | "danger" | "ghost";
export type ButtonSize = "default" | "large";

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  tone?: ButtonTone;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  tone = "soft",
  size = "default",
  className,
  children,
  ...props
}: ButtonProps): ReactNode {
  return (
    <button
      {...props}
      type="button"
      className={cn(
        "djp-button",
        `djp-button--${tone}`,
        `djp-button--${size}`,
        className,
      )}
    >
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  label: string;
  children: ReactNode;
}

export function IconButton({
  label,
  className,
  children,
  ...props
}: IconButtonProps): ReactNode {
  return (
    <button
      {...props}
      type="button"
      aria-label={label}
      title={label}
      className={cn("djp-icon-button", className)}
    >
      {children}
    </button>
  );
}

interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  active?: boolean;
  children: ReactNode;
}

export function Chip({
  active = false,
  className,
  children,
  ...props
}: ChipProps): ReactNode {
  return (
    <button
      {...props}
      type="button"
      aria-pressed={active}
      className={cn("djp-chip", active && "is-active", className)}
    >
      {children}
    </button>
  );
}

export function SectionTitle({ children }: { children: ReactNode }): ReactNode {
  return <div className="djp-section-title">{children}</div>;
}

export function StatusPill({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "muted" | "success" | "warning" | "danger";
}): ReactNode {
  return <span className={cn("djp-status-pill", `is-${tone}`)}>{children}</span>;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description: string;
  action?: ReactNode;
}): ReactNode {
  return (
    <div className="djp-empty-state">
      <div className="djp-empty-state__icon" aria-hidden="true">
        {icon}
      </div>
      <div className="djp-empty-state__title">{title}</div>
      <div className="djp-empty-state__description">{description}</div>
      {action ? <div className="djp-empty-state__action">{action}</div> : null}
    </div>
  );
}

export function Skeleton({
  className,
  lines = 1,
}: {
  className?: string;
  lines?: number;
}): ReactNode {
  return (
    <div className={cn("djp-skeleton-group", className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="djp-skeleton" />
      ))}
    </div>
  );
}
