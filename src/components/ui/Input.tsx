import React from 'react';
import { cn } from '@/lib/utils';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, ...props }, ref) => {
    return (
      <div className="space-y-1.5">
        {label && (
          <label className="text-[12px] text-white/65 font-semibold block">
            {label}
          </label>
        )}
        <input
          ref={ref}
          className={cn(
            'w-full bg-black/40 border border-white/10 rounded-xl px-3.5 h-11 outline-none focus:border-[#FEC204]/60 text-[13.5px] placeholder-white/30 text-white transition-colors',
            className
          )}
          {...props}
        />
      </div>
    );
  }
);

Input.displayName = 'Input';
