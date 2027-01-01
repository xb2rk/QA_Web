import { Link } from '@tanstack/react-router';
import { FolderKanban, Plus, ShieldCheck, Users } from 'lucide-react';
import { PageHeader } from '@/components/patterns/page-header';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  PROJECT_QA_POSITION_LABELS,
  PROJECT_ROLE_LABELS,
  SYSTEM_ROLE_LABELS,
} from '@/lib/auth/labels';
import { buttonVariants } from '@/components/ui/button';
import { hasPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import { getInitials } from '@/lib/utils';

export function HomePage() {
  const { me } = useSession();

  if (!me) {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tổng quan"
        description={`Xin chào, ${me.user.displayName}. Đây là không gian làm việc QA nội bộ của bạn.`}
        actions={
          <>
            <Link
              to="/members"
              search={{ page: 1, pageSize: 20 }}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <Users aria-hidden="true" />
              Danh bạ thành viên
            </Link>
            {hasPermission(me, 'project:create') ? (
              <Link
                to="/projects"
                search={{ page: 1, pageSize: 20, create: '1' }}
                className={buttonVariants({ size: 'sm' })}
              >
                <Plus aria-hidden="true" />
                Tạo dự án
              </Link>
            ) : (
              <Link
                to="/projects"
                search={{ page: 1, pageSize: 20 }}
                className={buttonVariants({ size: 'sm' })}
              >
                <FolderKanban aria-hidden="true" />
                Xem tất cả dự án
              </Link>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Tài khoản của bạn</CardTitle>
            <CardDescription>Thông tin từ phiên đăng nhập hiện tại.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-4">
              <Avatar className="size-12">
                <AvatarFallback className="text-sm">
                  {getInitials(me.user.displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate font-semibold text-ink">{me.user.displayName}</p>
                <p className="truncate text-sm text-muted">{me.user.email}</p>
              </div>
              <Badge>{SYSTEM_ROLE_LABELS[me.user.systemRole]}</Badge>
            </div>

            <Separator className="my-4" />

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              <span>
                Quyền hiệu lực:{' '}
                <strong className="font-semibold text-ink">{me.permissions.length}</strong>
              </span>
              <span>
                Dự án được giao:{' '}
                <strong className="font-semibold text-ink">{me.projects.length}</strong>
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Dự án của bạn</CardTitle>
            <CardDescription>Dự án mà tài khoản hiện tại được cấp quyền.</CardDescription>
          </CardHeader>
          <CardContent>
            {me.projects.length === 0 ? (
              <div className="flex items-start gap-3 rounded-panel border border-dashed border-line bg-soft p-4 text-sm leading-relaxed text-muted">
                <FolderKanban className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                <p>
                  Bạn chưa được cấp quyền vào dự án nào. Khi được thêm vào dự án, thông tin sẽ xuất
                  hiện tại đây.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {me.projects.map((project) => (
                  <li
                    key={project.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-soft px-3 py-2 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold tracking-[0.08em] text-muted">
                        {project.code}
                      </span>
                      <span className="block truncate font-medium text-ink">{project.name}</span>
                    </span>
                    <span className="flex flex-wrap justify-end gap-1.5">
                      {project.isPic ? <Badge variant="info">PIC</Badge> : null}
                      {project.qaPosition ? (
                        <Badge variant="outline">
                          {PROJECT_QA_POSITION_LABELS[project.qaPosition]}
                        </Badge>
                      ) : null}
                      <Badge variant="secondary">{PROJECT_ROLE_LABELS[project.role]}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex items-start gap-3 rounded-panel border border-line bg-surface px-4 py-3 text-sm leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
        <p>Hàng đợi yêu cầu QA toàn workspace sẽ mở ở giai đoạn tiếp theo.</p>
      </div>
    </div>
  );
}
