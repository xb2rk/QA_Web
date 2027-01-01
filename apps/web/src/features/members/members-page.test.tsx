// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { MeResponse } from '@aether/contracts';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeTree } from '@/routeTree.gen';
import { AppProviders, createAppQueryClient } from '@/app/providers';

vi.mock('@/lib/env', () => ({
  webEnv: { VITE_ENABLE_DEBUG: false, VITE_API_BASE_URL: 'http://localhost/api/v1' },
}));

const adminMe: MeResponse = {
  user: {
    id: 'user-admin',
    email: 'admin@garena.vn',
    displayName: 'Quản trị viên',
    systemRole: 'admin',
    status: 'active',
  },
  permissions: ['member:read', 'user:manage', 'project:read'],
  projects: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock as unknown as typeof fetch;
  return mock;
});

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const pathname = new URL(url, 'http://localhost').pathname;
    if (pathname.endsWith('/me')) return jsonResponse(adminMe);
    if (pathname.endsWith('/auth/config')) {
      return jsonResponse({ googleLoginEnabled: false, devLoginEnabled: false });
    }
    if (pathname.endsWith('/members')) {
      return jsonResponse({
        items: [
          { id: 'u1', email: 'member@garena.vn', displayName: 'Thành viên', systemRole: 'member' },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      });
    }
    return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy.' } }, 404);
  });
});

afterEach(() => cleanup());

describe('MembersPage (route integration)', () => {
  it('renders the directory for an admin', async () => {
    const queryClient = createAppQueryClient();
    const router = createRouter({
      routeTree,
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ['/members'] }),
    });

    render(
      <AppProviders queryClient={queryClient}>
        <RouterProvider router={router} />
      </AppProviders>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Thành viên' }),
    ).toBeInTheDocument();
    // Bảng desktop và danh sách mobile cùng tồn tại trong DOM (ẩn bằng CSS theo breakpoint).
    expect((await screen.findAllByText('member@garena.vn')).length).toBeGreaterThan(0);
  });
});
