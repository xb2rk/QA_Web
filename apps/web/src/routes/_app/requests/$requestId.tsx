import { createFileRoute, Outlet } from '@tanstack/react-router';
import { z } from 'zod';

/** Ngữ cảnh quay lại danh sách: toàn cục hay tab của dự án (đi kèm link từ list). */
export const requestFromSearchSchema = z.object({
  from: z.enum(['project', 'global']).optional().catch(undefined),
});
export type RequestFromSearch = z.infer<typeof requestFromSearchSchema>;

export const Route = createFileRoute('/_app/requests/$requestId')({
  staticData: {
    title: 'Chi tiết yêu cầu',
    showInNav: false,
  },
  component: () => <Outlet />,
});
