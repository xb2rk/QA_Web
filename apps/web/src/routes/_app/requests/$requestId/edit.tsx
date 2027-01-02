import { createFileRoute } from '@tanstack/react-router';
import { RequestFormPage } from '@/features/requests';
import { requestFromSearchSchema } from '../$requestId';

function RequestEditRoute() {
  const { requestId } = Route.useParams();
  const { from } = Route.useSearch();
  return <RequestFormPage requestId={requestId} from={from} />;
}

export const Route = createFileRoute('/_app/requests/$requestId/edit')({
  staticData: {
    title: 'Sửa yêu cầu',
    showInNav: false,
  },
  validateSearch: (search: Record<string, unknown>) => requestFromSearchSchema.parse(search),
  component: RequestEditRoute,
});
