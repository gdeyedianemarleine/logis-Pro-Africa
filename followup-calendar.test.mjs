import test from 'node:test'
import assert from 'node:assert/strict'
import './public/followup-calendar.js'

const {make}=globalThis.logisFollowupCalendar
const row=(id,due='2028-02-29')=>({id,stage:'approved',originEx:'EX456',revision:3,
  application:{at:'2027-11-15T12:33:00.500Z',result:{due}}})
const lines=ics=>ics.split('\r\n')
const prop=(ics,key)=>lines(ics).filter(l=>l.startsWith(key+':'))

test('Agenda · échéances de suivi en jours entiers, ordonnées, privées et sans décalage',()=>{
  const rows=[row(15,'2029-01-01'),row(3),row(2),row(5,'2020-12-31')]
  const ics=make(rows,1)
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.doesNotMatch(ics.replaceAll('\r\n',''),/[\r\n]/)
  assert.deepEqual(prop(ics,'DTSTART;VALUE=DATE'),['20201231','20280229','20280229','20290101'].map(t=>'DTSTART;VALUE=DATE:'+t))
  assert.deepEqual(prop(ics,'SUMMARY'),[5,2,3,15].map(n=>'SUMMARY:Suivi LOGIS EX456 - dossier '+n))
  assert.equal(lines(ics).filter(v=>v==='BEGIN:VEVENT').length,4)
  assert.equal(lines(ics).filter(v=>v==='END:VEVENT').length,4)
  for(const p of ['CLASS:PRIVATE','TRANSP:TRANSPARENT','DURATION:P1D'])assert.equal(lines(ics).filter(v=>v===p).length,4)
  assert.equal(prop(ics,'DTSTAMP').length,4)
  for(const stamp of prop(ics,'DTSTAMP'))assert.match(stamp,/^DTSTAMP:\d{8}T\d{6}Z$/)
  assert.deepEqual(rows.map(r=>r.id),[15,3,2,5])
})

test('Agenda · seules les applications ouvertes possédant une échéance réelle sont exportées',()=>{
  const closed=row(1)
  closed.application.closed={note:'Classement privé'}
  const none=[null,closed,{...row(2),stage:'archived'},{...row(3),stage:'draft'},
    {...row(4),stage:'review'},{...row(5),application:null,nextDate:'2028-06-07'},
    {...row(6),agencyId:4},row(7,''),row(8,'2027-02-29'),row(9,'2028-13-01'),
    row(10,'2028-04-31'),row(11,'0000-01-01'),row(12,'2028-05-01T00:00:00Z')]
  assert.equal(make(none,1),null)
  assert.equal(make([],1),null)
  assert.equal(make(undefined,1),null)
  const fallback={...row(13,''),nextDate:'2027-07-14'}
  const priority={...row(14),nextDate:'2030-01-01'}
  assert.deepEqual(prop(make([...none,fallback,priority],1),'DTSTART;VALUE=DATE'),
    ['DTSTART;VALUE=DATE:20270714','DTSTART;VALUE=DATE:20280229'])
})

test('Agenda · identifiant stable par agence et dossier, aucune réouverture par une ancienne révision',()=>{
  const old=row(9)
  const newer={...row(9,'2030-02-01'),revision:4}
  const uid=prop(make([old],7),'UID')
  assert.deepEqual(prop(make([newer,old,old],7),'UID'),uid)
  assert.notDeepEqual(prop(make([old],8),'UID'),uid)
  assert.notDeepEqual(prop(make([row(10)],7),'UID'),uid)
  assert.match(make([newer,old],7),/DATE:20300201/)
  newer.application.closed={at:'2030-02-01'}
  assert.equal(make([newer,old],7),null)
})

test('Agenda · aucune identité, note, pièce, valeur libre ou propriété injectée',()=>{
  const poison='Donnée privée 0700001234\r\nATTENDEE:mailto:client@example.invalid\r\nBEGIN:VALARM'
  const sample={...row(Number.MAX_SAFE_INTEGER),originEx:'EX456'+poison,agencyName:poison,assignee:poison,linkedId:777,
    note:poison,evidence:poison,author:poison,details:{locker:poison},application:{actor:poison,
      changes:[{values:{name:poison}}],result:{title:poison,summary:poison,due:'2027-03-06',values:{Adresse:poison}}}}
  assert.equal(make([sample],poison),null)
  const ics=make([sample,row(poison),row(-1),row(3,'2028-02-29'+poison)],Number.MAX_SAFE_INTEGER)
  assert.equal(prop(ics,'UID').length,1)
  assert.doesNotMatch(ics,/EX456|privée|0700001234|ATTENDEE|mailto|VALARM|Adresse|777|example\.invalid/)
  for(const line of lines(ics))assert.ok(Buffer.byteLength(line,'utf8')<=75,line)
})
