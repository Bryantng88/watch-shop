/* eslint-disable @typescript-eslint/no-require-imports -- Synthetic local UI preview. */
const {createFixture}=require('./fixture.cjs');
createFixture().then(({server})=>server.listen(Number(process.env.PORT||4076),'0.0.0.0',()=>console.log('Notification conversation preview on 4076; synthetic data only'))).catch(error=>{console.error(error);process.exitCode=1;});
