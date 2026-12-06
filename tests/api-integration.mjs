import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const base = process.env.TEST_URL || 'http://localhost:8788';
const local = ['localhost','127.0.0.1'].includes(new URL(base).hostname);
const secret = () => randomBytes(32).toString('hex');
const owner = secret(), author = secret(), stranger = secret();
const year = Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/New_York'}).format(new Date()));
const ids=[];
async function request(path, method='GET', data, token, writer, status=200) {
 const headers={'content-type':'application/json'};
 if(token) headers.authorization=`Bearer ${token}`;
 if(writer) headers['x-writer-token']=writer;
 const response=await fetch(`${base}/api/${path}`,{method,headers,body:data?JSON.stringify(data):undefined});
 const body=await response.json();assert.equal(response.status,status,`${method} ${path}: ${JSON.stringify(body)}`);return body;
}
try {
 const created=await request('calendars','POST',{ownerName:'Integration <friend>',theme:'gingerbread',year,timezone:'America/New_York',ownerToken:owner,ownerPassword:'integration-password'});ids.push(created.id);const c=`calendars/${created.id}`;
 const playlist='https://open.spotify.com/playlist/37i9dQZF1DX0Yxoavh5qJV';
 const note=(door,writer=author)=>({door,writerToken:writer,sticker:'⭐',body:'A private Christmas memory',promise:'Cocoa together',playlistUrl:`${playlist}?si=share-code`,authorName:'Author <b>safe</b>'});
 await request(`${c}/notes`,'POST',note(10),owner,null,403);
 assert.equal((await request(c)).filledCount,0,'rejected owner submission must not fill a door');
 const n1=await request(`${c}/notes`,'POST',note(1));
 await request(`${c}/notes`,'POST',{...note(24),anonymous:true});
 await request(`${c}/notes`,'POST',note(3));
 await request(`${c}/notes`,'POST',note(4),null,null,409);
 await request(`${c}/notes`,'POST',note(1,stranger),null,null,409);
 await request(`${c}/notes`,'POST',{...note(4,stranger),body:'x'.repeat(201)},null,null,400);
 await request(`${c}/notes`,'POST',{...note(4,stranger),playlistUrl:'https://example.com/playlist/trap'},null,null,400);
 await request(`${c}/notes`,'POST',{...note(4,stranger),playlistUrl:'https://open.spotify.com.evil.example/playlist/123'},null,null,400);
 await request(`${c}/notes`,'POST',{...note(4,stranger),playlistUrl:'javascript:alert(1)'},null,null,400);
 const publicView=await request(c);assert(publicView.doors.every(d=>d.note===null));assert(!JSON.stringify(publicView).includes('Cocoa together'));
 assert(!JSON.stringify(publicView).includes(playlist),'public view leaked a future playlist');
 const ownerView=await request(c,'GET',null,owner);assert(ownerView.owner);assert(ownerView.doors[0].note);assert.equal(ownerView.doors[23].note,null);
 assert.equal(ownerView.doors[0].note.playlistUrl,playlist,'share tracking query should be removed');
 const writerView=await request(c,'GET',null,null,author);assert.equal(writerView.doors[23].note.promise,'Cocoa together');assert.equal(writerView.doors[23].note.author,'A friend');assert.equal(writerView.doors[23].note.playlistUrl,playlist);
 const reread=await request(`notes/${n1.id}`,'GET',null,null,author);assert.equal(reread.author,'Author <b>safe</b>');assert.equal(reread.playlistUrl,playlist);assert(!('writer_token_hash' in reread));assert(!('calendar_id' in reread));
 await request(`notes/${n1.id}`,'GET',null,null,stranger,403);
 await request(`${c}/open`,'POST',{door:1},null,null,403);
 await request(`${c}/open`,'POST',{door:24},owner,null,409);
 await request(`${c}/open`,'POST',{door:1},owner);await request(`${c}/open`,'POST',{door:1},owner);
 assert.equal((await request(c)).opened.filter(n=>n===1).length,1);
 await request(`${c}/reaction`,'POST',{noteId:n1.id,reaction:'❤️'},null,null,403);
 await request(`${c}/reaction`,'POST',{noteId:n1.id,reaction:'❤️'},owner);
 assert.equal((await request(`notes/${n1.id}`,'GET',null,null,author)).reaction,'❤️');
 await request(`${c}/reaction`,'POST',{noteId:n1.id,reaction:'😂'},owner);
 assert.equal((await request(c,'GET',null,null,author)).doors[0].note.reaction,'😂');
 await request(`${c}/owner-session`,'POST',{password:'wrong-password'},null,null,403);
 const session=await request(`${c}/owner-session`,'POST',{password:'integration-password'});assert((await request(c,'GET',null,session.ownerToken)).owner);
 await request(`${c}/recovery-password`,'POST',{password:'new-recovery-code'},null,null,403);
 await request(`${c}/recovery-password`,'POST',{password:'new-recovery-code'},owner);
 await request(`${c}/owner-session`,'POST',{password:'integration-password'},null,null,403);
 assert((await request(`${c}/owner-session`,'POST',{password:'new-recovery-code'})).ownerToken);
 await request(`${c}/notes`,'POST',note(10,stranger),session.ownerToken,null,403);
 assert.equal((await request(c)).filledCount,3,'recovered owners must also be unable to submit');
 await request('notes/report','POST',{noteId:n1.id,reason:'unkind',reporterToken:author});
 await request('notes/report','POST',{noteId:n1.id,reason:'unkind',reporterToken:author},null,null,409);
 await request(`${c}/review`,'GET',null,owner,null,409);
 if(local && process.env.WRANGLER_BIN) {
  execFileSync(process.execPath,[process.env.WRANGLER_BIN,'d1','execute','DB','--local','--command',`UPDATE calendars SET calendar_year=${year-1} WHERE id='${created.id}'`],{stdio:'pipe'});
  const review=(await request(`${c}/review`,'GET',null,owner)).notes;
  assert.equal(review.length,3);assert.equal(review[0].playlistUrl,playlist);
  await request(`${c}/notes`,'POST',note(4,stranger),null,null,409);
  await request(`${c}/review`,'GET',null,null,null,403);
 }
 await request(c,'DELETE',null,null,null,403);await request(c,'DELETE',null,owner);ids.pop();await request(c,'GET',null,null,null,404);await request(`notes/${n1.id}`,'GET',null,null,author,403);
 console.log('PASS: creation, recovery, privacy, anonymous notes, author reread, three-door limit, collision, validation, timed opening, idempotent ornaments, reactions, reporting, review and deletion.');
} finally {for(const id of ids)await request(`calendars/${id}`,'DELETE',null,owner);}
