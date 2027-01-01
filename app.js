"use strict";
const $=id=>document.getElementById(id);
const db=studyBank(JSON.parse($("data").textContent));
$("data").remove();
const prefix="math-workbook-v1:", aux="math-study-v2:", active="math-selected";
const paths={
 home:"M3 10 12 3 21 10V21H15V14H9V21H3Z",
 bank:"M4 4H20L22 14V20H2V14ZM2 14H8L10 17H14L16 14H22M7 8H17",
 book:"M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21",
 review:"M3 12A9 9 0 1 0 6 5L3 8M3 3V8H8M8 12L11 15 16 9",
 star:"M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z",
 note:"M4 3H20V17L16 21H4ZM8 8H16M8 12H14M8 16H11",
 search:"M17 17 22 22M19 11A8 8 0 1 1 3 11 8 8 0 0 1 19 11",
 fold:"M2 4H22V20H2ZM9 4V20", play:"M6 3 20 12 6 21Z",
 next:"M9 5 16 12 9 19",back:"M15 5 8 12 15 19",
 moon:"M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z",
 date:"M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21",
 progress:"M4 18V13M10 18V9M16 18V4M2 21H22",
 shuffle:"M3 6H6C10 6 14 18 18 18H21M18 15 21 18 18 21M3 18H6L10 14M14 10 18 6H21M18 3 21 6 18 9",
 close:"M5 5 19 19M5 19 19 5"
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const pages={home:"学习首页",bank:"题库中心",book:"知识体系",review:"智能复习",star:"我的收藏",note:"我的笔记"};
const btn=(action,title,cls="",value="")=>`<button class="${cls}" data-action="${action}" data-value="${esc(value)}">${title}</button>`;
const field=(id,label,options,value)=>`<select id="${id}" aria-label="${label}">`+
  options.map(([key,title])=>`<option value="${esc(key)}" ${key===value?"selected":""}>${esc(title)}</option>`).join("")+"</select>";
const options=values=>[...new Set(values)].map(v=>[v,v]);
const count=n=>n.toLocaleString("en-US");
const message=msg=>$("alert").textContent=msg;
let user="",log=[],extra,stats,page="home",filters={},offset=0,displayed=[],session=null,busy=false;
const accessError="无法读写本地记录，请检查浏览器存储权限和剩余空间。";
function read(label){
  const raw=localStorage.getItem(prefix+label);
  if(raw===null)throw Error("本地档案不存在，请重新选择。");
  const history=db.validateLog(JSON.parse(raw));
  const other=localStorage.getItem(aux+label);
  return {log:history,extra:other===null?db.unpack([]).extra:db.validateExtra(JSON.parse(other))};
}
function sync(){
  ({log,extra}=read(user));
  stats=db.summarize(log);
}
function profiles(){
  return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
}
function selectUser(label){
  read(label);
  try{localStorage.setItem(active,label)}catch{ /* Backups must work even when storage is full. */ }
  user=label;
  sync();
  go("home");
}
function add(label,data){
  if(!label||label.length>32||localStorage.getItem(prefix+label)!==null||localStorage.getItem(aux+label)!==null)
    throw Error("请输入 1 至 32 个字符且未使用的档案名。");
  localStorage.setItem(prefix+label,JSON.stringify(data.log));
  try{localStorage.setItem(aux+label,JSON.stringify(data.extra))}
  catch(e){localStorage.removeItem(prefix+label);throw e}
  selectUser(label);
}
function locked(label,task){
  return navigator.locks?navigator.locks.request(prefix+label,task):Promise.resolve().then(task);
}
function storeExtra(update){
  const label=user;
  return locked(label,()=>{
    const data=read(label).extra;
    update(data);
    localStorage.setItem(aux+label,JSON.stringify(db.validateExtra(data)));
    if(label===user)extra=data;
  });
}
function go(next,params={}){
  page=next;filters=params;offset=0;session=null;
  message("");render();
}
function render(){
  const now=new Date(),hour=now.getHours();
  const greeting=hour<6?"夜深了":hour<12?"上午好":hour<14?"中午好":hour<18?"下午好":"晚上好";
  const date=now.toLocaleDateString("zh-CN",{month:"long",day:"numeric",weekday:"short"});
  $("menu").innerHTML=Object.entries(pages).map(([k,title],i)=>{
    const total={review:stats.pending.length,star:extra.stars.length,note:Object.keys(extra.notes).length}[k];
    return (i===4?'<div class="sep"></div>':"")+
      `<button data-action="go" data-value="${k}" aria-label="${title}" title="${title}" ${k===page?'class="active" aria-current="page"':""}>${icon(k)}<span class="text">${title}</span>${total?'<small>'+total+'</small>':""}</button>`;
  }).join("");
  $("profile").innerHTML=`<span class="tile">${esc(Array.from(user)[0])}</span><span class="grow clip text">${esc(user)}<small>本地档案 · 管理</small></span>${icon("next")}`;
  $("heading").innerHTML=session?btn("back",icon("back")+" 返回","ghost")+"<h2>"+esc(session.title)+"</h2>":
    page==="home"?`<h1>${greeting}</h1><span class="muted">${date}</span>`:`<h1>${pages[page]}</h1>`;
  $("tools").innerHTML=(page==="home"?btn("go",icon("search")+" 搜题","ghost","bank"):"")+
    '<button aria-label="切换明暗主题" title="切换明暗主题" class="ghost" data-action="theme">'+icon("moon")+'</button>';
  if(session)question();
  else if(page==="home")home();
  else if(page==="book")knowledge();
  else library();
}
function progress(pool){
  let good=0,bad=0;
  for(const q of pool){
    const status=stats.last.get(q.id);
    if(status==="对")good++;
    if(status==="错")bad++;
  }
  const done=good+bad;
  return {good,bad,done,bar:`<div class="bar" aria-hidden="true"><i style="width:${100*good/pool.length}%"></i><i style="width:${100*bad/pool.length}%"></i></div>`};
}
// A projected saddle surface, drawn locally at the display resolution.
function surface(){
  const canvas=$("surface"),ctx=canvas.getContext("2d");
  canvas.width=800;canvas.height=550;
  const gradient=ctx.createLinearGradient(0,0,700,400);
  gradient.addColorStop(0,"#48cfff");gradient.addColorStop(.6,"#2478eb");gradient.addColorStop(1,"#6859dd");
  ctx.strokeStyle=gradient;ctx.lineWidth=1.6;ctx.globalAlpha=.76;
  for(let axis=0;axis<2;axis++)for(let i=-16;i<=16;i++){
    ctx.beginPath();
    for(let j=-48;j<=48;j++){
      const x=axis?j/48:i/16,y=axis?i/16:j/48;
      ctx.lineTo(420+211*x-148*y,255+74*x+85*y-145*(x*x-y*y));
    }
    ctx.stroke();
  }
}
function home(){
  const p=progress(db.items), next=db.ids.get(extra.cursor)||db.recommend(stats);
  const target=localStorage.getItem("math-exam:"+user)||"";
  const days=target?Math.round((Date.parse(target)-Date.parse(dateKey()))/86400000):NaN;
  const weak=stats.weak.slice(0,3);
  $("view").innerHTML=`<div class="grid">
  <section class="card hero"><canvas id="surface" aria-hidden="true"></canvas>
    <div class="label" style="color:var(--accent)">${icon("play")} 快速开始</div>
    <div class="copy"><h2>${esc(next.topic)}</h2><p class="muted">${next.subject} · ${esc(next.code)}</p></div>
    <div class="flex">${btn("continue",icon("play")+(extra.cursor?"继续练习":"开始练习"),"primary",next.index)}${btn("go","选择题目","blue","bank")}</div>
  </section>
  <section class="card review">
    <div class="between wide"><h2 class="label">${icon("review")} 今日复习</h2>${btn("go","全部错题 "+icon("next"),"ghost","review")}</div>
    ${stats.pending.length?`<div class="wide">${stats.pending.slice(0,2).map(q=>btn("redo",`<span class="clip grow">${esc(q.topic)} · ${esc(q.code)}</span><small>错 ${stats.misses.get(q.id)} 次</small>`,"row",q.index)).join("")}</div>`:
    '<div><h2>暂无待复习题目</h2><p class="muted">标记为「做错了」的题会出现在这里。</p></div>'}
    ${stats.pending.length?btn("redo","开始复习 · "+stats.pending.length+" 题","blue"):btn("daily","试试每日一题 "+icon("next"),"blue")}
  </section>
  <div class="stats full">
  <section class="card stat"><div class="between"><h3 class="label">${icon("progress")} 学习进度</h3><small>已练 ${p.done} / ${count(db.items.length)}</small></div>
    <div class="between"><div class="big">${Number((p.done*100/db.items.length).toFixed(2))}%</div>
    <div class="flex"><span class="ok">做对 ${p.good}</span><span class="bad">待复习 ${p.bad}</span></div></div>${p.bar}</section>
  <section class="card stat"><h3 class="label">${icon("date")} 距初试</h3>
    ${days>=0?'<div><span class="big">'+days+'</span> 天</div>':"<strong>设置目标日期</strong>"}${btn("exam",esc(target)||"设置日期 →","blue")}</section>
  <section class="card stat"><h3 class="label">${icon("shuffle")} 随机快练</h3><strong>优先抽取未做题</strong>${btn("quick","开始 10 题 →","blue")}</section></div>
  <section class="card"><div class="between section"><h2>按章节练习</h2>${btn("go","知识体系 "+icon("next"),"ghost","book")}</div>
  ${["高等数学","线性代数"].map((s,i)=>btn("subject",`<span class="tile ${i?"purple":""}">${i?"A":"∫"}</span><strong class="grow">${s}</strong><small>${count(db.items.filter(q=>q.subject===s).length)} 题</small>${icon("next")}`,"row",s)).join("")}</section>
  <section class="card"><div class="between section"><h2>${weak.length?"薄弱知识点":"推荐练习"}</h2><small>${weak.length?"最近 100 次操作":"按知识点选题"}</small></div>
  ${(weak.length?weak:[["求函数表达式",null],["线代·行列式",null]]).map(([tag,s])=>btn("topic",`<span class="grow clip">${esc(tag)}</span><small>${s?s.total+" 次练习 · 错 "+s.errors+" 次":"去练习"}</small>${icon("next")}`,"row",tag)).join("")}</section>
  </div>`;
  surface();
}
function dateKey(){
  const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function knowledge(){
  $("view").innerHTML='<div class="stack">'+["高等数学","线性代数"].map(subject=>{
    const groups=[...db.groups].filter(([,pool])=>pool[0].subject===subject);
    return `<section class="card"><div class="between section"><h2>${subject}</h2><small>${groups.length} 章</small></div>`+
      groups.map(([chapter,pool])=>{
        const p=progress(pool);
        const tags=options(pool.map(q=>q.tag));
        return `<details><summary>${esc(chapter)}　<small>已练 ${p.done} / ${pool.length}</small></summary>
        ${p.bar}<div class="filters">${btn("chapter","练习整章","blue",chapter)}
        ${tags.map(([tag])=>btn("topic",esc(tag.split("·").pop()),"",tag)).join("")}</div></details>`;
      }).join("")+"</section>";
  }).join("")+"</div>";
}
function library(){
  const pool=page==="review"?stats.pending:page==="star"?extra.stars.map(id=>db.ids.get(id)):
    page==="note"?Object.keys(extra.notes).map(id=>db.ids.get(id)):db.items;
  const subjects=options(db.items.map(q=>q.subject));
  const chapters=options(db.filter(db.items,stats,{subject:filters.subject}).map(q=>q.chapter));
  const tags=options(db.filter(db.items,stats,{subject:filters.subject,chapter:filters.chapter}).map(q=>q.tag));
  $("view").innerHTML=`<form id="search" class="search">${icon("search")}<input id="query" type="search" aria-label="搜索题库" placeholder="搜考点、题号、年份、题干或笔记" value="${esc(filters.query||"")}"><button class="primary">搜索</button></form>
  <div class="card">
  <div class="filters">
    ${field("subject","学科",[["","全部学科"],...subjects],filters.subject)}
    ${field("chapter","章节",[["","全部章节"],...chapters],filters.chapter)}
    ${field("tag","知识点",[["","全部考点"],...tags],filters.tag)}
    ${page==="review"?"":field("status","做题状态",[["","全部状态"],["未做","未做"],["错","待复习"],["对","做对"]],filters.status)}
    ${btn("go","重置","ghost",page)}
  </div>
  <div id="results"></div></div>`;
  function show(){
    const term=filters.query?.trim().toLowerCase();
    const eligible=db.filter(pool,stats,{...filters,query:""});
    const hits=new Set(db.filter(eligible,stats,filters));
    displayed=eligible.filter(q=>hits.has(q)||extra.notes[q.id]?.toLowerCase().includes(term));
    const total=displayed.length;
    offset=Math.min(offset,Math.max(0,Math.floor((total-1)/10)*10));
    const empty=pool.length?"未找到匹配题目，请更换关键词或筛选条件。":
      page==="review"?"暂无待复习题目。":page==="star"?"练习时点击收藏，即可组成自己的题单。":"练习时可以为每道题单独写笔记。";
    $("results").innerHTML=!total?`<div class="empty">${empty}</div>`:
      `<div class="between section"><strong>共 ${count(total)} 题</strong><div class="flex">${btn("quick","随机 "+Math.min(10,total)+" 题","blue")}${btn("open","顺序练习","primary",0)}</div></div>`+
      displayed.slice(offset,offset+10).map((q,i)=>{
        const state=stats.last.get(q.id);
        return btn("open",`<div class="grow clip"><strong>#${q.index+1}　${esc(q.code)}</strong>
        <div class="clip muted">${esc(extra.notes[q.id]||q.tag+" · PDF 第 "+q.page+" 页")}</div></div>
        <span class="tag ${state==="对"?"ok":state?"bad":""}">${state==="对"?"做对":state?"待复习":"未做"}</span>${icon("next")}`,"row",offset+i);
      }).join("")+`<div class="between"><button data-action="prev" ${!offset?"disabled":""}>上一页</button>
      <small>${1+offset/10} / ${Math.ceil(total/10)}</small>
      <button data-action="next" ${offset+10>=total?"disabled":""}>下一页</button></div>`;
  }
  $("search").onsubmit=e=>{e.preventDefault();filters.query=$("query").value;offset=0;show()};
  $("query").oninput=()=>{filters.query=$("query").value;offset=0;show()};
  for(const key of ["subject","chapter","tag","status"])if($(key))$(key).onchange=e=>{
    filters[key]=e.target.value;
    if(key==="subject")filters.chapter="";
    if(["subject","chapter"].includes(key))filters.tag="";
    offset=0;library();$(key).focus();
  };
  show();
}
function shuffled(pool){
  const copy=pool.slice();
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy.sort((a,b)=>Number(stats.last.has(a.id))-Number(stats.last.has(b.id))).slice(0,10);
}
function remember(s){
  const next=s.pool[s.index];
  return storeExtra(data=>{
    data.cursor=next?.id||null;
    if(next&&!s.feed){
      data.resume={title:s.title,order:s.pool.map(q=>q.index),index:s.index,done:s.done,correct:s.correct};
    }else delete data.resume;
  });
}
async function start(title,pool,index=0,feed=false,done=0,correct=0){
  if(!pool[index])return;
  const next={title,pool,index,feed,done,correct};
  await remember(next);
  session=next;
  render();window.scrollTo(0,0);
}
function question(){
  const {title,pool,index,feed,done,correct}=session;
  const q=pool[index];
  if(!q){
    $("view").innerHTML=`<section class="card center stack"><h2>本轮练习完成</h2><p>共 ${done} 题 · 做对 ${correct} 题</p>
      ${btn("back","返回"+pages[page],"blue")}${btn("go","查看错题","ghost","review")}</section>`;return;
  }
  const favorite=extra.stars.includes(q.id);
  $("view").innerHTML=`<section class="card stack">
    <div class="between"><span class="tag badge">${feed?"为你推荐":(index+1)+" / "+pool.length}</span>
    <div class="flex">${btn("favorite",icon("star")+(favorite?"已收藏":"收藏"),favorite?"blue":"ghost")}
      ${btn("edit",icon("note")+(extra.notes[q.id]?"编辑笔记":"写笔记"),"ghost")}</div></div>
    <div><h2>${esc(q.tag)}</h2><small>#${q.index+1} · ${esc(q.code)} · ${q.subject} PDF 第 ${q.page} 页</small></div>
    <div class="paper" role="button" aria-label="切换题图大小" data-action="zoom" tabindex="0" id="paper"></div>
    ${extra.notes[q.id]?`<details><summary>我的笔记</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(extra.notes[q.id])}</p></details>`:""}
    <div class="between"><small>点击题图可放大，请自行核对答案后标记。</small>${btn("similar","同类练习 →","ghost",q.tag)}</div>
    <div class="actions">${btn("mark","做错了","bad","错")}${btn("mark","跳过","","跳过")}${btn("mark","做对了","primary","对")}</div>
  </section>`;
  for(const [i,src] of q.images.entries()){
    const img=new Image();
    img.alt=q.tag+" 原题 "+q.code+" 第 "+(i+1)+" 部分";
    img.src="data:image/webp;base64,"+src;
    $("paper").append(img);
  }
  $("paper").onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();$("paper").click()}};
}
async function mark(result){
  const s=session, q=s.pool[s.index],label=user;
  if(!q)return;
  await locked(label,()=>{
    const history=read(label).log;
    history.push([q.id,result]);
    localStorage.setItem(prefix+label,JSON.stringify(history));
    log=history;stats=db.summarize(log);
  });
  s.done++;if(result==="对")s.correct++;
  if(s.feed){s.pool=[db.recommend(stats)];s.index=0}
  else s.index++;
  render();window.scrollTo(0,0);
  try{await remember(s)}
  catch{message("答题记录已保存，续练位置未能更新，请导出备份。")}
}
const modal=$("modal");
function dialog(title,content){
  modal.innerHTML=`<div class="between section"><h2 id="modalTitle">${title}</h2><button class="ghost" aria-label="关闭" data-action="close">${icon("close")}</button></div>
    ${content}<div id="issue" class="bad" role="alert"></div>`;
  if(!modal.open)modal.showModal();
}
function manage(){
  dialog("本地档案",`<div class="stack"><p class="muted">仅保存在当前浏览器。档案没有密码保护，清除网站数据或换设备前请导出备份。</p>
    ${field("who","当前档案",options(profiles()),user)}
    ${btn("new","新建档案","primary")}${btn("backup","导出当前档案")}${btn("restore","导入为新档案")}</div>`);
  $("who").onchange=()=>{
    if(busy)return;
    try{selectUser($("who").value);modal.close()}catch{$("who").value=user;$("issue").textContent=accessError}
  };
}
let incoming;
function newProfile(data){
  incoming=data;
  dialog("新建档案",`<div class="stack"><input maxlength="32" id="name" aria-label="档案名" placeholder="输入档案名称" autofocus>
  ${btn("create","创建档案","primary")}</div>`);
}
$("file").onchange=async e=>{
  const file=e.target.files[0];e.target.value="";
  if(!file)return;
  try{
    if(file.size>25000000)throw Error();
    newProfile(db.unpack(JSON.parse(await file.text())));
  }catch{dialog("无法导入","请使用本练习册导出的有效 JSON 备份，文件大小不得超过 25 MB。")}
};
function backup(){
  const link=document.createElement("a");
  link.download="数学练习记录.json";
  link.href=URL.createObjectURL(new Blob([JSON.stringify({version:2,...read(user)})],{type:"application/json"}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
async function act(action,value){
  const current=session?.pool[session.index];
  switch(action){
    case "go":go(value);break;
    case "subject":go("bank",{subject:value});break;
    case "topic":go("bank",{tag:value});break;
    case "chapter":go("bank",{chapter:value});break;
    case "back":session=null;render();break;
    case "prev":case "next":offset+=action==="next"?10:-10;library();window.scrollTo(0,0);break;
    case "continue":{
      const r=extra.resume;
      if(r)await start(r.title,r.order.map(i=>db.items[i]),r.index,false,r.done,r.correct);
      else await start("智能推荐",[db.items[Number(value)]],0,true);
      break;
    }
    case "open":await start(pages[page],displayed,Number(value));break;
    case "redo":await start("错题重练",stats.pending,Math.max(0,stats.pending.findIndex(q=>String(q.index)===value)));break;
    case "quick":await start("随机快练",shuffled(page==="home"?db.items:displayed));break;
    case "daily":await start("每日一题",[db.items[Math.floor(Date.parse(dateKey())/86400000)%db.items.length]]);break;
    case "similar":{
      const pool=db.items.filter(q=>q.tag===value&&q!==current);
      if(!pool.length){message("该知识点暂无其他题目。");break}
      await start("同类练习",shuffled(pool));break;
    }
    case "mark":await mark(value);break;
    case "zoom":$("paper").classList.toggle("zoom");break;
    case "favorite":
      await storeExtra(data=>{
        data.stars=data.stars.includes(current.id)?data.stars.filter(k=>k!==current.id):[current.id,...data.stars];
      });render();break;
    case "edit":
      dialog("我的笔记",`<textarea id="memo" rows="6" aria-label="笔记内容" placeholder="记录思路、错因或易忘的公式…" maxlength="2000"></textarea>${btn("save","保存笔记","primary")}`);
      $("memo").value=extra.notes[current.id]||"";break;
    case "save":{
      const text=$("memo").value.trim();
      await storeExtra(data=>{if(text)data.notes[current.id]=text;else delete data.notes[current.id]});
      modal.close();render();break;
    }
    case "theme":{
      const dark=document.documentElement.classList.toggle("dark");
      localStorage.setItem("math-theme",dark?"dark":"light");break;
    }
    case "exam":
      dialog("设置初试日期",`<div class="stack"><input id="date" type="date" min="${dateKey()}" aria-label="初试日期">
        ${btn("saveDate","保存日期","primary")}</div>`);
      $("date").value=localStorage.getItem("math-exam:"+user)||"";break;
    case "saveDate":
      if(!$("date").value||!$("date").validity.valid){$("issue").textContent="请选择今天或之后的日期。";break}
      localStorage.setItem("math-exam:"+user,$("date").value);modal.close();render();break;
    case "close":modal.close();break;
    case "new":newProfile(db.unpack([]));break;
    case "create":{
      const label=$("name").value.trim();
      await locked(label,()=>add(label,incoming));
      modal.close();break;
    }
    case "restore":$("file").click();break;
    case "backup":backup();break;
    case "manage":manage();break;
  }
}
document.addEventListener("click",async e=>{
  const button=e.target.closest("[data-action]");
  if(!button||busy)return;
  busy=true;
  message("");
  try{await act(button.dataset.action,button.dataset.value)}
  catch(err){
    const text=err.name==="Error"?err.message:accessError;
    if(modal.open)$("issue").textContent=text;
    else message(text);
  }finally{busy=false}
});
window.addEventListener("storage",e=>{
  if(e.key!==null&&e.key!==prefix+user&&e.key!==aux+user)return;
  try{sync();if(!busy&&!modal.open&&!session&&page==="home")render()}
  catch{message("档案已变动，请重新打开练习册。")}
});
$("fold").innerHTML=icon("fold");
$("fold").onclick=()=>$("shell").classList.toggle("compact");
$("profile").dataset.action="manage";
try{
  const theme=localStorage.getItem("math-theme");
  document.documentElement.classList.toggle("dark",theme?theme==="dark":matchMedia("(prefers-color-scheme: dark)").matches);
  const names=profiles(),latest=localStorage.getItem(active);
  if(names.length)selectUser(names.includes(latest)?latest:names[0]);
  else add("我的练习",db.unpack([]));
}catch{message("无法打开本地档案，请检查浏览器存储权限和记录格式。已有记录不会被覆盖。");$("profile").textContent="管理档案"}
