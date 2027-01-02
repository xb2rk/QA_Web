import { Link } from '@tanstack/react-router';
import { ArrowUpRight, FolderKanban, Plus, ShieldCheck, Users } from 'lucide-react';
import { PageHeader } from '@/components/patterns/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PROJECT_QA_POSITION_LABELS, PROJECT_ROLE_LABELS } from '@/lib/auth/labels';
import { buttonVariants } from '@/components/ui/button';
import { DEFAULT_REQUEST_LIST_PARAMS, requestListSearchFromParams } from '@/features/requests';
import { hasPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';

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

      <Card>
        <CardHeader>
          <CardTitle>Dự án của bạn</CardTitle>
          <CardDescription>
            {me.projects.length} dự án · Mở chi tiết dự án để xem yêu cầu, thành viên và phân công.
          </CardDescription>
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
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {me.projects.map((project) => (
                <li key={project.id}>
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: project.id }}
                    className="flex h-full flex-col gap-2 rounded-panel border border-line bg-soft px-4 py-3.5 transition-colors hover:border-brand/40 hover:bg-surface focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-xs font-semibold tracking-[0.08em] text-muted">
                        {project.code}
                      </span>
                      <ArrowUpRight
                        className="ml-auto size-4 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="font-medium break-words text-ink">{project.name}</span>
                    <span className="mt-auto flex flex-wrap gap-1.5">
                      <Badge variant="secondary">{PROJECT_ROLE_LABELS[project.role]}</Badge>
                      {project.title ? <Badge variant="outline">{project.title}</Badge> : null}
                      {project.isPic ? <Badge variant="info">PIC</Badge> : null}
                      {project.qaPosition ? (
                        <Badge variant="outline">
                          {PROJECT_QA_POSITION_LABELS[project.qaPosition]}
                        </Badge>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-panel border border-line bg-surface px-4 py-3 text-sm leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
        <p>
          Mở mục{' '}
          <Link
            to="/requests"
            search={requestListSearchFromParams(DEFAULT_REQUEST_LIST_PARAMS, {
              includeProjectSearch: true,
            })}
            className="font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand"
          >
            Yêu cầu QA
          </Link>{' '}
          ở menu bên trái (hoặc tab Yêu cầu trong từng dự án) để tạo và theo dõi các yêu cầu kiểm
          thử thuộc phạm vi của bạn.
        </p>
      </div>
    </div>
  );
}
