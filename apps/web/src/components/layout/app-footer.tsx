import { AetherMark } from './brand';

const APP_VERSION = __APP_VERSION__;

export function AppFooter() {
  const environmentLabel = import.meta.env.DEV ? 'DEV' : 'Production';

  return (
    <footer
      data-slot="app-footer"
      className="border-t border-line bg-surface px-4 py-3 text-[13px] leading-relaxed text-muted sm:px-6 lg:px-8"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2">
        <span className="inline-flex items-center gap-2 font-semibold text-body">
          <AetherMark className="size-4" accent="brand" />
          Aether · v{APP_VERSION}
        </span>
        <span>Thông tin chỉ dành cho người được cấp quyền</span>
        <span className="sm:ml-auto">Google Workspace · @garena.vn · {environmentLabel}</span>
      </div>
    </footer>
  );
}
