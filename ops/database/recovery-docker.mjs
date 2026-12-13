import http from 'node:http';
import { updateProfileEnvironment } from './recovery-environment.mjs';
export function docker(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const req = http.request(
      {
        socketPath: '/var/run/docker.sock',
        method,
        path,
        headers: payload
          ? {
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(payload),
            }
          : {},
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (b) => {
          raw += b;
          if (raw.length > 32 * 1024 * 1024) req.destroy();
        });
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300)
            return reject(
              Error(
                'CONTAINER_OPERATION_FAILED ' +
                  method +
                  ' ' +
                  path.split('?')[0] +
                  ' HTTP ' +
                  res.statusCode,
              ),
            );
          try {
            resolve(raw ? JSON.parse(raw) : null);
          } catch {
            reject(Error('CONTAINER_RESPONSE_INVALID'));
          }
        });
      },
    );
    req.setTimeout(120000, () => req.destroy());
    req.on('error', () => reject(Error('CONTAINER_CONNECTION_FAILED')));
    req.end(payload);
  });
}
export function databaseIdentity(raw) {
  const u = new URL(raw);
  return `${u.hostname}:${u.port || '5432'}${u.pathname}`;
}
export function environment(container) {
  return Object.fromEntries(
    (container.Config.Env || []).map((v) => {
      const i = v.indexOf('=');
      return [v.slice(0, i), v.slice(i + 1)];
    }),
  );
}
export async function inventory(config, source, { allowStopped = false } = {}) {
  const listed = await docker('GET', '/containers/json?all=1');
  const inspected = await Promise.all(
    listed.map((c) => docker('GET', `/containers/${c.Id}/json`)),
  );
  const profiles = config.profiles[source],
    identities = new Set(
      [profiles.url, profiles.runtimeUrl].map(databaseIdentity),
    );
  const other = source === 'nas' ? 'supabase' : 'nas',
    targetIdentities = new Set(
      [config.profiles[other].url, config.profiles[other].runtimeUrl].map(
        databaseIdentity,
      ),
    );
  const known = new Set(config.clients);
  if (!known.size) throw Error('EMPTY_WRITER_INVENTORY');
  const clients = [];
  for (const c of inspected) {
    const name = c.Name.slice(1),
      env = environment(c);
    if (
      c.State.Running &&
      env.DATABASE_URL &&
      targetIdentities.has(databaseIdentity(env.DATABASE_URL))
    )
      throw Error('TARGET_HAS_ACTIVE_CLIENTS');
    if (
      env.DATABASE_URL &&
      identities.has(databaseIdentity(env.DATABASE_URL)) &&
      !known.has(name) &&
      (c.State.Running || c.HostConfig.RestartPolicy?.Name === 'always')
    )
      throw Error('UNMANAGED_DATABASE_CLIENT');
    if (known.has(name)) {
      if (
        env.DIRECT_URL &&
        env.DATABASE_URL &&
        new URL(env.DIRECT_URL).username !==
          new URL(profiles.runtimeUrl).username
      )
        throw Error('OWNER_SECRET_IN_RUNTIME_CLIENT');
      if (
        env.DATABASE_URL &&
        new URL(env.DATABASE_URL).username !==
          new URL(profiles.runtimeUrl).username
      )
        throw Error('PRIVILEGED_OR_UNFENCED_RUNTIME_CLIENT');
      if (!allowStopped && !c.State.Running)
        throw Error('EXPECTED_CLIENT_NOT_RUNNING');
      if (
        env.DATABASE_URL &&
        !identities.has(databaseIdentity(env.DATABASE_URL))
      )
        throw Error('MIXED_DATABASE_TOPOLOGY');
      clients.push(c);
    }
  }
  if (clients.length !== known.size) throw Error('MISSING_DATABASE_CLIENT');
  return orderClients(clients);
}
export function replacementBody(c, target, namespaceMap = {}) {
  const config = structuredClone(c.Config);
  if (c.Image) config.Image = c.Image;
  config.Env = updateProfileEnvironment(config.Env, target);
  const host = structuredClone(c.HostConfig);
  if (host.VolumesFrom?.length)
    throw Error('VOLUMES_FROM_REQUIRES_EXPLICIT_ADAPTER');
  if (host.NetworkMode?.startsWith('container:')) {
    const ref = host.NetworkMode.slice(10),
      id = namespaceMap[ref];
    if (!id) throw Error('NETWORK_NAMESPACE_NOT_REMAPPED');
    host.NetworkMode = 'container:' + id;
    delete config.Hostname;
    delete config.Domainname;
    delete config.ExposedPorts;
    delete host.PortBindings;
    delete host.PublishAllPorts;
    return { ...config, HostConfig: host };
  }
  const networks = {};
  for (const [name, n] of Object.entries(c.NetworkSettings.Networks)) {
    if (n.IPAMConfig) throw Error('STATIC_NETWORK_UNSUPPORTED');
    networks[name] = {
      Aliases: (n.Aliases || []).filter(
        (a) => a !== c.Id && a !== c.Id.slice(0, 12),
      ),
    };
  }
  return {
    ...config,
    HostConfig: host,
    NetworkingConfig: { EndpointsConfig: networks },
  };
}
export async function replaceClient(
  c,
  target,
  operationId,
  namespaceMap = {},
  { start = true } = {},
) {
  const name = c.Name.slice(1),
    retired = `${name}-db-${operationId.slice(0, 8)}`;
  await docker('POST', `/containers/${c.Id}/update`, {
    RestartPolicy: { Name: 'no' },
  });
  await docker('POST', `/containers/${c.Id}/rename?name=${retired}`);
  const next = await docker(
    'POST',
    `/containers/create?name=${encodeURIComponent(name)}`,
    replacementBody(c, target, namespaceMap),
  );
  if (start) await docker('POST', `/containers/${next.Id}/start`);
  return { name, oldId: c.Id, newId: next.Id, retired };
}
export async function waitClient(id) {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    const c = await docker('GET', `/containers/${id}/json`);
    if (!c.State.Running) throw Error('CLIENT_NOT_RUNNING');
    if (
      !c.Config.Healthcheck ||
      c.Config.Healthcheck.Test?.[0] === 'NONE' ||
      c.State.Health?.Status === 'healthy'
    )
      return;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw Error('CLIENT_HEALTH_TIMEOUT');
}

