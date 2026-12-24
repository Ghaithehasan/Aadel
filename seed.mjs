// npm install pg ajv ajv-formats
// DATABASE_URL must come from the server environment. Run node seed.mjs from backend/.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import Ajv from 'ajv/dist/2020.js'
import formats from 'ajv-formats'
import pg from 'pg'
import {pathToFileURL} from 'node:url'
const file=name=>readFile(new URL(name,import.meta.url),'utf8')
const json=async name=>JSON.parse(await file('knowledge-base/'+name+'.json'))
const unique=xs=>{assert.equal(new Set(xs).size,xs.length,'duplicate ID');return new Set(xs)}
export async function setup(db){
 const [schema,s,d,t,a]=await Promise.all(['aadel-course-catalog.schema','metu-year-1','damascus-year-1','academic-topics','topic-aliases'].map(json))
 const ajv=new Ajv({strict:false});formats(ajv)
 const valid=ajv.compile(schema)
 const ids=unique(t.topics.map(x=>x.topic_id))
 assert.equal(ids.size,405)
 assert.deepEqual(unique(a.aliases.map(x=>x.topic_id)),ids)
 assert.equal(a.aliases.reduce((n,x)=>n+x.aliases_en.length+x.aliases_ar.length,0),3767)
 for(const x of a.ambiguous_aliases)assert(x.candidate_topic_ids.every(k=>ids.has(k)))
 assert.equal(a.topic_dictionary_id,t.dataset_id)
 assert.deepEqual(new Set(t.source_dataset_ids),new Set([s.dataset_id,d.dataset_id]))
 assert.equal(s.dataset_id,'METU-571-Y1-20261224-R2')
 assert.equal(d.dataset_id,'DU-IE-Y1-20261224')
 for(const cat of [s,d]){
  assert(valid(cat),ajv.errorsText(valid.errors))
  assert.equal(unique(cat.courses.map(c=>c.course_id)).size,cat===s?14:12)
  for(const c of cat.courses){
   unique(c.topics.map(x=>x.topic_id))
   for(const k of [...c.source_ids,...c.description_source_ids])assert(Object.hasOwn(cat.sources,k),k)
   for(const x of c.topics){
    assert(ids.has(x.topic_id),x.topic_id)
    if(x.matching_policy==='candidate_evidence') assert(x.evidence.length && x.evidence_scope!=='term_specific')
    for(const e of x.evidence)assert(Object.hasOwn(cat.sources,e.source_id),e.source_id)
   }
  }
 }
 await db.query('BEGIN')
 try{
  await db.query('SELECT pg_advisory_xact_lock(5711224)')
  const sql=await file('001-aadel.sql')
  await (db.exec?db.exec(sql):db.query(sql))
  for(const doc of [s,d,t,a]){
   const args=[doc.dataset_id,JSON.stringify(doc)]
   await db.query('INSERT INTO aadel.datasets(id,payload) VALUES ($1,$2::jsonb) ON CONFLICT(id) DO NOTHING',args)
   const check=await db.query('SELECT id FROM aadel.datasets WHERE id=$1 AND payload=$2::jsonb',args)
   assert.equal(check.rows.length,1,'Dataset changed under existing ID. Use a new revision.')
  }
  const summary=await db.query("SELECT dataset_id,count(*)::int AS records,count(*) FILTER(WHERE policy='candidate_evidence')::int AS eligible FROM aadel.course_topics WHERE dataset_id IN ($1,$2) GROUP BY dataset_id",[s.dataset_id,d.dataset_id])
  assert.equal(summary.rows.find(x=>x.dataset_id===s.dataset_id).eligible,309)
  await db.query('COMMIT')
  return summary.rows
 }catch(e){await db.query('ROLLBACK');throw e}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 assert(process.env.DATABASE_URL,'Missing DATABASE_URL')
 const db=new pg.Client({connectionString:process.env.DATABASE_URL})
 await db.connect()
 try{console.table(await setup(db))}finally{await db.end()}
}
