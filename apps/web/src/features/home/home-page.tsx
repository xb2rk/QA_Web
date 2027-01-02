import type { MeResponse } from '@aether/contracts';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, FolderKanban, Plus, ShieldCheck, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/patterns/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PROJECT_QA_POSITION_LABELS, PROJECT_ROLE_LABELS } from '@/lib/auth/labels';
import { buttonVariants } from '@/components/ui/button';
import {
  DEFAULT_REQUEST_LIST_PARAMS,
  requestListSearchFromParams,
  requestsQueryOptions,
} from '@/features/requests';
import { addDaysKey, scheduleQueryOptions, todayKey, vnDayStartISO } from '@/features/sessions';
import { serverQueueQueryOptions } from '@/features/server-queue';
import { hasGlobalRole, hasPermission } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';

interface StatCardProps {
  title: string;
  count: number | undefined;
  description: string;
  children?: ReactNode;
}

function StatCard({ title, count, description, children }: StatCardProps) {
  return (
    <Card>
      <CardContent className="space-y-1 pt-4">
        <p className="text-sm text-muted">{title}</p>
        <p className="text-3xl font-semibold text-ink">{count ?? '—'}</p>
        <p className="text-xs text-muted">{description}</p>
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * Widget tổng quan theo vai trò (B3 lite của P6-01): số liệu thật từ facet của
 * danh sách yêu cầu và lịch hôm nay; widget lỗi tải thì ẩn thay vì hiện số bịa.
 */
function HomeWidgets({ me }: { me: MeResponse }) {
  const globalRole = hasGlobalRole(me);
  const globalFacetsQuery = useQuery({
    ...requestsQueryOptions({ type: 'global' }, DEFAULT_REQUEST_LIST_PARAMS),
    enabled: globalRole,
  });
  const mineFacetsQuery = useQuery({
    ...requestsQueryOptions({ type: 'global' }, { ...DEFAULT_REQUEST_LIST_PARAMS, mine: true }),
    enabled: globalRole,
  });

  const managedProjects = me.projects.filter((project) => project.role === 'manager');
  const memberProjects = me.projects.filter((project) => project.role === 'member');
  const perProjectTargets = globalRole
    ? []
    : managedProjects.length > 0
      ? managedProjects
      : memberProjects;
  const perProjectQueries = useQueries({
    queries: perProjectTargets.map((project) =>
      requestsQueryOptions(
        { type: 'project', projectId: project.id },
        { ...DEFAULT_REQUEST_LIST_PARAMS, mine: managedProjects.length === 0 },
      ),
    ),
  });
  const perProjectLoading = perProjectQueries.some((query) => query.isPending);
  const perProjectFailed =
    perProjectQueries.length > 0 && perProjectQueries.some((query) => query.isError);
  const perProjectSubmitted = perProjectQueries.reduce(
    (sum, query) => sum + (query.data?.facets.byStatus.submitted ?? 0),
    0,
  );
  const perProjectOpenMine = perProjectQueries.reduce(
    (sum, query) =>
      sum +
      (query.data?.facets.byStatus.submitted ?? 0) +
      (query.data?.facets.byStatus.accepted ?? 0),
    0,
  );

  const today = todayKey();
  const scheduleTodayQuery = useQuery(
    scheduleQueryOptions({
      from: vnDayStartISO(today),
      to: vnDayStartISO(addDaysKey(today, 1)),
    }),
  );
  const canReadQueue = hasPermission(me, 'server_queue:read');
  const serverTodayQuery = useQuery({
    ...serverQueueQueryOptions({
      from: vnDayStartISO(today),
      to: vnDayStartISO(addDaysKey(today, 1)),
    }),
    enabled: canReadQueue,
  });
  const serverTodayCount = serverTodayQuery.data?.runs.filter(
    (run) => run.status === 'scheduled' || run.status === 'in_progress',
  ).length;

  const listSearch = (
    partial: Partial<typeof DEFAULT_REQUEST_LIST_PARAMS> & { status?: 'submitted' | 'accepted' },
    includeProjectSearch: boolean,
  ) =>
    requestListSearchFromParams(
      { ...DEFAULT_REQUEST_LIST_PARAMS, ...partial },
      {
        includeProjectSearch,
      },
    );

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {globalRole && !globalFacetsQuery.isError ? (
        <StatCard
          title="Yêu cầu chờ tiếp nhận"
          count={
            globalFacetsQuery.isPending
              ? undefined
              : globalFacetsQuery.data?.facets.byStatus.submitted
          }
          description="Toàn workspace, cần QA tiếp nhận."
        >
          <Link
            to="/requests"
            search={listSearch({ status: 'submitted', openOnly: false }, true)}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
          >
            Mở danh sách chờ tiếp nhận <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </StatCard>
      ) : null}

      {globalRole && !globalFacetsQuery.isError ? (
        <StatCard
          title="Yêu cầu đang xử lý"
          count={
            globalFacetsQuery.isPending
              ? undefined
              : globalFacetsQuery.data?.facets.byStatus.accepted
          }
          description="Toàn workspace, đã tiếp nhận."
        >
          <Link
            to="/requests"
            search={listSearch({ status: 'accepted', openOnly: false }, true)}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
          >
            Xem yêu cầu đang xử lý <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </StatCard>
      ) : null}

      {globalRole && !mineFacetsQuery.isError ? (
        <StatCard
          title="Yêu cầu của tôi đang mở"
          count={
            mineFacetsQuery.isPending
              ? undefined
              : (mineFacetsQuery.data?.facets.byStatus.submitted ?? 0) +
                (mineFacetsQuery.data?.facets.byStatus.accepted ?? 0)
          }
          description="Do chính bạn tạo, còn đang xử lý."
        >
          <Link
            to="/requests"
            search={listSearch({ mine: true }, true)}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
          >
            Xem yêu cầu của tôi <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </StatCard>
      ) : null}

      {!globalRole && perProjectTargets.length > 0 && !perProjectFailed ? (
        managedProjects.length > 0 ? (
          <StatCard
            title="Chờ tiếp nhận ở dự án phụ trách"
            count={perProjectLoading ? undefined : perProjectSubmitted}
            description="Cộng dồn các dự án bạn làm quản lý."
          >
            {perProjectTargets[0] ? (
              <Link
                to="/projects/$projectId/requests"
                params={{ projectId: perProjectTargets[0].id }}
                search={listSearch({ status: 'submitted', openOnly: false }, false)}
                className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
              >
                Mở {perProjectTargets[0].code}{' '}
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            ) : null}
          </StatCard>
        ) : (
          <StatCard
            title="Yêu cầu của tôi đang mở"
            count={perProjectLoading ? undefined : perProjectOpenMine}
            description="Cộng dồn các dự án bạn tham gia."
          />
        )
      ) : null}

      {canReadQueue && !serverTodayQuery.isError ? (
        <StatCard
          title="Lượt Server hôm nay"
          count={serverTodayQuery.isPending ? undefined : serverTodayCount}
          description="Đã xếp lịch hoặc đang chạy hôm nay, theo giờ Việt Nam."
        >
          <Link
            to="/server-queue"
            search={{ date: today }}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
          >
            Mở bảng Hàng đợi <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </StatCard>
      ) : null}

      {!scheduleTodayQuery.isError ? (
        <StatCard
          title="Phiên QA hôm nay"
          count={
            scheduleTodayQuery.isPending
              ? undefined
              : scheduleTodayQuery.data?.items.filter((item) => item.kind === 'qa').length
          }
          description="Theo lịch giờ Việt Nam, trong phạm vi bạn được xem."
        >
          <Link
            to="/calendar"
            search={{ view: 'day', date: today }}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
          >
            Mở lịch hôm nay <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </StatCard>
      ) : null}
    </div>
  );
}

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

      <HomeWidgets me={me} />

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