export async function containerCommand(name, command) {
  if (!/^[a-zA-Z0-9_-]+$/.test(name) || !['nginx'].includes(command[0]))
    throw Error('INVALID_CONTAINER_COMMAND');
  const exec = await docker('POST', `/containers/${name}/exec`, {
    Cmd: command,
    AttachStdout: false,
    AttachStderr: false,
  });
  await docker('POST', `/exec/${exec.Id}/start`, { Detach: true, Tty: false });
  for (let n = 0; n < 30; n++) {
    const info = await docker('GET', `/exec/${exec.Id}/json`);
    if (!info.Running) {
      if (info.ExitCode !== 0) throw Error('INGRESS_RELOAD_FAILED');
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error('INGRESS_RELOAD_TIMEOUT');
}

export function orderClients(clients) {
  const map = new Map();
  for (const c of clients) {
    map.set(c.Id, c);
    map.set(c.Id.slice(0, 12), c);
    map.set(c.Name.slice(1), c);
  }
  const active = new Set(),
    done = new Set(),
    ordered = [];
  function visit(c) {
    if (done.has(c.Id)) return;
    if (active.has(c.Id)) throw Error('NETWORK_NAMESPACE_CYCLE');
    active.add(c.Id);
    if (c.HostConfig.VolumesFrom?.length)
      throw Error('VOLUMES_FROM_REQUIRES_EXPLICIT_ADAPTER');
    for (const n of Object.values(c.NetworkSettings.Networks))
      if (n.IPAMConfig) throw Error('STATIC_NETWORK_UNSUPPORTED');
    const mode = c.HostConfig.NetworkMode || '';
    if (mode.startsWith('container:')) {
      const peer = map.get(mode.slice(10));
      if (!peer) throw Error('NETWORK_NAMESPACE_NOT_IN_WRITER_INVENTORY');
      visit(peer);
    }
    active.delete(c.Id);
    done.add(c.Id);
    ordered.push(c);
  }
  for (const c of clients) visit(c);
  return ordered;
}
export async function verifyNamespace(id) {
  const exec = await docker('POST', `/containers/${id}/exec`, {
    Cmd: [
      'node',
      '-e',
      "fetch('http://127.0.0.1:3000/api/ready',{signal:AbortSignal.timeout(5000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))",
    ],
    AttachStdout: false,
    AttachStderr: false,
  });
  await docker('POST', `/exec/${exec.Id}/start`, { Detach: true, Tty: false });
  for (let n = 0; n < 30; n++) {
    const result = await docker('GET', `/exec/${exec.Id}/json`);
    if (!result.Running) {
      if (result.ExitCode !== 0) throw Error('WORKER_CANNOT_REACH_NEW_APP');
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error('WORKER_CONNECTIVITY_TIMEOUT');
}
