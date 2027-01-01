import { ClipboardList } from 'lucide-react';
import { EmptyState } from '@/components/patterns/empty-state';

export function ProjectRequestsTab() {
  return (
    <EmptyState
      icon={ClipboardList}
      title="Yêu cầu QA sẽ mở ở giai đoạn tiếp theo"
      description="Danh sách và luồng tạo yêu cầu của dự án này đang được xây dựng trong giai đoạn Yêu cầu QA."
    />
  );
}
