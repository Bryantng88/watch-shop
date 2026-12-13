export function updateProfileEnvironment(entries, target) {
  const values = entries.map((entry) =>
    entry.startsWith('DATABASE_URL=')
      ? 'DATABASE_URL=' + target.runtimeUrl
      : entry.startsWith('DIRECT_URL=')
        ? 'DIRECT_URL=' + target.runtimeUrl
        : entry,
  );
  if (target.provider && values.some((v) => v.startsWith('DATABASE_URL='))) {
    const patch = { DATABASE_PRIMARY_PROVIDER: target.provider };
    if (values.some((v) => v.startsWith('BEN_PRODUCTION_DATABASE_USER=')))
      patch.BEN_PRODUCTION_DATABASE_USER = decodeURIComponent(
        new URL(target.runtimeUrl).username,
      );
    for (const [key, value] of Object.entries(patch)) {
      const index = values.findIndex((v) => v.startsWith(key + '='));
      if (index < 0) values.push(key + '=' + value);
      else values[index] = key + '=' + value;
    }
  }
  return values;
}
export function updateProfileFile(text, target, kind) {
  if (
    !['runtime', 'ops'].includes(kind) ||
    !/^DATABASE_URL=/m.test(text) ||
    !/^DIRECT_URL=/m.test(text)
  )
    throw Error('ENV_MAPPING_MISSING');
  const url = kind === 'ops' ? target.url : target.runtimeUrl,
    patch = {
      DATABASE_URL: url,
      DIRECT_URL: url,
      DATABASE_PRIMARY_PROVIDER: target.provider,
    };
  if (/^BEN_PRODUCTION_DATABASE_USER=/m.test(text))
    patch.BEN_PRODUCTION_DATABASE_USER = decodeURIComponent(
      new URL(target.runtimeUrl).username,
    );
  for (const [key, value] of Object.entries(patch)) {
    if (typeof value !== 'string' || /[\r\n\0]/.test(value))
      throw Error('INVALID_ENV_VALUE');
    const pattern = new RegExp('^' + key + '=.*$', 'm');
    text = pattern.test(text)
      ? text.replace(pattern, () => key + '=' + value)
      : text.trimEnd() + '\n' + key + '=' + value + '\n';
  }
  return text;
}
