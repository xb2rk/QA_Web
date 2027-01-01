// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { Capability, MeResponse } from '@aether/contracts';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeTree } from '@/routeTree.gen';
import { AppProviders, createAppQueryClient } from './providers';
import type { RouterContext } from './router-context';
import { guardProtectedRoute } from './route-guards';

const envState = vi.hoisted(() => ({ debug: false }));

vi.mock('@/lib/env', () => ({
  webEnv: {
    get VITE_ENABLE_DEBUG() {
      return envState.debug;
    },
    VITE_API_BASE_URL: 'http://localhost/api/v1',
  },
}));

const ALL_CAPABILITIES: Capability[] = [
  'project:read',
  'project:create',
  'project:update',
  'project:link:manage',
  'project:member:manage',
  'project:archive',
  'request:read',
  'request:create',
  'request:update',
  'request:cancel',
  'request:accept',
  'schedule:read',
  'schedule:manage',
  'server_queue:read',
  'server_queue:manage',
  'member:read',
  'user:manage',
  'audit:read',
  'settings:manage',
];

const adminMe: MeResponse = {
  user: {
    id: 'user-admin',
    email: 'admin@garena.vn',
    displayName: 'Quản trị viên',
    systemRole: 'admin',
    status: 'active',
  },
  permissions: ALL_CAPABILITIES,
  projects: [],
};

const memberMe: MeResponse = {
  user: {
    id: 'user-member',
    email: 'member@garena.vn',
    displayName: 'Thành viên',
    systemRole: 'member',
    status: 'active',
  },
  permissions: [],
  projects: [],
};

const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock as unknown as typeof fetch;
  return mock;
});

let currentMe: MeResponse | null = null;
let meRequestCount = 0;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function handleFetch(input: RequestInfo | URL): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const pathname = new URL(url, 'http://localhost').pathname;

  if (pathname === '/api/v1/me') {
    meRequestCount += 1;
    if (!currentMe) {
      return jsonResponse({ error: { code: 'AUTH_REQUIRED', message: 'Chưa đăng nhập.' } }, 401);
    }
    return jsonResponse(currentMe);
  }

  if (pathname === '/api/v1/auth/config') {
    return jsonResponse({ googleLoginEnabled: false, devLoginEnabled: false });
  }

  return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy.' } }, 404);
}

beforeEach(() => {
  envState.debug = false;
  currentMe = null;
  meRequestCount = 0;
  fetchMock.mockReset();
  fetchMock.mockImplementation(handleFetch);
});

afterEach(() => {
  cleanup();
});

function renderApp(initialPath: string, me: MeResponse | null) {
  currentMe = me;
  const queryClient = createAppQueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [initialPath] }),
    defaultPendingMs: 0,
    defaultPendingMinMs: 0,
  });

  render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );

  return { router, queryClient };
}

