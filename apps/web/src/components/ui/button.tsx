import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-brand text-surface hover:bg-brand-pressed active:bg-brand-pressed/90',
        secondary:
          'border border-line bg-soft text-ink hover:border-control-border hover:bg-hover active:bg-brand-tint',
        outline:
          'border border-control-border bg-surface text-ink hover:border-edge hover:bg-hover active:bg-brand-tint',
        ghost: 'text-body hover:bg-hover hover:text-ink active:bg-brand-tint/70',
        destructive: 'bg-danger text-surface hover:bg-danger/90 active:bg-danger/80',
        link: 'text-brand underline-offset-4 hover:underline active:text-brand-pressed',
      },
      size: {
        sm: 'h-8 px-3 text-xs max-sm:h-11',
        default: 'h-9 px-4 max-sm:h-11',
        lg: 'h-10 px-5 max-sm:h-11',
        icon: 'size-9 max-sm:size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={asChild ? disabled : disabled || loading}
      type={asChild ? undefined : type}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {children}
        </>
      )}
    </Comp>
  );
}
