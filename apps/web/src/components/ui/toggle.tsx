import * as TogglePrimitive from '@radix-ui/react-toggle';
import * as React from 'react';
import { cn } from '@/lib/utils';

export function Toggle({ className, ...props }: React.ComponentProps<typeof TogglePrimitive.Root>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(
        'inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-control border border-transparent px-3 text-sm font-medium text-body transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-50 data-[state=on]:border-line data-[state=on]:bg-brand-tint data-[state=on]:text-brand',
        className,
      )}
      {...props}
    />
  );
}
