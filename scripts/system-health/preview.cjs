/* eslint-disable @typescript-eslint/no-require-imports -- Personal UI preview with isolated data; no production writes. */
const{createFixture}=require('./fixture.cjs');
createFixture().then(({server})=>server.listen(4076,'0.0.0.0',()=>console.log('System health real-component preview on4076; synthetic data only'))).catch(error=>{console.error(error);process.exitCode=1});
