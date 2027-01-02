import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Server } from 'lucide-react';
import { z } from 'zod';
import { QueueBoard } from '@/features/server-queue';
import { dateKeySchema, todayKey } from '@/features/sessions';

const searchSchema = z.object({
  date: dateKeySchema.optional().catch(undefined),
});

function ServerQueueRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const dateKey = search.date ?? todayKey();
  return (
    <QueueBoard
      dateKey={dateKey}
      onDateChange={(next) => void navigate({ search: { date: next }, replace: true })}
    />
  );
}

export const Route = createFileRoute('/_app/server-queue')({
  staticData: {
    title: 'Hàng đợi Server',
    icon: Server,
    navGroup: 'Công việc',
    capability: { anyOf: ['server_queue:read'] },
  },
  validateSearch: (search: Record<string, unknown>) => {
    const parsed = searchSchema.parse(search);
    return { date: parsed.date ?? todayKey() };
  },
  component: ServerQueueRoute,
});
