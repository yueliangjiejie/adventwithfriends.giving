import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const base = process.env.TEST_URL || 'http://localhost:8788';
const local = ['localhost','127.0.0.1'].includes(new URL(base).hostname);
const secret = () => randomBytes(32).toString('hex');
const owner12 = secret(), owner24 = secret(), author = secret(), stranger = secret();
const [month,day,thisYear] = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York'}).format(new Date()).split('/').map(Number);
const year = month === 12 && day >= 25 ? thisYear + 1 : thisYear;
const unlocked = month === 12 && day < 25 ? Math.max(0, day - 12) : 0;
const ids12=[], ids24=[];
async function request(path, method='GET', data, token, writer, status=200) {
 const headers={'content-type':'application/json'};
 if(token) headers.authorization=`Bearer ${token}`;
 if(writer) headers['x-writer-token']=writer;
 const response=await fetch(`${base}/api/${path}`,{method,headers,body:data?JSON.stringify(data):undefined});
 const body=await response.json();assert.equal(response.status,status,`${method} ${path}: ${JSON.stringify(body)}`);return body;
}
const note=(door,writer=author)=>({door,writerToken:writer,sticker:'🍪',body:'Twelve days of cocoa',promise:'Share a cookie',authorName:'Friend <b>safe</b>'});
try {
 const twelve=await request('calendars','POST',{ownerName:'Twelve Days',theme:'snowy',length:12,year,timezone:'America/New_York',ownerToken:owner12});
 ids12.push(twelve.id); const c=`calendars/${twelve.id}`;
 const classic=await request('calendars','POST',{ownerName:'Classic Advent',theme:'gingerbread',year,timezone:'America/New_York',ownerToken:owner24});
 ids24.push(classic.id); const c24=`calendars/${classic.id}`;
 const explicit=await request('calendars','POST',{ownerName:'Explicit Two Dozen',theme:'candy',length:24,year,timezone:'America/New_York',ownerToken:owner24});
 ids24.push(explicit.id); const ce=`calendars/${explicit.id}`;

 const view=await request(c);
 assert.equal(view.doors.length,12,'a length=12 calendar must expose exactly 12 doors');
 assert.equal(view.doors[0].number,1);assert.equal(view.doors[11].number,12);
 assert.equal(view.filledCount,0);assert.equal(view.friendCount,0);
 assert.equal((await request(c24)).doors.length,24,'calendars created without a length stay 24 days');
 assert.equal((await request(ce)).doors.length,24,'explicit length=24 keeps 24 doors');

 await request(`${c}/notes`,'POST',note(10),owner12,null,403);
 await request(`${c}/notes`,'POST',note(2));
 await request(`${c}/notes`,'POST',note(5,stranger));
 await request(`${c}/notes`,'POST',note(12));
 const blocked=await fetch(`${base}/api/${c}/notes`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(note(13,stranger))});
 assert([400,409].includes(blocked.status),`door 13 must stay locked on a 12-day calendar, got ${blocked.status}`);
 await request(`${c}/open`,'POST',{door:13},owner12,null,409);
 await request(`${c}/open`,'POST',{door:24},owner12,null,409);
 const progress=await request(c);
 assert.equal(progress.filledCount,3,'progress counts only doors inside the calendar');
 assert.equal(progress.friendCount,2);
 const ownerView=await request(c,'GET',null,owner12);
 assert(ownerView.owner);
 assert.equal(ownerView.review,false);
 assert.equal(ownerView.doors.filter(d=>d.unlocked).length,unlocked);
 assert.equal(ownerView.doors[1].note?.door, unlocked >= 2 ? 2 : undefined);
 assert.equal(ownerView.doors[11].note?.door, unlocked === 12 ? 12 : undefined);
 if (unlocked < 12) {
  assert.equal(ownerView.doors[11].note,null);
  await request(`${c}/open`,'POST',{door:12},owner12,null,409);
 }
 await request(`${c}/review`,'GET',null,owner12,null,409);
 const gift = await request(`${c24}/notes`,'POST',note(24,stranger));
 const remove = `${c24}/notes/${gift.id}`;
 await request(remove,'DELETE',null,null,author,403);
 await request(remove,'DELETE',null,owner24,null,403);
 await request(`${c}/notes/${gift.id}`,'DELETE',null,owner12,null,404);
 await request(remove,'DELETE',null,null,stranger);
 assert.equal((await request(c24)).filledCount,0);
 await request(`${c24}/notes`,'POST',note(24,stranger));
 assert.equal((await request(c24)).filledCount,1,'24-day filling and progress are unchanged');

 if(local && process.env.WRANGLER_BIN) {
  execFileSync(process.execPath,[process.env.WRANGLER_BIN,'d1','execute','DB','--local','--command',`UPDATE calendars SET calendar_year=${thisYear-1} WHERE id='${twelve.id}'`],{stdio:'pipe'});
  await request(`${c}/open`,'POST',{door:1},owner12);
  await request(`${c}/open`,'POST',{door:12},owner12);
  await request(`${c}/open`,'POST',{door:12},owner12);
  const opened=await request(c);assert.equal(opened.opened.filter(d=>d===12).length,1,'opening stays idempotent');
  assert(opened.doors.every(d=>d.unlocked),'all twelve doors unlock once the season is over');
  await request(`${c}/open`,'POST',{door:13},owner12,null,409);
  await request(`${c}/notes`,'POST',note(4,stranger),null,null,409);
  await request(`${c}/review`,'GET',null,null,null,403);
  const review=(await request(`${c}/review`,'GET',null,owner12)).notes;
  assert.equal(review.length,3);assert.equal(review[0].door,2);
  const openedNote = `${c}/notes/${review.find(n=>n.door===12).id}`;
  await request(openedNote,'DELETE',null,null,author,409);
  await request(openedNote,'DELETE',null,owner12);
  assert.equal((await request(c)).filledCount,2);
  const finalView=await request(c);
  assert.equal(finalView.review,true);assert.equal(finalView.doors.length,12);
 }

 await request(c,'DELETE',null,null,null,403);
 await request(c,'DELETE',null,owner12);ids12.pop();
 await request(c,'GET',null,null,null,404);
 await request(c24,'DELETE',null,owner24);ids24.pop();
 await request(ce,'DELETE',null,owner24);ids24.pop();
 console.log('PASS: length=12 creation renders 12 doors, door 13 stays locked before and after the season, progress counts by length, unlock dates follow December 13–24, and 24-day calendars keep their existing behavior.');
} finally {
 for(const id of ids12) await request(`calendars/${id}`,'DELETE',null,owner12);
 for(const id of ids24) await request(`calendars/${id}`,'DELETE',null,owner24);
}
