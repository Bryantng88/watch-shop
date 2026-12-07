// One bounded probe, suitable for an existing operator scheduler. Does not
// log response bodies, cookies, queries or credentials; never generates load.
import { pathToFileURL } from "node:url";
import { probeStorefront } from '../ops/notifications/storefront-monitor.mjs';
export { probeStorefront };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await probeStorefront(process.env.STOREFRONT_BASE_URL || 'https://vinticwatches.vn');
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
