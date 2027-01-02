import type {
  ProjectStatus,
  QaSessionStatus,
  RequestKind,
  RequestPriority,
  RequestStatus,
  ServerRunStatus,
  UserStatus,
} from '@aether/contracts';
import { AlertTriangle, ArrowDown, ArrowUp, FlaskConical, Minus, Server } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  PROJECT_STATUS_LABELS,
  QA_SESSION_STATUS_LABELS,
  REQUEST_KIND_LABELS,
  REQUEST_PRIORITY_LABELS,
  REQUEST_STATUS_LABELS,
  SERVER_RUN_STATUS_LABELS,
  USER_STATUS_LABELS,
} from '@/lib/auth/labels';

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

const REQUEST_STATUS_VARIANTS: Record<RequestStatus, 'warning' | 'info' | 'success' | 'danger'> = {
  submitted: 'warning',
  accepted: 'info',
  completed: 'success',
  cancelled: 'danger',
};

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return <Badge variant={REQUEST_STATUS_VARIANTS[status]}>{REQUEST_STATUS_LABELS[status]}</Badge>;
}

const REQUEST_PRIORITY_VARIANTS: Record<
  RequestPriority,
  'danger' | 'warning' | 'secondary' | 'outline'
> = {
  urgent: 'danger',
  high: 'warning',
  normal: 'secondary',
  low: 'outline',
};

const REQUEST_PRIORITY_ICONS: Record<RequestPriority, typeof AlertTriangle> = {
  urgent: AlertTriangle,
  high: ArrowUp,
  normal: Minus,
  low: ArrowDown,
};

export function RequestPriorityBadge({ priority }: { priority: RequestPriority }) {
  const Icon = REQUEST_PRIORITY_ICONS[priority];
  return (
    <Badge variant={REQUEST_PRIORITY_VARIANTS[priority]}>
      <Icon aria-hidden="true" className="size-3" />
      {REQUEST_PRIORITY_LABELS[priority]}
    </Badge>
  );
}

export function RequestKindBadge({ kind }: { kind: RequestKind }) {
  const Icon = kind === 'qa' ? FlaskConical : Server;
  return (
    <Badge variant="secondary">
      <Icon aria-hidden="true" className="size-3" />
      {REQUEST_KIND_LABELS[kind]}
    </Badge>
  );
}

const QA_SESSION_STATUS_VARIANTS: Record<QaSessionStatus, 'warning' | 'success' | 'danger'> = {
  scheduled: 'warning',
  completed: 'success',
  cancelled: 'danger',
};

export function QaSessionStatusBadge({ status }: { status: QaSessionStatus }) {
  return (
    <Badge variant={QA_SESSION_STATUS_VARIANTS[status]}>{QA_SESSION_STATUS_LABELS[status]}</Badge>
  );
}

const SERVER_RUN_STATUS_VARIANTS: Record<
  ServerRunStatus,
  'secondary' | 'warning' | 'info' | 'danger' | 'success'
> = {
  queued: 'secondary',
  scheduled: 'warning',
  in_progress: 'info',
  blocked: 'danger',
  completed: 'success',
  cancelled: 'danger',
};

export function ServerRunStatusBadge({ status }: { status: ServerRunStatus }) {
  return (
    <Badge variant={SERVER_RUN_STATUS_VARIANTS[status]}>{SERVER_RUN_STATUS_LABELS[status]}</Badge>
  );
}
