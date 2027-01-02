import type { MeResponse, RequestDetail } from '@aether/contracts';
import { describe, expect, it } from 'vitest';
import { canCreateRequest, getRequestActions } from './request-actions-model';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';

function makeRequest(overrides: Partial<RequestDetail> = {}): RequestDetail {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    project: { id: PROJECT_ID, code: 'ONE1', name: 'Dự án Một', status: 'active' },
    kind: 'qa',
    title: 'Kiểm thử thanh toán',
    priority: 'normal',
    status: 'submitted',
    requester: { id: 'user-member', email: 'member@garena.vn', displayName: 'Thành viên' },
    estimatedMinutes: 120,
    mode: null,
    durationMinutes: null,
    revision: 1,
    createdAt: '2027-01-02T00:00:00.000Z',
    updatedAt: '2027-01-02T00:00:00.000Z',
    description: '',
    acceptedAt: null,
    acceptedBy: null,
    completedAt: null,
    completedBy: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    ...overrides,
  };
}

function makeMe(overrides: Partial<MeResponse> = {}): MeResponse {
  return {
    user: {
      id: 'user-qa',
      email: 'qa@garena.vn',
      displayName: 'QA',
      systemRole: 'qa',
      status: 'active',
    },
    permissions: [
      'project:read',
      'request:read',
      'request:create',
      'request:update',
      'request:cancel',
      'request:accept',
    ],
    projects: [],
    ...overrides,
  };
}

function memberMe(role: 'member' | 'manager' | 'viewer', userId = 'user-member'): MeResponse {
  return makeMe({
    user: {
      id: userId,
      email: 'member@garena.vn',
      displayName: 'Thành viên',
      systemRole: 'member',
      status: 'active',
    },
    permissions: [],
    projects: [
      {
        id: PROJECT_ID,
        code: 'ONE1',
        name: 'Dự án Một',
        status: 'active',
        title: null,
        role,
        grants: [],
        isPic: false,
        qaPosition: null,
        permissions:
          role === 'viewer'
            ? ['project:read', 'request:read']
            : [
                'project:read',
                'request:read',
                'request:create',
                'request:update',
                'request:cancel',
              ],
      },
    ],
  });
}

function action(me: MeResponse | null, request: RequestDetail, key: string) {
  return getRequestActions(request, me).find((entry) => entry.key === key)!;
}

describe('getRequestActions', () => {
  it('QA toàn cục tiếp nhận được yêu cầu qa đang submitted, chưa hoàn tất được', () => {
    const me = makeMe();
    const request = makeRequest();
    expect(action(me, request, 'accept').enabled).toBe(true);
    expect(action(me, request, 'complete').enabled).toBe(false);
    expect(action(me, request, 'complete').reason).toBeTruthy();
    expect(action(me, request, 'edit').enabled).toBe(true);
    expect(action(me, request, 'cancel').enabled).toBe(true);
  });

  it('yêu cầu server đang submitted tiếp nhận được (tạo lượt), hoàn tất qua bảng Hàng đợi', () => {
    const me = makeMe();
    const request = makeRequest({
      kind: 'server',
      estimatedMinutes: null,
      mode: 'test',
      durationMinutes: 360,
    });
    expect(action(me, request, 'accept').enabled).toBe(true);
    expect(action(me, request, 'complete').enabled).toBe(false);
    expect(action(me, request, 'complete').reason).toContain('Hàng đợi');
    expect(action(me, request, 'cancel').enabled).toBe(true);
  });

  it('khóa sửa khi lượt Server đang chạy', () => {
    const me = makeMe();
    const request = makeRequest({ kind: 'server', mode: 'draft', durationMinutes: 60 });
    const actions = getRequestActions(request, me, { hasInProgressServerRun: true });
    const edit = actions.find((item) => item.key === 'edit');
    expect(edit?.enabled).toBe(false);
    expect(edit?.reason).toContain('đang chạy');
  });

  it('thành viên thường chỉ sửa/hủy yêu cầu của mình khi còn submitted', () => {
    const me = memberMe('member');
    expect(action(me, makeRequest(), 'edit').enabled).toBe(true);
    expect(action(me, makeRequest(), 'cancel').enabled).toBe(true);
    expect(action(me, makeRequest(), 'accept').enabled).toBe(false);

    const other = makeRequest({
      requester: { id: 'user-other', email: 'o@garena.vn', displayName: 'Người khác' },
    });
    expect(action(me, other, 'edit').enabled).toBe(false);
    expect(action(me, other, 'edit').reason).toBeTruthy();
    expect(action(me, other, 'cancel').enabled).toBe(false);

    const acceptedOwn = makeRequest({ status: 'accepted' });
    expect(action(me, acceptedOwn, 'edit').enabled).toBe(false);
    expect(action(me, acceptedOwn, 'cancel').enabled).toBe(false);
  });

  it('quản lý dự án sửa/hủy được mọi yêu cầu trong dự án kể cả khi accepted', () => {
    const me = memberMe('manager');
    const acceptedOther = makeRequest({
      status: 'accepted',
      requester: { id: 'user-other', email: 'o@garena.vn', displayName: 'Người khác' },
    });
    expect(action(me, acceptedOther, 'edit').enabled).toBe(true);
    expect(action(me, acceptedOther, 'cancel').enabled).toBe(true);
  });

  it('viewer không có hành động ghi nào', () => {
    const me = memberMe('viewer');
    const request = makeRequest();
    for (const key of ['edit', 'accept', 'complete', 'cancel']) {
      expect(action(me, request, key).enabled).toBe(false);
    }
  });

  it('dự án archived chặn mọi mutation kể cả với Admin, kèm lý do', () => {
    const me = makeMe({
      user: {
        id: 'user-admin',
        email: 'admin@garena.vn',
        displayName: 'Quản trị',
        systemRole: 'admin',
        status: 'active',
      },
    });
    const request = makeRequest({
      project: { id: PROJECT_ID, code: 'ONE1', name: 'Dự án Một', status: 'archived' },
    });
    for (const key of ['edit', 'accept', 'complete', 'cancel']) {
      const entry = action(me, request, key);
      expect(entry.enabled).toBe(false);
      expect(entry.reason).toContain('lưu trữ');
    }
  });

  it('yêu cầu đã kết thúc không sửa/hủy được nữa', () => {
    const me = makeMe();
    const request = makeRequest({ status: 'completed' });
    expect(action(me, request, 'edit').enabled).toBe(false);
    expect(action(me, request, 'cancel').enabled).toBe(false);
  });

  it('chưa đăng nhập thì mọi hành động đều tắt', () => {
    const request = makeRequest();
    for (const key of ['edit', 'accept', 'complete', 'cancel']) {
      expect(action(null, request, key).enabled).toBe(false);
    }
  });
});

describe('canCreateRequest', () => {
  it('QA tạo toàn cục được, thành viên chỉ tạo trong dự án mình', () => {
    expect(canCreateRequest(makeMe(), { type: 'global' })).toBe(true);
    expect(canCreateRequest(memberMe('member'), { type: 'global' })).toBe(false);
    expect(canCreateRequest(memberMe('member'), { type: 'project', projectId: PROJECT_ID })).toBe(
      true,
    );
    expect(
      canCreateRequest(memberMe('member'), {
        type: 'project',
        projectId: '99999999-9999-4999-8999-999999999999',
      }),
    ).toBe(false);
    expect(canCreateRequest(memberMe('viewer'), { type: 'project', projectId: PROJECT_ID })).toBe(
      false,
    );
    expect(canCreateRequest(null, { type: 'global' })).toBe(false);
  });
});
