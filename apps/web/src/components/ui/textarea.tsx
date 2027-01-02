import * as React from 'react';
import { cn } from '@/lib/utils';

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex min-h-24 w-full rounded-control border border-control-border bg-surface px-3 py-2 text-sm text-ink shadow-none transition-colors duration-150 placeholder:text-subtle hover:border-edge focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand disabled:cursor-not-allowed disabled:border-line disabled:bg-soft disabled:text-muted aria-invalid:border-danger aria-invalid:hover:border-danger max-sm:text-base',
        className,
      )}
      {...props}
    />
  );
}
