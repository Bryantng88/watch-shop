export type DatabaseProvider = 'nas' | 'supabase';
export type DatabaseOperation =
  | 'backup'
  | 'drill'
  | 'preflight'
  | 'switch'
  | 'preflight-recovery'
  | 'recover';
export type RecoveryJob = {
  id: string;
  action: DatabaseOperation;
  provider: DatabaseProvider;
  startedAt: string;
  completedAt?: string;
  status?: string;
  code?: string;
};
export type DatabaseRecoveryStatus = {
  primary: DatabaseProvider;
  epoch: number;
  blocked: boolean;
  pending: RecoveryJob | null;
  backup: {
    id: string;
    provider: DatabaseProvider;
    beganAt: string;
    snapshotCompletedAt: string;
  } | null;
  verifiedBackup?: DatabaseRecoveryStatus['backup'];
  drill: {
    backupId: string;
    verifiedAt: string;
    scope: string;
    migrations: number;
  } | null;
  preflight: {
    mode?: 'recovery';
    backupId?: string;
    provider: DatabaseProvider;
    epoch: number;
    ready: boolean;
    at: string;
    checks: { name: string; ok: boolean; code?: string }[];
  } | null;
  history: RecoveryJob[];
  transfer: {
    phase: string;
    from: DatabaseProvider;
    to: DatabaseProvider;
    openedWrites: boolean;
  } | null;
};
