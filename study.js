"use strict";
// Keep the original question keys and [key, result] history across releases.
function studyBank(rows) {
  const chapters = ["函数、极限与连续","一元函数微分学","一元函数积分学","微分方程","多元函数微分学","二重积分"];
  const items = rows.map(([id,tag,stem,page,images], index) => {
    const linear = tag.startsWith("线代·");
    const subject = linear ? "线性代数" : "高等数学";
    const chapter = linear ? tag.slice(3) : chapters[[124,210,280,335,386].filter(p=>page>=p).length];
    const topic = tag.split("·").pop();
    const code = linear ? "线代 " + page + " 页 · " + (stem.split(" · ")[1]?.match(/^\(?(\d+)/)?.[1] || "#"+(index+1))
      : stem.match(/\d[\d.]*-\d{3}/)?.[0] || "#"+(index+1);
    return {id,tag,stem,page,images,subject,chapter,topic,code,index,
      text:(subject+" "+chapter+" "+stem).toLowerCase().replace(/\s/g,"")};
  });
  const ids = new Map(items.map(q=>[q.id,q]));
  const groups = new Map();
  for (const q of items) {
    if (!groups.has(q.chapter)) groups.set(q.chapter,[]);
    groups.get(q.chapter).push(q);
  }
  function summarize(log) {
    const last = new Map(), seen = new Map(), recent = new Map(), misses = new Map();
    for(let i=log.length-1;i>=0;i--){
      const [id,result]=log[i], age=log.length-i-1;
      if(!seen.has(id)) seen.set(id,age);
      if(result==="跳过") continue;
      if(!last.has(id)) last.set(id,result);
      if(result==="错") misses.set(id,(misses.get(id)||0)+1);
      if(age<100){
        const tag=ids.get(id).tag, stat=recent.get(tag)||{total:0,errors:0};
        stat.total++;
        if(result==="错") stat.errors++;
        recent.set(tag,stat);
      }
    }
    const pending = items.filter(q=>last.get(q.id)==="错")
      .sort((a,b)=>misses.get(b.id)-misses.get(a.id)||seen.get(b.id)-seen.get(a.id));
    const weak = [...recent].filter(([,s])=>s.errors)
      .sort(([,a],[,b])=>(b.errors+1)/(b.total+2)-(a.errors+1)/(a.total+2));
    return {last,seen,recent,misses,pending,weak,length:log.length};
  }
  function recommend(stats,pool=items){
    let best=-Infinity, pick=null;
    for(const q of pool){
      const {total,errors}=stats.recent.get(q.tag)||{total:0,errors:0};
      const age=stats.seen.get(q.id);
      const score=Math.min(age??99,3)*10+3*(errors+1)/(total+2)
        +(stats.last.get(q.id)==="错" ? .35 : 0)-(age!==undefined ? .5 : 0)
        +(stats.length%5===4&&age===undefined ? 50 : 0);
      if(score>best){best=score;pick=q}
    }
    return pick;
  }
  function filter(pool,stats,{subject,chapter,tag,status,query=""}){
    const term=query.toLowerCase().replace(/\s/g,"");
    return pool.filter(q=>(!subject||subject===q.subject)&&(!chapter||chapter===q.chapter)
      &&(!tag||tag===q.tag)&&(!status||(stats.last.get(q.id)||"未做")===status)
      &&(!term||q.text.includes(term)||term===q.code.replace(/\s/g,"")||term==="#"+(q.index+1)));
  }
  function validateLog(log){
    if(!Array.isArray(log)||!log.every(r=>Array.isArray(r)&&r.length===2&&ids.has(r[0])&&["对","错","跳过"].includes(r[1])))
      throw Error("记录格式或题库版本不匹配");
    return log;
  }
  function validateExtra(data){
    if(!data||!Array.isArray(data.stars)||!data.stars.every(k=>ids.has(k))
      ||!data.notes||typeof data.notes!=="object"||Array.isArray(data.notes)
      ||!Object.entries(data.notes).every(([k,n])=>ids.has(k)&&typeof n==="string"&&n.length<=2000)
      ||!(data.cursor===null||ids.has(data.cursor))) throw Error("收藏或笔记格式有误");
    const safe={stars:[...new Set(data.stars)],notes:data.notes,cursor:data.cursor};
    const r=data.resume;
    if(r!==undefined){
      if(!r||typeof r.title!=="string"||r.title.length>32||!Array.isArray(r.order)
        ||r.order.length>items.length||!r.order.every(i=>Number.isInteger(i)&&items[i])
        ||new Set(r.order).size!==r.order.length||!Number.isInteger(r.index)
        ||items[r.order[r.index]]?.id!==data.cursor||!Number.isInteger(r.done)||r.done<0||r.done>r.index
        ||!Number.isInteger(r.correct)||r.correct<0||r.correct>r.done)throw Error("练习顺序有误");
      safe.resume={title:r.title,order:r.order,index:r.index,done:r.done,correct:r.correct};
    }
    return safe;
  }
  function unpack(data){
    if(Array.isArray(data))return {log:validateLog(data),extra:{stars:[],notes:{},cursor:null}};
    if(data?.version!==2)throw Error("无法识别备份版本");
    return {log:validateLog(data.log),extra:validateExtra(data.extra)};
  }
  return {items,ids,groups,summarize,recommend,filter,validateExtra,validateLog,unpack};
}
if(typeof module!=="undefined") module.exports=studyBank;
