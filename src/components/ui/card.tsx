import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
}

const cardBase =
  "rounded-2xl border border-white/[0.07] bg-[#12191c] shadow-[0_1px_2px_rgba(0,0,0,0.35)] transition-colors duration-200 hover:border-white/[0.12]";

export function Card({ children, className = "" }: CardProps) {
  return <div className={`${cardBase} ${className}`}>{children}</div>;
}