describe('Aether router guard', () => {
  it('redirects unauthenticated / to /login?redirect=%2F once without looping', async () => {
    const { router } = renderApp('/', null);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
    });

    expect(router.state.location.search).toMatchObject({ redirect: '/' });
    expect(router.state.location.href).toContain('redirect=%2F');
    expect(document.title).toBe('Đăng nhập · Aether');
    expect(meRequestCount).toBe(1);

    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toMatchObject({ redirect: '/' });
    expect(meRequestCount).toBe(1);
  });

  it('allows an authenticated user into / and redirects /login back to /', async () => {
    const first = renderApp('/', adminMe);
    expect(await screen.findByRole('heading', { level: 1, name: 'Tổng quan' })).toBeInTheDocument();
    expect(first.router.state.location.pathname).toBe('/');
    expect(document.title).toBe('Tổng quan · Aether');
    cleanup();

    const second = renderApp('/login', adminMe);
    await waitFor(() => {
      expect(second.router.state.location.pathname).toBe('/');
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Tổng quan' })).toBeInTheDocument();
  });

  it('redirects to /forbidden when the matched route capability is missing', async () => {
    const rootRoute = createRootRouteWithContext<RouterContext>()({
      component: () => <Outlet />,
    });
    const protectedRoute = createRoute({
      getParentRoute: () => rootRoute,
      id: 'protected',
      beforeLoad: ({ context, location, matches }) =>
        guardProtectedRoute({ queryClient: context.queryClient, location, matches }),
      component: () => <Outlet />,
    });
    const securedRoute = createRoute({
      getParentRoute: () => protectedRoute,
      path: '/secured',
      staticData: { title: 'Bảo mật', capability: { anyOf: ['user:manage'] } },
      component: () => <h1>Trang bảo mật</h1>,
    });
    const forbiddenRoute = createRoute({
      getParentRoute: () => protectedRoute,
      path: '/forbidden',
      component: () => <h1>Không có quyền</h1>,
    });
    const testRouteTree = rootRoute.addChildren([
      protectedRoute.addChildren([securedRoute, forbiddenRoute]),
    ]);

    currentMe = memberMe;
    const queryClient = createAppQueryClient();
    const router = createRouter({
      routeTree: testRouteTree,
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ['/secured'] }),
    });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Không có quyền' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/forbidden');
  });

  it('scopes project route access to membership in that project', async () => {
    const memberOfA: MeResponse = {
      ...memberMe,
      projects: [
        {
          id: 'project-a',
          code: 'PA',
          name: 'Dự án A',
          status: 'active',
          title: null,
          role: 'viewer',
          grants: [],
          isPic: false,
          qaPosition: null,
          permissions: ['project:read'],
        },
      ],
    };

    function renderProjectTree(initialPath: string) {
      const rootRoute = createRootRouteWithContext<RouterContext>()({
        component: () => <Outlet />,
      });
      const protectedRoute = createRoute({
        getParentRoute: () => rootRoute,
        id: 'protected',
        beforeLoad: ({ context, location, matches }) =>
          guardProtectedRoute({ queryClient: context.queryClient, location, matches }),
        component: () => <Outlet />,
      });
      const teamRoute = createRoute({
        getParentRoute: () => protectedRoute,
        path: '/projects/$projectId/team',
        staticData: {
          title: 'Thành viên',
          capability: { anyOf: ['project:read'], projectParam: 'projectId' },
        },
        component: () => <h1>Trang thành viên</h1>,
      });
      const forbiddenRoute = createRoute({
        getParentRoute: () => protectedRoute,
        path: '/forbidden',
        component: () => <h1>Không có quyền</h1>,
      });
      const testRouteTree = rootRoute.addChildren([
        protectedRoute.addChildren([teamRoute, forbiddenRoute]),
      ]);

      currentMe = memberOfA;
      const queryClient = createAppQueryClient();
      const router = createRouter({
        routeTree: testRouteTree,
        context: { queryClient },
        history: createMemoryHistory({ initialEntries: [initialPath] }),
      });
      render(
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      return router;
    }

    const allowed = renderProjectTree('/projects/project-a/team');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Trang thành viên' }),
    ).toBeInTheDocument();
    expect(allowed.state.location.pathname).toBe('/projects/project-a/team');
    cleanup();

    const denied = renderProjectTree('/projects/project-b/team');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Không có quyền' }),
    ).toBeInTheDocument();
    expect(denied.state.location.pathname).toBe('/forbidden');
  });

  it('returns 404 for /debug when the debug build flag is off', async () => {
    envState.debug = false;
    const { router } = renderApp('/debug', adminMe);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy trang' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/debug');
    expect(screen.queryByRole('heading', { name: 'Debug' })).not.toBeInTheDocument();
    expect(screen.queryByText('Sức khỏe dịch vụ')).not.toBeInTheDocument();
    cleanup();

    const uiKit = renderApp('/debug/ui-kit', adminMe);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy trang' }),
    ).toBeInTheDocument();
    expect(uiKit.router.state.location.pathname).toBe('/debug/ui-kit');
    expect(screen.queryByRole('heading', { name: 'Debug' })).not.toBeInTheDocument();
    expect(screen.queryByText('Nút & trạng thái')).not.toBeInTheDocument();
  });

  it('renders the debug hub tabs and menu item when the debug build flag is on', async () => {
    envState.debug = true;
    const { router } = renderApp('/debug', adminMe);

    expect(await screen.findByRole('heading', { level: 1, name: 'Debug' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/debug');
    expect(screen.getByRole('link', { name: 'Debug' })).toBeInTheDocument();
    const debugTabs = within(screen.getByRole('navigation', { name: 'Mục Debug' }));
    expect(debugTabs.getByRole('link', { name: 'Tổng quan' })).toBeInTheDocument();
    expect(debugTabs.getByRole('link', { name: 'Hệ thống' })).toBeInTheDocument();
    expect(debugTabs.getByRole('link', { name: 'Tài khoản dev' })).toBeInTheDocument();
    expect(debugTabs.getByRole('link', { name: 'UI Kit' })).toBeInTheDocument();
    expect(await screen.findByText('Phiên hiện tại')).toBeInTheDocument();
    expect(screen.getByText('Cấu hình xác thực')).toBeInTheDocument();
  });

  it('renders the system and dev tabs from URL search params', async () => {
    envState.debug = true;

    renderApp('/debug?tab=system', adminMe);
    expect(await screen.findByText('Sức khỏe dịch vụ')).toBeInTheDocument();
    expect(screen.getByText('Build & môi trường')).toBeInTheDocument();
    cleanup();

    renderApp('/debug?tab=dev', adminMe);
    expect(await screen.findByText('Đổi tài khoản seed')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Phiên hiện tại' })).toBeInTheDocument();
    expect(screen.getAllByText('admin@garena.vn').length).toBeGreaterThan(0);
  });

  it('keeps header clean on Home and opens search palette from the header', async () => {
    renderApp('/', adminMe);

    expect(await screen.findByRole('heading', { level: 1, name: 'Tổng quan' })).toBeInTheDocument();
    expect(screen.queryByText('Nền tảng QA nội bộ')).not.toBeInTheDocument();
    expect(screen.queryByText('Không có ngữ cảnh')).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Tìm kiếm nhanh' })[0]!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    const input = screen.getByRole('combobox', { name: 'Tìm kiếm nhanh' });
    expect(screen.getByRole('option', { name: 'Tổng quan' })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'khong-co-trang' } });
    expect(screen.getByText(/Không tìm thấy kết quả/)).toBeInTheDocument();
  });
});
