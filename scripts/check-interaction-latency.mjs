import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {pathToFileURL} from "node:url";
export function inspectSource(source,file="fixture.ts"){
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith("tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS), errors=[];
 function walk(node){
  if(ts.isPropertyAssignment(node)&&node.name.getText(ast).replaceAll(/["']/g,"")==="consumerMode"&&ts.isStringLiteral(node.initializer)&&node.initializer.text==="inline")errors.push("inline consumers belong in CLI/maintenance, never application requests");
  if(file.endsWith("PersonalWorkActivityCard.tsx")&&ts.isCallExpression(node)&&node.expression.getText(ast)==="personalWorkUpdateReceiptsAction")errors.push("receipt polling must use bounded HTTP batching, not the mutation action queue");
  if(ts.isCallExpression(node)&&node.expression.getText(ast)==="runBusinessEventTransaction"){
   const options=node.arguments[1];
   if(!options)errors.push("declare deferConsumers or explicit worker policy");
   else if(ts.isObjectLiteralExpression(options)&&!options.properties.some(p=>p.name&&["deferConsumers","consumerMode"].includes(p.name.getText(ast).replaceAll(/["']/g,""))))errors.push("command options need a delivery policy");
  }
  ts.forEachChild(node,walk);
 }walk(ast);return errors;
}
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):/\.tsx?$/.test(e.name)?[path.join(dir,e.name)]:[]);}
export function check(){
 const errors=files("src").filter(f=>!f.endsWith(".test.ts")).flatMap(f=>inspectSource(fs.readFileSync(f,"utf8"),f).map(e=>`${f}: ${e}`));
 const source=fs.readFileSync("src/domains/event/server/committed-consumer-policy.ts","utf8");
 if(!/else if\s*\(options.consumerMode\s*===\s*"inline"\)/.test(source))errors.push("business-event runner must not silently await consumers by default");
 if(errors.length)throw new Error(errors.join("\n"));
 console.log("Interaction latency contract passed.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)check();
