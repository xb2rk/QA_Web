import type { MeResponse } from '@aether/contracts';
import { Link } from '@tanstack/react-router';
import { FolderKanban, ShieldCheck } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { EmptyState } from '@/components/patterns/empty-state';
import { PageHeader } from '@/components/patterns/page-header';
import { UserStatusBadge } from '@/components/patterns/status-badge';
import {
  PROJECT_QA_POSITION_LABELS,
  PROJECT_ROLE_LABELS,
  SYSTEM_ROLE_LABELS,
  groupCapabilities,
} from '@/lib/auth/labels';
import { useSession } from '@/lib/auth/session';
import { getInitials } from '@/lib/utils';

export function ProfilePageContent({ me }: { me: MeResponse }) {
  const permissionGroups = groupCapabilities(me.permissions);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hồ sơ của bạn"
        description="Thông tin tài khoản, quyền hiệu lực và các dự án bạn đang tham gia."
      />

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Tài khoản</CardTitle>
            <CardDescription>Đăng nhập bằng Google Workspace @garena.vn</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar className="size-14">
                <AvatarFallback className="text-base">
                  {getInitials(me.user.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold text-ink">{me.user.displayName}</p>
                <p className="truncate text-sm text-muted">{me.user.email}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                <Badge variant={me.user.systemRole === 'admin' ? 'default' : 'secondary'}>
                  {SYSTEM_ROLE_LABELS[me.user.systemRole]}
                </Badge>
                <UserStatusBadge status={me.user.status} />
              </div>
            </div>

            <Separator />

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium text-muted">Quyền hiệu lực toàn workspace</p>
                <p className="mt-1 text-lg font-semibold text-ink">{me.permissions.length}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Dự án đang tham gia</p>
                <p className="mt-1 text-lg font-semibold text-ink">{me.projects.length}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">Phân công PIC/QA</p>
                <p className="mt-1 text-lg font-semibold text-ink">
                  {me.projects.filter((project) => project.isPic || project.qaPosition).length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
              Quyền hiệu lực
            </CardTitle>
            <CardDescription>Quyền toàn workspace cộng với quyền theo từng dự án.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {permissionGroups.length === 0 ? (
              <p className="text-sm text-muted">Tài khoản chưa có quyền nghiệp vụ nào.</p>
            ) : (
              permissionGroups.map((group) => (
                <div key={group.label}>
                  <p className="text-xs font-medium text-muted">{group.label}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {group.items.map((capability) => (
                      <Badge key={capability} variant="secondary">
                        {capability}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dự án của bạn</CardTitle>
          <CardDescription>Vai trò, quyền xem lịch và phân công tại từng dự án.</CardDescription>
        </CardHeader>
        <CardContent>
          {me.projects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="Bạn chưa thuộc dự án nào"
              description="Khi được thêm vào dự án, dự án sẽ xuất hiện tại đây cùng vai trò và phân công của bạn."
              className="border-0 bg-transparent py-4"
            />
          ) : (
            <ul className="divide-y divide-line">
              {me.projects.map((project) => (
                <li key={project.id}>
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: project.id }}
                    className="flex flex-wrap items-center gap-3 rounded-control px-2 py-3.5 transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-semibold tracking-[0.08em] text-muted">
                        {project.code}
                      </span>
                      <span className="block truncate font-medium text-ink">{project.name}</span>
                    </span>
                    {project.isPic ? <Badge variant="info">PIC</Badge> : null}
                    {project.qaPosition ? (
                      <Badge variant="outline">
                        {PROJECT_QA_POSITION_LABELS[project.qaPosition]}
                      </Badge>
                    ) : null}
                    <Badge variant="secondary">{PROJECT_ROLE_LABELS[project.role]}</Badge>
                    {project.grants.includes('schedule:read') ? (
                      <Badge variant="success">Xem lịch</Badge>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ProfilePage() {
  const { me } = useSession();
  if (!me) return null;
  return <ProfilePageContent me={me} />;
}
