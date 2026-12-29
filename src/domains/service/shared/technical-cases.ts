export type TechnicalCaseStage="INSPECT"|"PROCESSING"|"DONE";
export type TechnicalCaseOwner={id?:string|null;label:string;kind:"VENDOR"|"INTERNAL"|"UNASSIGNED";avatarUrl?:string|null};
export type TechnicalCaseRow={id:string;refNo:string|null;title:string;sku:string|null;imageUrl:string|null;productId:string|null;issueId:string;total:number;done:number;stage:TechnicalCaseStage;owners:string[];ownerDetails?:TechnicalCaseOwner[];dueAt:string|null;updatedAt:string;cost:number|null;unknownCosts:number;urgent:boolean;overdue:boolean};
export type TechnicalCasePage={items:TechnicalCaseRow[];total:number;page:number;pageSize:number;counts:Record<TechnicalCaseStage|"ALL",number>};

export const TECHNICAL_CASE_STAGES = [{key:"ALL",label:"Tất cả"},{key:"INSPECT",label:"Kiểm tra phân loại"},{key:"PROCESSING",label:"Đang xử lý"},{key:"DONE",label:"Đã xong"}] as const;
