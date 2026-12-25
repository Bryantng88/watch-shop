/* eslint-disable @typescript-eslint/no-require-imports -- Source inventory for reviewing field focus ownership. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function files(directory) {
 return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
  const name=path.join(directory,entry.name);
  return entry.isDirectory()?files(name):name.endsWith('.tsx')?[name]:[];
 });
}
const sources=files('src').sort(),fields=[];
for(const file of sources){
 const text=fs.readFileSync(file,'utf8'),tree=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 function attributes(node){return Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).map(a=>[a.name.getText(tree),a.initializer?.getText(tree)||true]));}
 function visit(node){
  if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
   const tag=node.tagName.getText(tree),a=attributes(node);
   if(['input','textarea','select'].includes(tag)||a.contentEditable){
    const ancestors=[];let parent=node.parent;
    while(parent&&ancestors.length<4){if(ts.isJsxElement(parent)&&parent.openingElement!==node){const p=parent.openingElement;ancestors.push({tag:p.tagName.getText(tree),...attributes(p)});}parent=parent.parent;}
    fields.push({file:file.split(path.sep).join('/'),line:tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1,tag,...a,ancestors});
   }
  }
  ts.forEachChild(node,visit);
 }
 visit(tree);
}
const kinds={};for(const f of fields)kinds[f.tag]=(kinds[f.tag]||0)+1;
const report={sourceFiles:sources.length,fieldDeclarations:fields.length,filesWithFields:new Set(fields.map(x=>x.file)).size,kinds,fields};
fs.mkdirSync('.generated',{recursive:true});fs.writeFileSync('.generated/admin-field-inventory.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,fields:undefined,report:'.generated/admin-field-inventory.json'}));
