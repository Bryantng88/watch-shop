/* eslint-disable @typescript-eslint/no-require-imports -- Private preview of real public components with sample data. */
const {
  createStorefrontEditorialFixture,
} = require('./lib/storefront-editorial-fixture.cjs');
const photosArgument = process.argv.indexOf('--photos-root');
createStorefrontEditorialFixture({
  photosRoot:
    photosArgument >= 0 ? process.argv[photosArgument + 1] : undefined,
})
  .then(({ server }) =>
    server.listen(4076, '0.0.0.0', () =>
      console.log(
        'Vintic integrated storefront preview listening on 0.0.0.0:4076 (sample data only).'
      )
    )
  )
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
