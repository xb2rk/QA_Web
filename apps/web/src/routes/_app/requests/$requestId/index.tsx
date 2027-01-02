import { createFileRoute } from '@tanstack/react-router';
import { RequestDetailPage } from '@/features/requests';
import { requestFromSearchSchema } from '../$requestId';

function RequestDetailIndexRoute() {
  const { requestId } = Route.useParams();
  const { from } = Route.useSearch();
  return <RequestDetailPage requestId={requestId} from={from} />;
}

export const Route = createFileRoute('/_app/requests/$requestId/')({
  staticData: {
    title: 'Chi tiết yêu cầu',
    showInNav: false,
  },
  validateSearch: (search: Record<string, unknown>) => requestFromSearchSchema.parse(search),
  component: RequestDetailIndexRoute,
});
