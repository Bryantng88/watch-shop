import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/auth/getCurrentUser';
import SystemWorkspace from '@/domains/system/client/SystemWorkspace';
import { systemEntries } from '@/domains/shared/ui/navigation/section-navigation';
import DatabaseRecoveryPanel from '@/domains/system/ui/DatabaseRecoveryPanel';
export default async function DatabasePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!user.roles.includes('ADMIN')) redirect('/403');
  let operatorUrl: string | undefined;
  try {
    const u = new URL(process.env.DATABASE_RECOVERY_OPERATOR_URL || '');
    if (
      u.protocol === 'https:' &&
      u.origin === new URL(process.env.APP_URL || '').origin &&
      u.pathname === '/recovery/database/'
    )
      operatorUrl = u.toString();
  } catch {}
  return (
    <SystemWorkspace
      entries={systemEntries(user)}
      selected="/admin/system/database"
    >
      <DatabaseRecoveryPanel operatorUrl={operatorUrl} />
    </SystemWorkspace>
  );
}
