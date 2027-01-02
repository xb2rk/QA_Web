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
      }}
      onScheduleChange={(next) =>
        void navigate({
          search: {
            view: next.view,
            date: next.dateKey,
            ...(next.projectId ? { projectId: next.projectId } : {}),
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
    const parsed = parseScheduleSearch(search, todayKey());
    return {
      view: parsed.view,
      date: parsed.dateKey,
      ...(parsed.projectId ? { projectId: parsed.projectId } : {}),
    };
  },
  component: CalendarRoute,
});
