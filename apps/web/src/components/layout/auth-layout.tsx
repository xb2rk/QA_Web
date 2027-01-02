import * as React from 'react';
import { BrandLockup } from './brand';
import { CoverLandscape } from './cover-landscape';

export interface AuthLayoutProps {
  children: React.ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div data-slot="auth-layout" className="grid min-h-svh bg-surface lg:grid-cols-[1.05fr_1fr]">
      <section aria-label="Aether" className="relative hidden overflow-hidden bg-cover-2 lg:block">
        <CoverLandscape className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-x-0 top-[28%] flex -translate-y-1/2 justify-center px-8">
          <BrandLockup tone="dark" size="lg" />
        </div>
      </section>

      <section className="relative flex min-h-svh flex-col bg-surface">
        <div className="relative h-[clamp(190px,31svh,290px)] shrink-0 overflow-hidden bg-cover-2 lg:hidden">
          <CoverLandscape className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-x-0 top-[32%] flex -translate-y-1/2 justify-center px-8">
            <BrandLockup tone="dark" size="lg" />
          </div>
        </div>

        <main className="flex flex-1 items-center justify-center px-6 py-8 sm:px-8 lg:px-10 lg:py-12">
          <div className="w-full min-w-0 max-w-[360px]">{children}</div>
        </main>
      </section>
    </div>
  );
}
