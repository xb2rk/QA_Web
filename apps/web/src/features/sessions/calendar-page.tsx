import type { ScheduleItem } from '@aether/contracts';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState } from '@/components/patterns/error-state';
import { PageHeader } from '@/components/patterns/page-header';
import { QaSessionStatusBadge } from '@/components/patterns/status-badge';
import { projectsQueryOptions } from '@/features/projects';
import { ApiRequestError } from '@/lib/api/client';
import { hasGlobalRole } from '@/lib/auth/permissions';
import { useSession } from '@/lib/auth/session';
import { scheduleQueryOptions } from './api';
import {
  addDaysKey,
  buildMonthGrid,
  buildRange,
  collectAssignees,
  filterScheduleItems,
  formatDayTitle,
  formatMonthTitle,
  formatVnTime,
  isWeekendKey,
  sessionsByVnDate,
  shiftAnchorKey,
  startOfWeekKey,
  todayKey,
  type ScheduleSearch,
  type ScheduleView,
} from './schedule-model';

export interface CalendarPageProps {
  schedule: ScheduleSearch;
  onScheduleChange: (next: ScheduleSearch) => void;
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function dayShortLabel(key: string): string {
  const [year, month, day] = key.split('-').map(Number);
  return `${day}/${month}/${year}`;
}

function SessionRow({ item }: { item: ScheduleItem }) {
  return (
    <div className="rounded-panel border border-line px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-body">
          {formatVnTime(item.startsAt)}–{formatVnTime(item.endsAt)}
        </span>
        <QaSessionStatusBadge status={item.status} />
      </div>
      <Link
        to="/requests/$requestId"
        search={{ from: 'global' }}
        params={{ requestId: item.requestId }}
        className="mt-1 block truncate text-sm font-medium text-ink hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
        title={item.requestTitle}
      >
        {item.requestTitle}
      </Link>
      <p className="mt-0.5 text-xs text-muted">
        {item.project.code} · {item.assignee.displayName}
        {item.note ? ` · ${item.note}` : ''}
      </p>
    </div>
  );
}

function DayPanelSessions({ sessions }: { sessions: ScheduleItem[] }) {
  if (sessions.length === 0) {
    return <p className="text-sm text-muted">Không có phiên QA nào trong ngày này.</p>;
  }
  return (
    <>
      {sessions.map((session) => (
        <SessionRow key={session.id} item={session} />
      ))}
    </>
  );
}

export function CalendarPage({ schedule, onScheduleChange }: CalendarPageProps) {
  const { me } = useSession();
  const globalRole = hasGlobalRole(me);
  const [mobileDayOpen, setMobileDayOpen] = React.useState(false);
  const projectsQuery = useQuery({
    ...projectsQueryOptions({ page: 1, pageSize: 100, includeArchived: false }),
    enabled: globalRole,
  });

  const range = buildRange(schedule.view, schedule.dateKey);
  const query = useQuery(
    scheduleQueryOptions({
      from: range.fromISO,
      to: range.toISO,
      ...(schedule.projectId ? { projectId: schedule.projectId } : {}),
    }),
  );

  const items = query.data?.items ?? [];
  const visibleItems = filterScheduleItems(items, {
    showCancelled: schedule.showCancelled ?? false,
    assigneeId: schedule.assigneeId,
  });
  const assigneeOptions = collectAssignees(items);
  const byDate = sessionsByVnDate(visibleItems);
  const selectedSessions = byDate.get(schedule.dateKey) ?? [];

  const projectOptions = globalRole ? (projectsQuery.data?.items ?? []) : (me?.projects ?? []);

  const update = (partial: Partial<ScheduleSearch>) =>
    onScheduleChange({ ...schedule, ...partial });

  const shift = (delta: number) =>
    update({ dateKey: shiftAnchorKey(schedule.dateKey, schedule.view, delta) });

  /** Chọn ngày ở lưới tháng: desktop cập nhật panel bên cạnh; dưới lg mở bottom-sheet nội dung ngày đó. */
  const selectDay = (key: string) => {
    update({ dateKey: key });
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setMobileDayOpen(true);
  };

  const title =
    schedule.view === 'month'
      ? formatMonthTitle(schedule.dateKey)
      : schedule.view === 'day'
        ? formatDayTitle(schedule.dateKey)
        : `Tuần ${dayShortLabel(startOfWeekKey(schedule.dateKey))} – ${dayShortLabel(addDaysKey(startOfWeekKey(schedule.dateKey), 6))}`;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lịch QA"
        description="Phiên QA đã xếp lịch của các dự án bạn được phép xem, theo giờ Việt Nam."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          value={schedule.view}
          onValueChange={(value) => update({ view: value as ScheduleView })}
        >
          <TabsList aria-label="Dạng xem lịch">
            <TabsTrigger value="month">Tháng</TabsTrigger>
            <TabsTrigger value="week">Tuần</TabsTrigger>
            <TabsTrigger value="day">Ngày</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Lùi lại"
            onClick={() => shift(-1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => update({ dateKey: todayKey() })}
          >
            Hôm nay
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Tiến lên"
            onClick={() => shift(1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>

        <Select
          value={schedule.projectId ?? 'all'}
          onValueChange={(value) =>
            update(value === 'all' ? { projectId: undefined } : { projectId: value })
          }
        >
          <SelectTrigger className="w-full sm:w-64" aria-label="Dự án">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả dự án được xem</SelectItem>
            {projectOptions.map((project) => (
              <SelectItem key={project.id} value={project.id}>
                {project.code} — {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={schedule.assigneeId ?? 'all'}
          onValueChange={(value) =>
            update(value === 'all' ? { assigneeId: undefined } : { assigneeId: value })
          }
        >
          <SelectTrigger className="w-full sm:w-56" aria-label="Người phụ trách">
            <SelectValue placeholder="Tất cả người phụ trách" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả người phụ trách</SelectItem>
            {assigneeOptions.map((assignee) => (
              <SelectItem key={assignee.id} value={assignee.id}>
                {assignee.displayName} — {assignee.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Switch
            id="calendar-show-cancelled"
            checked={schedule.showCancelled ?? false}
            onCheckedChange={(checked) => update({ showCancelled: checked })}
          />
          <Label htmlFor="calendar-show-cancelled" className="text-sm font-normal text-body">
            Hiện phiên đã hủy
          </Label>
        </div>
      </div>

      <h2 className="text-lg font-semibold text-ink">{title}</h2>

      {query.isPending ? (
        <div className="space-y-3" aria-label="Đang tải lịch">
          <Skeleton className="h-96 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Không tải được lịch QA"
          message={
            query.error instanceof ApiRequestError
              ? query.error.message
              : 'Đã có lỗi khi tải lịch. Vui lòng thử lại.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : schedule.view === 'month' ? (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="overflow-hidden rounded-panel border border-line">
              <div className="grid grid-cols-7 border-b border-line bg-soft">
                {WEEKDAY_LABELS.map((label) => (
                  <div
                    key={label}
                    className="px-2 py-1.5 text-center text-xs font-medium text-muted"
                  >
                    {label}
                  </div>
                ))}
              </div>
              {buildMonthGrid(schedule.dateKey, visibleItems).map((week, weekIndex) => (
                <div key={weekIndex} className="grid grid-cols-7">
                  {week.map((cell) => {
                    const selected = cell.key === schedule.dateKey;
                    const isToday = cell.key === todayKey();
                    return (
                      <div
                        key={cell.key}
                        className={`min-h-16 border-r border-b border-line p-1 sm:min-h-24 sm:p-1.5 ${
                          selected ? 'bg-brand-soft' : cell.isWeekend ? 'bg-soft' : 'bg-surface'
                        } ${cell.inMonth ? '' : 'opacity-50'}`}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-pressed={selected}
                          aria-label={`Chọn ngày ${cell.key}, có ${cell.sessions.length} phiên`}
                          onClick={() => selectDay(cell.key)}
                          className="h-11 w-full justify-start gap-1.5 px-1.5 hover:bg-hover sm:h-8"
                        >
                          <span
                            className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium ${
                              isToday ? 'bg-brand text-white' : 'text-body'
                            }`}
                          >
                            {Number(cell.key.slice(8))}
                          </span>
                          {cell.sessions.length > 0 ? (
                            <span className="flex items-center gap-1 sm:hidden" aria-hidden="true">
                              {cell.sessions.slice(0, 3).map((session) => (
                                <span
                                  key={session.id}
                                  className="size-1.5 rounded-full bg-brand/70"
                                />
                              ))}
                            </span>
                          ) : null}
                        </Button>
                        <div className="mt-1 space-y-1 px-0.5 pb-0.5">
                          {cell.sessions.slice(0, 3).map((session) => (
                            <Link
                              key={session.id}
                              to="/requests/$requestId"
                              params={{ requestId: session.requestId }}
                              search={{ from: 'global' }}
                              title={`${formatVnTime(session.startsAt)} · ${session.requestTitle}`}
                              className="hidden truncate rounded-panel bg-hover px-1.5 py-0.5 text-xs font-medium text-body hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand sm:block"
                            >
                              {formatVnTime(session.startsAt)} {session.project.code}
                            </Link>
                          ))}
                          {cell.sessions.length > 3 ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => selectDay(cell.key)}
                              className="hidden h-7 px-1.5 text-xs text-muted hover:bg-hover hover:text-body sm:inline-flex"
                            >
                              +{cell.sessions.length - 3} phiên nữa
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            <Card className="hidden lg:block">
              <CardHeader>
                <CardTitle className="text-base">{formatDayTitle(schedule.dateKey)}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <DayPanelSessions sessions={selectedSessions} />
              </CardContent>
            </Card>
          </div>

          <Sheet open={mobileDayOpen} onOpenChange={setMobileDayOpen}>
            <SheetContent side="bottom" className="px-4 pt-5 pb-4">
              <SheetTitle className="text-base">{formatDayTitle(schedule.dateKey)}</SheetTitle>
              <SheetDescription className="sr-only">
                Danh sách phiên QA trong ngày đã chọn.
              </SheetDescription>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                <DayPanelSessions sessions={selectedSessions} />
              </div>
            </SheetContent>
          </Sheet>
        </>
      ) : schedule.view === 'week' ? (
        <div className="grid gap-3 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, index) => {
            const key = addDaysKey(startOfWeekKey(schedule.dateKey), index);
            const daySessions = byDate.get(key) ?? [];
            const isToday = key === todayKey();
            return (
              <div
                key={key}
                className={`rounded-panel border border-line p-3 ${
                  isToday ? 'ring-1 ring-brand' : ''
                } ${isWeekendKey(key) ? 'bg-soft' : 'bg-surface'}`}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Xem ngày ${key}`}
                  onClick={() => update({ view: 'day', dateKey: key })}
                  className="-mx-1 mb-2 h-auto w-[calc(100%+8px)] justify-start px-1 py-1 text-sm font-semibold text-body hover:bg-hover"
                >
                  {WEEKDAY_LABELS[index]} {dayShortLabel(key)}
                  {isToday ? ' · Hôm nay' : ''}
                </Button>
                <div className="mt-2 space-y-2">
                  {daySessions.length === 0 ? (
                    <p className="text-xs text-muted">Không có phiên</p>
                  ) : (
                    daySessions.map((session) => <SessionRow key={session.id} item={session} />)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="space-y-2 pt-4">
            <DayPanelSessions sessions={selectedSessions} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
