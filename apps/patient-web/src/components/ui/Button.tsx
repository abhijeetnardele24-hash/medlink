import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'teal';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] text-white border border-[#1D4ED8]/80 shadow-[0_2px_8px_-1px_rgba(37,99,235,0.32),inset_0_1px_0_rgba(255,255,255,0.2)] hover:from-[#1D4ED8] hover:to-[#1E40AF] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2',
  secondary:
    'bg-white/90 backdrop-blur-sm text-[#102A43] border border-[#D9E2EC] shadow-[0_1px_2px_rgba(16,42,67,0.05)] hover:bg-[#F8FAFC] hover:border-[#BCCCDC] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2',
  ghost:
    'bg-transparent text-[#334E68] border border-transparent hover:bg-[#EAF0F5]/80 hover:text-[#102A43] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2',
  danger:
    'bg-gradient-to-b from-[#C2413B] to-[#A3332E] text-white border border-[#A3332E]/80 shadow-[0_2px_8px_-1px_rgba(194,65,59,0.28)] hover:from-[#A3332E] hover:to-[#8C2824] focus-visible:ring-2 focus-visible:ring-[#C2413B] focus-visible:ring-offset-2',
  teal:
    'bg-gradient-to-b from-[#0F8F83] to-[#0B746A] text-white border border-[#0B746A]/80 shadow-[0_2px_8px_-1px_rgba(15,143,131,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] hover:from-[#0B746A] hover:to-[#095E56] focus-visible:ring-2 focus-visible:ring-[#0F8F83] focus-visible:ring-offset-2',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-[13px]',
  md: 'min-h-[44px] px-4 py-2 text-[14px]',
  lg: 'min-h-[46px] px-5 py-2.5 text-[15px]',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  fullWidth = false,
  disabled,
  children,
  className = '',
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition-colors duration-150 active:translate-y-px disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap ${variantClasses[variant]} ${sizeClasses[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin shrink-0" /> : icon ? <span className="shrink-0 flex items-center">{icon}</span> : null}
      {children}
    </button>
  );
};
