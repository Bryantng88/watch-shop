import { readFile } from 'node:fs/promises';
import { docker } from './recovery-docker.mjs';
export function managedNasIdentityMatches(config, daemon, container) {
  return (
    !!config.nasDockerDaemonId &&
    !!config.nasDatabaseContainerId &&
    daemon.ID === config.nasDockerDaemonId &&
    container.Id === config.nasDatabaseContainerId &&
    container.Config.Labels?.['com.docker.compose.project'] ===
      'watch-shop-database-recovery' &&
    container.Config.Labels?.['com.docker.compose.service'] === 'database' &&
    !Object.keys(container.HostConfig.PortBindings || {}).length
  );
}
export async function resolveNasFence(config, state, api = docker) {
  if (config.nasDatabaseContainer) {
    try {
      const daemon = await api('GET', '/info');
      const container = await api(
        'GET',
        `/containers/${config.nasDatabaseContainer}/json`,
      );
      if (managedNasIdentityMatches(config, daemon, container))
        return container;
    } catch {
      /* Unreachable or replaced host requires independent fencing. */
    }
  }
  let proof;
  try {
    proof = JSON.parse(await readFile(config.externalFenceProofFile, 'utf8'));
  } catch {
    throw Error('INDEPENDENT_NAS_FENCE_PROOF_REQUIRED');
  }
  const age = Date.now() - Date.parse(proof.verifiedAt);
  if (
    proof.epoch !== state.epoch ||
    proof.primary !== 'nas' ||
    !proof.operator ||
    !Number.isFinite(age) ||
    age < 0 ||
    age > 3600000 ||
    !['power-isolated', 'network-isolated'].includes(proof.method)
  )
    throw Error('INDEPENDENT_NAS_FENCE_PROOF_REQUIRED');
  return null;
}
