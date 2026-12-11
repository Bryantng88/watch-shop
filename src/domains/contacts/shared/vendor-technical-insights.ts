import {z} from "zod";
export const technicalInsightQuery=z.object({
 period:z.enum(["3","6","12","all"]).default("12"),
 page:z.coerce.number().int().min(1).max(100000).default(1),
 group:z.string().regex(/^(SC|TD):[\w-]+$/).max(150).optional(),
 currency:z.string().regex(/^[A-Z]{3}$/).default("VND"),
}).strict();
export type TechnicalInsightQuery=z.infer<typeof technicalInsightQuery>;
export type TechnicalPriceGroup={key:string;name:string;currency:string;count:number;average:number;minimum:number;maximum:number;latestAmount:number;latestAt:string};
export type TechnicalPriceSample={id:string;source:"TI"|"SERVICE";serviceRequestId:string;reference:string;amount:number;currency:string;completedAt:string};
export type TechnicalInsights={groups:TechnicalPriceGroup[];total:number;page:number;pageSize:number;unclassified:number;unpriced:number;samples:TechnicalPriceSample[]};
