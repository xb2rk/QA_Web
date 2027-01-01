import type { ProjectStatus, UserStatus } from '@aether/contracts';
import { Badge } from '@/components/ui/badge';
import { PROJECT_STATUS_LABELS, USER_STATUS_LABELS } from '@/lib/auth/labels';

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge variant={status === 'active' ? 'success' : 'secondary'}>
      {PROJECT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  return (
    <Badge variant={status === 'active' ? 'success' : 'danger'}>{USER_STATUS_LABELS[status]}</Badge>
  );
}
