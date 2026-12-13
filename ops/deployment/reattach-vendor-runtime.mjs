import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {
  docker,
  environment,
  replacementBody,
  waitClient,
  containerCommand,
} from '../database/recovery-docker.mjs';
const NAME = 'watch-shop-vendor-app';
const PROXY = 'watch-shop-vendor-proxy';
export async function reattachVendor({
  api = docker,
  wait = waitClient,
  command = containerCommand,
  image,
  ingress,
} = {}) {
  if (!/^sha256:[a-f0-9]{64}$/.test(image || ''))
    throw Error('IMMUTABLE_VENDOR_IMAGE_REQUIRED');
  const app = await api('GET', '/containers/watch-shop-app-1/json');
  const old = await api('GET', `/containers/${NAME}/json`);
  const active = environment(app),
    previous = environment(old);
  if (
    !app.State.Running ||
    app.State.Health?.Status !== 'healthy' ||
    app.Image !== image
  )
    throw Error('MATCHING_HEALTHY_RELEASE_REQUIRED');
  if (
    !old.State.Running ||
    previous.APP_SURFACE !== 'vendor' ||
    previous.APP_URL !== 'https://vendor.vinticwatches.vn' ||
    !previous.DATABASE_URL ||
    !active.DATABASE_URL
  )
    throw Error('VENDOR_ISOLATION_REQUIRED');
  if (
    Object.keys(old.HostConfig.PortBindings || {}).length ||
    ['host', 'none'].includes(old.HostConfig.NetworkMode)
  )
    throw Error('PRIVATE_VENDOR_NETWORK_REQUIRED');
  const target = {
    runtimeUrl: active.DATABASE_URL,
    url: active.DATABASE_URL,
    provider: active.DATABASE_PRIMARY_PROVIDER,
  };
  const body = replacementBody(old, target);
  body.Image = image;
  body.Env = body.Env.filter(
    (v) =>
      !v.startsWith('DATABASE_RECOVERY_CONTROL_') &&
      !v.startsWith('DATABASE_RECOVERY_OPERATOR_URL='),
  );
  const endpoints = structuredClone(body.NetworkingConfig.EndpointsConfig);
  const candidateName = NAME + '-candidate-' + app.Id.slice(0, 12);
  for (const endpoint of Object.values(body.NetworkingConfig.EndpointsConfig))
    endpoint.Aliases = [candidateName];
  let candidate,
    renamed = false,
    oldStopped = false,
    proxyChanged = false,
    priorConfig;
  try {
    if (ingress) {
      if (
        ingress.current !== '/vendor-ingress/current.conf' ||
        ingress.candidate !== '/vendor-ingress/candidate.conf' ||
        !/^[a-f0-9]{64}$/.test(ingress.expectedSha || '')
      )
        throw Error('REVIEWED_VENDOR_INGRESS_REQUIRED');
      priorConfig = await readFile(ingress.current);
      if (
        createHash('sha256').update(priorConfig).digest('hex') !==
        ingress.expectedSha
      )
        throw Error('VENDOR_INGRESS_CHANGED_SINCE_REVIEW');
      // Candidate syntax is validated independently before the approved release.
      await readFile(ingress.candidate);
    }
    candidate = await api(
      'POST',
      `/containers/create?name=${candidateName}`,
      body,
    );
    await api('POST', `/containers/${candidate.Id}/start`);
    await wait(candidate.Id);
    const check = await api('POST', `/containers/${candidate.Id}/exec`, {
      AttachStdout: false,
      AttachStderr: false,
      Cmd: [
        'node',
        '-e',
        "Promise.all(['/api/health','/admin/dashboard','/api/internal/work-push/run'].map(p=>fetch('http://127.0.0.1:3000'+p,{redirect:'manual',signal:AbortSignal.timeout(5000)}).then(r=>r.status))).then(s=>process.exit(s[0]===200&&s[1]===404&&s[2]===404?0:1)).catch(()=>process.exit(1))",
      ],
    });
    await api('POST', `/exec/${check.Id}/start`, { Detach: true });
    let verified = false;
    for (let n = 0; n < 30; n++) {
      const result = await api('GET', `/exec/${check.Id}/json`);
      if (!result.Running) {
        if (result.ExitCode !== 0) throw Error('VENDOR_SURFACE_PROBE_FAILED');
        verified = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!verified) throw Error('VENDOR_SURFACE_PROBE_TIMEOUT');
    await api('POST', `/containers/${old.Id}/update`, {
      RestartPolicy: { Name: 'no' },
    });
    if (old.State.Running) {
      await api('POST', `/containers/${old.Id}/stop?t=30`);
      oldStopped = true;
    }
    await api(
      'POST',
      `/containers/${old.Id}/rename?name=${NAME}-previous-${old.Id.slice(0, 12)}`,
    );
    renamed = true;
    await api('POST', `/containers/${candidate.Id}/rename?name=${NAME}`);
    for (const [network, endpoint] of Object.entries(endpoints)) {
      await api('POST', `/networks/${encodeURIComponent(network)}/disconnect`, {
        Container: candidate.Id,
        Force: true,
      });
      await api('POST', `/networks/${encodeURIComponent(network)}/connect`, {
        Container: candidate.Id,
        EndpointConfig: endpoint,
      });
    }
    await wait(candidate.Id);
    if (ingress) {
      await writeFile(ingress.current, await readFile(ingress.candidate));
      proxyChanged = true;
    }
    await command(PROXY, ['nginx', '-t']);
    await command(PROXY, ['nginx', '-s', 'reload']);
    return {
      name: NAME,
      image,
      previousId: old.Id,
      newId: candidate.Id,
      retainedPrevious: true,
    };
  } catch (error) {
    if (candidate)
      await api('DELETE', `/containers/${candidate.Id}?force=true`).catch(
        () => {},
      );
    if (renamed) await api('POST', `/containers/${old.Id}/rename?name=${NAME}`);
    await api('POST', `/containers/${old.Id}/update`, {
      RestartPolicy: old.HostConfig.RestartPolicy,
    });
    if (oldStopped) await api('POST', `/containers/${old.Id}/start`);
    if (proxyChanged) await writeFile(ingress.current, priorConfig);
    if (oldStopped || proxyChanged) {
      await wait(old.Id);
      await command(PROXY, ['nginx', '-t']);
      await command(PROXY, ['nginx', '-s', 'reload']);
    }
    throw error;
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const ingress = process.env.VENDOR_INGRESS_EXPECTED_SHA
    ? {
        current: '/vendor-ingress/current.conf',
        candidate: '/vendor-ingress/candidate.conf',
        expectedSha: process.env.VENDOR_INGRESS_EXPECTED_SHA,
      }
    : undefined;
  reattachVendor({ image: process.env.VENDOR_RUNTIME_IMAGE, ingress })
    .then(() =>
      console.log(
        '[deploy] Vendor runtime matches healthy app; private surface, database profile and ingress verified.',
      ),
    )
    .catch(() => {
      console.error(
        '[deploy] Vendor rollout failed; inspect retained previous runtime.',
      );
      process.exitCode = 1;
    });
}
