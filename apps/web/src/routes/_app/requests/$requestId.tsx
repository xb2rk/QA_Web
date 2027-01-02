import { createFileRoute } from '@tanstack/react-router';
import { RequestDetailPage } from '@/features/requests';

function RequestDetailRoute() {
  const { requestId } = Route.useParams();
  return <RequestDetailPage requestId={requestId} />;
}

export const Route = createFileRoute('/_app/requests/$requestId')({
  staticData: {
    title: 'Chi tiết yêu cầu',
    showInNav: false,
  },
  component: RequestDetailRoute,
});
