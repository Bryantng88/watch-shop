type Person = { id: string; name: string | null };
const key = (name: string) => name.normalize("NFC").toLocaleLowerCase("vi");
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Resolve only current participants. Duplicate display names require an explicit choice. */
export function chatMentionIds(body: string, people: Person[], selected: string[] = []): string[] {
  const text = body.normalize("NFC"), chosen = new Set(selected), counts = new Map<string, number>();
  for (const person of people) counts.set(key(person.name||""), (counts.get(key(person.name||"")) || 0) + 1);
  const hits: {start:number;end:number;person:Person}[] = [];
  for (const person of people) {
    if (!person.name?.trim()) continue;
    const pattern = new RegExp("(^|\\s)@" + escape(person.name!.normalize("NFC")) + "(?=$|[\\s,.:;!?()])", "giu");
    for (const match of text.matchAll(pattern)) hits.push({start:match.index!+match[1].length,end:match.index!+match[0].length,person});
  }
  return [...new Set(hits.sort((a,b)=>a.start-b.start).filter(hit => !hits.some(other => other.start === hit.start && other.end > hit.end))
    .filter(hit => counts.get(key(hit.person.name||"")) === 1 || chosen.has(hit.person.id)).map(hit => hit.person.id))].slice(0,30);
}
/** Replace the query at the caret, retaining the text after it. */
export function insertChatMention(body:string, name:string, token:{start:number;end:number;value:string}|null) {
  if(token && body.slice(token.start,token.end) === token.value) {
    const inserted="@"+name+" ";
    return {body:body.slice(0,token.start)+inserted+body.slice(token.end).replace(/^ /,""),caret:token.start+inserted.length};
  }
  const next=body+(body&&!/\s$/.test(body)?" ":"")+"@"+name+" ";
  return {body:next,caret:next.length};
}
