import assert from 'node:assert/strict'
import {match} from './match.mjs'
import fs from 'node:fs'
const courses=n=>JSON.parse(fs.readFileSync(new URL('../knowledge-base/'+n+'-year-1.json',import.meta.url))).courses
const s=courses('metu'),d=courses('damascus')
const cards=match(s,d)
assert.equal(cards.length,12)
assert.deepEqual(cards.filter(x=>x.sourceCode).map(x=>[x.targetId,x.sourceCode,x.coveragePct,x.status]),[
 ['DU-Y1-S1-01','MATH119',51.6],['DU-Y1-S1-04','CENG111',64.6],['DU-Y1-S1-06','PHYS105',53.8],['DU-Y1-S2-01','MATH260',84.7],['DU-Y1-S2-06','PHYS106',53.3]
].map(x=>[...x,'NEEDS_REVIEW']))
assert.equal(cards.filter(x=>x.status==='WEAK').length,3)
assert.equal(cards.filter(x=>x.status==='NO_MATCH').length,4)
assert.equal(match(s.filter(x=>x.code!=='CENG111'),d)[3].sourceCode,'CENG140')
console.log('R2 full-catalog demo and CENG111 removal passed')
