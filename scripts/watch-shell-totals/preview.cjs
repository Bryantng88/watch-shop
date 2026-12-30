/* eslint-disable @typescript-eslint/no-require-imports -- Personal preview with synthetic data, no live writes. */
require('./fixture.cjs').createFixture().then(({server})=>server.listen(4076,'0.0.0.0',()=>console.log('Watch workspace preview on :4076/admin/watches/watch-fixture'))).catch(error=>{console.error(error);process.exitCode=1;});
