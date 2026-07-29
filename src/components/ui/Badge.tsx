import { type ReactNode } from 'react';

type Color = 'success' | 'warning' | 'danger' | 'accent' | 'brand' | 'ink';

interface BadgeProps {
  color?: Color;
  dot?: boolean;
  dotColor?: string;
  children: ReactNode;
  className?: string;
}

const colorClasses: Record<Color, string> = {
  success: 'bg-success-50 text-success-700 border border-success-200',
  warning: 'bg-warning-50 text-warning-700 border border-warning-200',
  danger: 'bg-danger-50 text-danger-700 border border-danger-200',
  accent: 'bg-accent-50 text-accent-700 border border-accent-200',
  brand: 'bg-brand-50 text-brand-700 border border-brand-200',
  ink: 'bg-ink-100 text-ink-600 border border-ink-200',
};

export function Badge({ color = 'ink', dot = false, dotColor, children, className = '' }: BadgeProps) {
  const dotBg = dotColor || {
    success: 'bg-success-500',
    warning: 'bg-warning-500',
    danger: 'bg-danger-500',
    accent: 'bg-accent-500',
    brand: 'bg-brand-500',
    ink: 'bg-ink-400',
  }[color];
  return (
    <span className={`badge ${colorClasses[color]} ${className}`}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotBg} ${dotColor ? '' : 'animate-pulse-soft'}`} />}
      {children}
    </span>
  );
}
