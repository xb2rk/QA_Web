import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { CalendarDays } from 'lucide-react';
import { CalendarPage, parseScheduleSearch, todayKey } from '@/features/sessions';

function CalendarRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <CalendarPage
      schedule={{
        view: search.view,
        dateKey: search.date,
        ...(search.projectId ? { projectId: search.projectId } : {}),
        ...(search.assigneeId ? { assigneeId: search.assigneeId } : {}),
        ...(search.cancelled ? { showCancelled: true } : {}),
      }}
      onScheduleChange={(next) =>
        void navigate({
          search: {
            view: next.view,
            date: next.dateKey,
            ...(next.projectId ? { projectId: next.projectId } : {}),
            ...(next.assigneeId ? { assigneeId: next.assigneeId } : {}),
            ...(next.showCancelled ? { cancelled: '1' as const } : {}),
          },
          replace: true,
        })
      }
    />
  );
}

export const Route = createFileRoute('/_app/calendar')({
  staticData: {
    title: 'Lịch QA',
    icon: CalendarDays,
    navGroup: 'Công việc',
    capability: { anyOf: ['schedule:read'] },
  },
  validateSearch: (search: Record<string, unknown>) => {
    const preferWeekOnSmall = typeof window !== 'undefined' && window.innerWidth < 640;
    const parsed = parseScheduleSearch(search, todayKey(), { preferWeekOnSmall });
    return {
      view: parsed.view,
      date: parsed.dateKey,
      ...(parsed.projectId ? { projectId: parsed.projectId } : {}),
      ...(parsed.assigneeId ? { assigneeId: parsed.assigneeId } : {}),
      ...(parsed.showCancelled ? { cancelled: '1' as const } : {}),
    };
  },
  component: CalendarRoute,
});
