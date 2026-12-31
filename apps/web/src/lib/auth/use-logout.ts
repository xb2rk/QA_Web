import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api/client';
import { sessionQueryKey } from './session';

export function useLogout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const result = await apiClient.POST('/auth/logout');
      if (!result.response.ok) {
        throw new Error('logout failed');
      }
      queryClient.setQueryData(sessionQueryKey, null);
      toast.success('Đã đăng xuất.');
      await navigate({ to: '/login', replace: true });
    } catch {
      toast.error('Không thể đăng xuất. Vui lòng thử lại.');
    } finally {
      setLoggingOut(false);
    }
  }

  return { logout, loggingOut };
}
