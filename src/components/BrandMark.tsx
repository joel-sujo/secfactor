import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export const SECFACTOR_ICON_SRC = '/assets/aistudio/secfactor_e1c6e279.png';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function BrandMark({ size = 'md', showWordmark = true, className = '' }: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const iconSizes = {
    sm: 'h-8 w-8 rounded-lg',
    md: 'h-10 w-10 rounded-xl',
    lg: 'h-20 w-20 rounded-2xl',
  } as const;

  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-4xl',
  } as const;

  return (
    <div className={`inline-flex items-center gap-3 shrink-0 ${className}`}>
      <div
        className={`relative overflow-hidden bg-[#0a1426] border border-cyan-500/20 flex items-center justify-center shrink-0 ${iconSizes[size]}`}
      >
        {!imgFailed ? (
          <img
            src={SECFACTOR_ICON_SRC}
            alt="secfactor icon"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <ShieldCheck className="h-1/2 w-1/2 text-cyan-400" />
        )}
      </div>
      {showWordmark && (
        <span className={`font-bold tracking-tight whitespace-nowrap shrink-0 ${textSizes[size]}`}>
          <span className="text-white">sec</span>
          <span className="text-sky-400">factor</span>
        </span>
      )}
    </div>
  );
}
