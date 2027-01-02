import * as React from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      type={type}
      className={cn(
        'flex h-9 w-full min-w-0 rounded-control border border-control-border bg-surface px-3 py-1 text-sm text-ink shadow-none transition-colors duration-150 placeholder:text-subtle hover:border-edge focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand disabled:cursor-not-allowed disabled:border-line disabled:bg-soft disabled:text-muted aria-invalid:border-danger aria-invalid:hover:border-danger max-sm:h-11 max-sm:text-base',
        className,
      )}
      {...props}
    />
  );
}
