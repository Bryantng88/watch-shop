import type {AcquisitionWatchLine} from "./acquisition-form.types";

/** Use the same populated rows for the recap and the eventual draft payload. */
export function acquisitionWatchSummary(watchLines:AcquisitionWatchLine[]){
 const rows=watchLines.map((line,index)=>({line,number:index+1})).filter(({line})=>Boolean(
  line.imageKey||line.imageUrl||line.quickInput.trim()||line.aiHint.trim()||Number(line.cost||0)>0||Number(line.salePrice||0)>0,
 ));
 const positive=(value:number|"")=>Number.isFinite(Number(value))&&Number(value)>0;
 const missing=[
  {key:"cost",label:"giá mua",rows:rows.filter(({line})=>!positive(line.cost)).map(row=>row.number)},
  {key:"salePrice",label:"giá bán",rows:rows.filter(({line})=>!positive(line.salePrice)).map(row=>row.number)},
  {key:"title",label:"tiêu đề",rows:rows.filter(({line})=>!line.quickInput.trim()||/^untitled watch(?:\s+\d+)?$/i.test(line.quickInput.trim())).map(row=>row.number)},
 ];
 return {lines:rows.map(row=>row.line),total:rows.length,fields:missing.map(field=>({...field,count:rows.length-field.rows.length})),complete:rows.length>0&&missing.every(field=>field.rows.length===0)};
}
