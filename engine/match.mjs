// Pure comparison for validated year-one inputs. The caller resolves attempts and consent.
function eligible(course){
 const map=new Map()
 for(const t of course.topics){
  if(t.matching_policy!=='candidate_evidence'||!t.evidence?.length) continue
  map.set(t.topic_id,({CORE:3,SUPPORTING:2})[t.importance]??1)
 }
 return map
}
export function compare(u,d){
 const S=eligible(u),D=eligible(d),yes=[],no=[]
 let x=0,y=0,cores=0
 for(const [id,w] of D){
  y+=w
  if(S.has(id)){yes.push(id);x+=w;if(w===3)cores++}
  else no.push(id)
 }
 const scorable=y>0&&S.size>0
 const cap=D.size<3||no.some(k=>D.get(k)===3)||d.materialConflict||
 d.topics.some(t=>t.importance==='CORE'&&!D.has(t.topic_id))
 const status=!scorable?'MISSING_INFO':!x?'NO_MATCH':2*x<y?'WEAK':5*x<4*y||cap?'NEEDS_REVIEW':'CANDIDATE'
 return {sourceCode:u.code,targetId:d.course_id,matchedWeight:x,totalWeight:y,cores,
  raw:scorable?100*x/y:null,coveragePct:scorable?Math.round(1000*x/y)/10:null,
  status,matchedTopicIds:yes.sort(),missingTopicIds:no.sort()}
}
const order=(a,b)=>a<b?-1:a>b?1:0
export function match(sources,targets){
 if(targets.length>12||new Set(sources.map(c=>c.code)).size!==sources.length)throw Error('Resolve duplicate attempts and limit to year one')
 const lists=targets.map(t=>sources.map(s=>compare(s,t)).sort((a,b)=>b.raw-a.raw||order(a.sourceCode,b.sourceCode)))
 let states=new Map([[0,{score:0,cores:0,key:'',pairs:[]}]])
 for(const source of [...sources].sort((a,b)=>order(a.code,b.code))){
  const next=new Map(states)
  lists.forEach((list,i)=>{
   const p=list.find(v=>v.sourceCode===source.code)
   if(p.raw<50)return
   for(const [mask,v] of states){
    if(mask&(1<<i))continue
    const m=mask|(1<<i), item={score:v.score+p.raw,cores:v.cores+p.cores,key:v.key+source.code+'/'+p.targetId+';',pairs:[...v.pairs,p]}
    if(!next.has(m)||rank(item,next.get(m))<0)next.set(m,item)
   }
  })
  states=next
 }
 function rank(a,b){return Math.abs(b.score-a.score)>1e-10?b.score-a.score:b.cores-a.cores||order(a.key,b.key)}
 const best=[...states.values()].sort(rank)[0]
 return lists.map((list,i)=>{
  const targetId=targets[i].course_id,p=best.pairs.find(v=>v.targetId===targetId)
  const viable=list.filter(v=>v.raw>=50),positive=list.filter(v=>v.raw>0)
  const conflict=viable.length>0&&(!p||p!==viable[0]||viable.some((v,j)=>j>0&&viable[j-1].raw-v.raw<=5+1e-9))
  return {targetId,sourceCode:p?.sourceCode??null,coveragePct:p?.coveragePct??null,
   status:conflict?'NEEDS_REVIEW':p?.status??positive[0]?.status??(list.some(v=>v.raw===0)?'NO_MATCH':'MISSING_INFO'),
   conflict,assigned:p??null,bestPositivePair:positive[0]??null,alternatives:positive.filter(v=>v!==p).slice(0,3)}
 })
}
