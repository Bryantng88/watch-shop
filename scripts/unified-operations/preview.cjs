/* eslint-disable @typescript-eslint/no-require-imports -- Personal preview, synthetic data only. */
require('./fixture.cjs').createFixture().then(({server})=>server.listen(3000,'0.0.0.0',()=>console.log('Unified operations preview on :3000/admin/coordination/unpaid?area=technical'))).catch(error=>{console.error(error);process.exitCode=1;});
