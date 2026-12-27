import {test} from "node:test";
import assert from "node:assert/strict";
import {eventAudienceRecipients,type EventAudienceGroup} from "./event-audience";
test("announcement audiences union current group snapshots, remove duplicates and owner, ignore unselected groups",()=>{
 const groups:EventAudienceGroup[]=[{key:"CHAT:a",kind:"CHAT",label:"Vintic",userIds:["owner","a","b"]},{key:"ROLE:SALE",kind:"ROLE",label:"Bán hàng",userIds:["b","c"]},{key:"CHAT:private",kind:"CHAT",label:"Khác",userIds:["private"]}];
 assert.deepEqual(eventAudienceRecipients(groups,["CHAT:a","ROLE:SALE","CHAT:a"],"owner"),["a","b","c"]);
 assert.deepEqual(eventAudienceRecipients(groups,[],"owner"),[]);
});
