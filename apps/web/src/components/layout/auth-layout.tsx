import * as React from 'react';
import { BrandLockup } from './brand';

export interface AuthLayoutProps {
  children: React.ReactNode;
}

const PINE_PATH = 'M0 -26 L7 -10 L3 -10 L9 2 L3 2 L10 14 L-10 14 L-3 2 L-9 2 L-3 -10 L-7 -10 Z';

interface Ridge {
  fill: string;
  points: string;
  trees: ReadonlyArray<readonly [number, number, number]>;
}

const RIDGES: readonly Ridge[] = [
  {
    fill: 'fill-brand opacity-25',
    points:
      'M0 478 L70 458 L150 472 L230 452 L310 470 L390 458 L470 474 L550 460 L630 472 L710 456 L800 468 L800 900 L0 900 Z',
    trees: [],
  },
  {
    fill: 'fill-brand opacity-40',
    points:
      'M0 538 L80 512 L170 532 L260 508 L350 530 L440 514 L530 534 L620 516 L710 532 L800 518 L800 900 L0 900 Z',
    trees: [],
  },
  {
    fill: 'fill-nav-active opacity-55',
    points:
      'M0 606 L70 578 L150 600 L240 576 L330 602 L420 584 L510 606 L600 586 L690 602 L800 584 L800 900 L0 900 Z',
    trees: [
      [96, 596, 0.9],
      [286, 592, 1.1],
      [452, 600, 0.8],
      [636, 598, 1],
      [752, 594, 0.9],
    ],
  },
  {
    fill: 'fill-nav-active opacity-75',
    points:
      'M0 684 L90 654 L180 680 L270 656 L360 682 L450 660 L540 684 L630 662 L720 680 L800 664 L800 900 L0 900 Z',
    trees: [
      [60, 676, 1.2],
      [150, 672, 0.9],
      [230, 676, 1.1],
      [320, 678, 1.3],
      [410, 674, 1],
      [500, 680, 1],
      [580, 678, 1.2],
      [668, 676, 1.2],
      [770, 672, 0.9],
    ],
  },
  {
    fill: 'fill-nav opacity-90',
    points:
      'M0 762 L100 730 L200 758 L300 734 L400 760 L500 738 L600 762 L700 740 L800 758 L800 900 L0 900 Z',
    trees: [
      [40, 756, 1.4],
      [130, 750, 1.1],
      [190, 754, 1.3],
      [240, 754, 1.5],
      [320, 756, 1.1],
      [380, 758, 1.2],
      [470, 756, 1.5],
      [540, 756, 1.4],
      [610, 754, 1.2],
      [660, 752, 1.1],
      [760, 754, 1.3],
    ],
  },
  {
    fill: 'fill-nav',
    points:
      'M0 838 L110 812 L220 840 L330 816 L440 842 L550 820 L660 844 L800 824 L800 900 L0 900 Z',
    trees: [
      [70, 834, 1.6],
      [130, 832, 1.2],
      [180, 830, 1.3],
      [240, 834, 1.5],
      [300, 836, 1.7],
      [370, 836, 1.3],
      [430, 838, 1.4],
      [500, 836, 1.6],
      [580, 834, 1.6],
      [650, 834, 1.2],
      [710, 832, 1.3],
      [770, 834, 1.4],
    ],
  },
];

function CoverLandscape({ className }: { className?: string | undefined }) {
  const skyId = `cover-sky-${React.useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      viewBox="0 0 800 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--color-cover-1)' }} />
          <stop offset="68%" style={{ stopColor: 'var(--color-cover-2)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--color-cover-3)' }} />
        </linearGradient>
      </defs>
      <rect width="800" height="900" fill={`url(#${skyId})`} />
      <circle cx="520" cy="452" r="58" className="fill-surface opacity-90" />
      <g fill="none" strokeWidth="2.4" strokeLinecap="round" className="stroke-nav opacity-70">
        <path d="M-14 0 Q-7 -7 0 0 Q7 -7 14 0" transform="translate(185 392)" />
        <path d="M-14 0 Q-7 -7 0 0 Q7 -7 14 0" transform="translate(158 412) scale(0.7)" />
        <path d="M-14 0 Q-7 -7 0 0 Q7 -7 14 0" transform="translate(216 410) scale(0.6)" />
        <path d="M-14 0 Q-7 -7 0 0 Q7 -7 14 0" transform="translate(238 396) scale(0.45)" />
      </g>
      {RIDGES.map((ridge) => (
        <g key={ridge.points.slice(0, 24)}>
          <path d={ridge.points} className={ridge.fill} />
          {ridge.trees.map(([x, y, scale]) => (
            <path
              key={`${x}-${y}`}
              d={PINE_PATH}
              transform={`translate(${x} ${y}) scale(${scale})`}
              className="fill-nav"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div data-slot="auth-layout" className="grid min-h-svh bg-surface lg:grid-cols-[1.05fr_1fr]">
      <section aria-label="Aether" className="relative hidden overflow-hidden bg-cover-2 lg:block">
        <CoverLandscape className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-x-0 top-[26%] flex -translate-y-1/2 justify-center px-8">
          <BrandLockup tone="dark" size="lg" />
        </div>
      </section>

      <section className="relative flex min-h-svh flex-col bg-surface">
        <div className="relative flex h-[clamp(190px,31svh,290px)] shrink-0 items-center justify-center overflow-hidden bg-cover-2 lg:hidden">
          <CoverLandscape className="absolute inset-0 h-full w-full" />
          <span className="relative">
            <BrandLockup tone="dark" size="lg" />
          </span>
        </div>

        <main className="flex flex-1 items-center justify-center px-6 py-8 sm:px-8 lg:px-10 lg:py-12">
          <div className="w-full max-w-[360px]">{children}</div>
        </main>
      </section>
    </div>
  );
}
