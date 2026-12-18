import test from 'node:test'
import assert from 'node:assert/strict'
import { selectParticipantData, readParticipantArchive } from '../server/participant-results.mjs'

const certificateA = { label:'Test A', id:'DOCUMENT_AAAA123456789' }
const certificateB = { label:'Test B', id:'DOCUMENT_BBBB123456789' }
const archive = {
  version:'2026-12-18',
  teams: {
    a: { name:'Team A', umkm:'Business A', campus:'c1', umkmId:'u1', scores:[{category:'digital',total:300,average:75,rank:4,judgeEmail:'private'}], certs:[certificateA] },
    b: { name:'Team B', umkm:'Business B', campus:'c2', umkmId:'u2', scores:[{category:'digital',total:350,average:87.5}], certs:[certificateB] },
  },
  students: { a: { alice:[certificateA] }, b:{ bob:[certificateB] } },
  mentors: { c1:{ name:'dosen1',certs:[certificateA] } },
}
const alice = { name:'Alice', role:'mahasiswa', teamId:'a', campusId:'c1' }
const token='token-test-123456789012345'
const verified = profile => async () => ({ok:true,json:async()=>({ok:true,profile,session:{token,expiresAt:new Date(Date.now()+360000).toISOString()}})})

test('student receives only own team aggregates and own individual certificate; no rank or raw judge details', () => {
  const result=selectParticipantData(alice,archive)
  assert.deepEqual(result.scores,[{category:'digital',total:300,average:75}])
  assert.equal(result.certificates.length,1)
  assert.doesNotMatch(JSON.stringify(result),/Team B|DOCUMENT_BBBB|rank|judgeEmail/)
  assert.equal(selectParticipantData({...alice,teamId:'b'},archive),null)
  assert.equal(selectParticipantData({...alice,name:'Bob'},archive),null)
  assert.equal(selectParticipantData({...alice,campusId:'c2'},archive),null)
})

test('UMKM assignment and lecturer certificate are independently scoped',()=>{
  const business=selectParticipantData({role:'umkm',umkmId:'u2'},archive)
  assert.equal(business.teamName,'Team B')
  assert.doesNotMatch(JSON.stringify(business),/Team A|DOCUMENT_AAAA/)
  const mentor=selectParticipantData({role:'dosen',campusId:'c1',name:'Dosen 1, M.M.'},archive)
  assert.deepEqual(mentor.scores,[])
  assert.equal(mentor.certificates.length,1)
  assert.equal(selectParticipantData({role:'dosen',campusId:'c2',name:'Dosen 1'},archive),null)
  assert.equal(selectParticipantData({role:'admin'},archive),null)
  assert.equal(selectParticipantData({role:'juri'},archive),null)
})

test('API validates live session before reading results and fails closed', async()=>{
  const rawArchive=JSON.stringify(archive)
  const result=await readParticipantArchive(token,{fetcher:verified(alice),rawArchive})
  assert.equal(result.status,200)
  assert.equal(result.body.teamName,'Team A')
  const invalid=await readParticipantArchive(token,{fetcher:async()=>({ok:true,json:async()=>({ok:false})}),rawArchive})
  assert.equal(invalid.status,401)
  assert.equal((await readParticipantArchive('',{fetcher:()=>{throw Error('must not fetch')},rawArchive})).status,401)
  assert.equal((await readParticipantArchive(token,{fetcher:verified({role:'juri'}),rawArchive})).status,403)
  assert.equal((await readParticipantArchive(token,{fetcher:verified({...alice,teamId:'b'}),rawArchive})).status,404)
  assert.equal((await readParticipantArchive(token,{fetcher:verified(alice),rawArchive:''})).status,503)
  assert.equal((await readParticipantArchive(token,{fetcher:async()=>{throw new Error('network')},rawArchive})).status,503)
})
