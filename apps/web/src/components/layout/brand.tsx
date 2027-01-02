import { cn } from '@/lib/utils';

export interface AetherMarkProps {
  className?: string | undefined;
  accent?: 'brand' | 'mint' | undefined;
}

/**
 * Dấu Aether ba nét kế thừa từ bản gốc QA_Web (`AetherBrand` / `Brand`).
 * Nét giữa dùng `currentColor`, hai nét còn lại dùng màu nhấn.
 */
export function AetherMark({ className, accent = 'brand' }: AetherMarkProps) {
  return (
    <svg
      viewBox="0 0 76 72"
      aria-hidden="true"
      focusable="false"
      className={cn('shrink-0', accent === 'mint' ? 'fill-mint' : 'fill-brand', className)}
    >
      <path d="M3 65 34 6h8L22 52l-6 13Z" />
      <path className="fill-current" d="M42 6 74 65H59L38 23Z" />
      <path d="M21 62 29 45 51 35 56 45Z" />
    </svg>
  );
}

const sizeClasses = {
  sm: 'text-lg',
  md: 'text-brandmark',
  lg: 'text-[clamp(40px,10vw,58px)] lg:text-[clamp(52px,5.6vw,100px)]',
} as const;

export interface BrandLockupProps {
  /** `light`: chữ sáng cho nền tối (sidebar); `dark`: chữ navy cho nền sáng (login). */
  tone?: 'light' | 'dark';
  size?: keyof typeof sizeClasses;
  className?: string;
}

export function BrandLockup({ tone = 'light', size = 'md', className }: BrandLockupProps) {
  return (
    <span
      data-slot="brand-lockup"
      className={cn(
        'inline-flex min-w-0 items-center gap-[0.21em]',
        sizeClasses[size],
        tone === 'light' ? 'text-surface' : 'text-nav',
        className,
      )}
    >
      <AetherMark accent={tone === 'light' ? 'mint' : 'brand'} className="h-[1em] w-[1.04em]" />
      <span className="min-w-0 leading-[1.14] font-semibold tracking-[-0.055em]">Aether</span>
    </span>
  );
}
