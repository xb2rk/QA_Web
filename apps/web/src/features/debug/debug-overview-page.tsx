import { useSearch } from '@tanstack/react-router';
import { DebugDevTab } from './debug-dev-tab';
import { DebugOverviewTab } from './debug-overview-tab';
import { DebugSystemTab } from './debug-system-tab';

export function DebugOverviewPage() {
  const search = useSearch({ from: '/_app/debug/' });

  if (search.tab === 'system') return <DebugSystemTab />;
  if (search.tab === 'dev') return <DebugDevTab />;
  return <DebugOverviewTab />;
}
