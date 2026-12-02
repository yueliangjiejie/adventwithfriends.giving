import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const base=process.env.TEST_URL||'http://localhost:8788';
const key=()=>randomBytes(32).toString('hex');const owner=key(),writer=key(),outsider=key();
const year=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/New_York'}).format(new Date()));
let id;
async function call(suffix,method='GET',data,role='',expected=200){
 const headers={'content-type':'application/json'};
 if(role==='owner')headers.authorization=`Bearer ${owner}`;
 if(role==='writer')headers['x-writer-token']=writer;
 if(role==='outsider')headers['x-writer-token']=outsider;
 const response=await fetch(`${base}/api/${suffix}`,{method,headers,body:data?JSON.stringify(data):undefined});
 const body=await response.json();assert.equal(response.status,expected,JSON.stringify(body));return body;
}
try{
 const c=await call('calendars','POST',{ownerName:'Shared magic check',theme:'gingerbread',year,timezone:'America/New_York',ownerToken:owner});id=c.id;const url=`calendars/${id}`;
 const notes=[];for(const door of [1,2,24])notes.push(await call(`${url}/notes`,'POST',{door,sticker:'⭐',body:'A little note',promise:`Together ${door}`,anonymous:true,writerToken:writer}));
 await call(`${url}/craft-badge`,'POST',{},'writer',409);
 await call(`${url}/promise-confirm`,'POST',{noteId:notes[0].id,role:'writer'},'outsider',403);
 await call(`${url}/promise-confirm`,'POST',{noteId:notes[0].id,role:'owner'},'writer',403);
 await call(`${url}/promise-confirm`,'POST',{noteId:notes[0].id,role:'writer'},'owner',403);
 await call(`${url}/promise-confirm`,'POST',{noteId:notes[2].id,role:'writer'},'writer',409);
 await call(`${url}/fortune`,'POST',{door:1},'writer',403);
 await call(`${url}/fortune`,'POST',{door:1},'owner',409);
 await call(`${url}/open`,'POST',{door:1},'owner');
 const fortune=await call(`${url}/fortune`,'POST',{door:1},'owner');assert(fortune.fortuneIndex>=0&&fortune.fortuneIndex<24);
 assert.deepEqual(await call(`${url}/fortune`,'POST',{door:1},'owner'),fortune);
 assert.equal((await call(url,'GET',null,'writer')).fortunes.length,0);
 let partial=await call(`${url}/promise-confirm`,'POST',{noteId:notes[0].id,role:'owner'},'owner');assert.equal(partial.collection.medals,0);
 await call(`${url}/promise-confirm`,'POST',{noteId:notes[0].id,role:'writer'},'writer');
 assert.equal((await call(`${url}/promise-confirm`,'POST',{noteId:notes[0].id,role:'writer'},'writer')).collection.medals,1);
 const anonymous=(await call(url,'GET',null,'writer')).doors[0].note;assert.equal(anonymous.author,'A friend');assert(anonymous.ownerConfirmed&&anonymous.writerConfirmed);
 if(process.env.WRANGLER_BIN&&new URL(base).hostname==='localhost'){
  execFileSync(process.execPath,[process.env.WRANGLER_BIN,'d1','execute','DB','--local','--command',`UPDATE calendars SET calendar_year=${year-1} WHERE id='${id}'`],{stdio:'pipe'});
  for(const note of notes.slice(1)){await call(`${url}/open`,'POST',{door:note.door},'owner');await call(`${url}/promise-confirm`,'POST',{noteId:note.id,role:'writer'},'writer');await call(`${url}/promise-confirm`,'POST',{noteId:note.id,role:'owner'},'owner');}
  assert.equal((await call(url,'GET',null,'owner')).collection.medals,3);
  assert.equal((await call(url,'GET',null,'outsider')).collection.medals,0);
  for(const role of ['owner','writer']){const crafted=await call(`${url}/craft-badge`,'POST',{},role);assert(crafted.gold);assert.equal(crafted.medals,3);assert.deepEqual(await call(`${url}/craft-badge`,'POST',{},role),crafted);}
 }
 console.log('PASS: distinct confirmation roles, unopened/future guards, outsider denial, private collections, stable Christmas wish, idempotent medals and badge crafting.');
}finally{if(id)await call(`calendars/${id}`,'DELETE',null,'owner');}
