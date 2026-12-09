export type TechnicalCaseStage="INSPECT"|"READY"|"PROCESSING"|"DONE";
export type TechnicalCaseRow={id:string;refNo:string|null;title:string;sku:string|null;imageUrl:string|null;productId:string|null;issueId:string;total:number;done:number;stage:TechnicalCaseStage;owners:string[];dueAt:string|null;updatedAt:string;cost:number|null;unknownCosts:number;urgent:boolean;overdue:boolean};
export type TechnicalCasePage={items:TechnicalCaseRow[];total:number;page:number;pageSize:number;counts:Record<TechnicalCaseStage|"OPEN",number>};
