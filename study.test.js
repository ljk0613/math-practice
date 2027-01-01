"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const bank=require("./study")([
  ["a","函数","1.1-001 求函数",15,[]],["b","线代·矩阵","线代·矩阵 · 1. 逆矩阵",23,[]],
  ["c","函数","1.1-002 求函数",15,[]],["d","积分·换元","3-001",211,[]]
]);
test("按章节、题号、知识点及状态组合筛选",()=>{
  const stats=bank.summarize([["b","跳过"]]);
  assert.equal(bank.groups.size,3);
  assert.equal(bank.filter(bank.items,stats,{chapter:"矩阵",query:"逆 矩阵",status:"未做"})[0].id,"b");
  assert.equal(bank.filter(bank.items,stats,{query:"1.1-002"})[0].id,"c");
  assert.equal(bank.filter(bank.items,stats,{subject:"高等数学",query:"矩阵"}).length,0);
});
test("错题去重、跳过保留状态、掌握后移出",()=>{
  const log=[["a","错"],["a","错"],["a","跳过"]];
  assert.equal(bank.summarize(log).pending.length,1);
  assert.equal(bank.summarize([...log,["a","对"]]).pending.length,0);
});
test("薄弱点推荐、最近百次窗口和新题优先",()=>{
  const log=[["a","错"]];
  assert.equal(bank.recommend(bank.summarize(log)).id,"c");
  assert.equal(bank.summarize(log.concat(Array(100).fill(["b","跳过"]))).weak.length,0);
  assert.equal(bank.recommend(bank.summarize([["a","错"],["b","对"],["c","对"],["b","对"]])).id,"d");
  assert.equal(bank.recommend(bank.summarize([]),[]),null);
});
test("兼容旧备份，校验新版收藏笔记及进度",()=>{
  const log=[["a","错"]],extra={stars:["a"],notes:{a:"复习"},cursor:"b"};
  assert.deepEqual(bank.unpack(log).log,log);
  assert.deepEqual(bank.unpack({version:2,log,extra}),{log,extra});
  for(const bad of [null,[["x","错"]],[["b","OK"]],{version:2,log,extra:{...extra,notes:{a:"a".repeat(2001)}}}])
    assert.throws(()=>bank.unpack(bad));
});
test("线代显示题号可检索",()=>assert.equal(bank.filter(bank.items,bank.summarize([]),{query:"线代 23 页 · 1"})[0].id,"b"));

test("续练队列验证定位、边界及重复题",()=>{
  const resume={title:"专题",order:[2,0],index:1,done:1,correct:1};
  const data={stars:[],notes:{},cursor:"a",resume};
  assert.deepEqual(bank.validateExtra(data),data);
  for(const order of [[0,2],[9,0],[0,0],[]])
    assert.throws(()=>bank.validateExtra({...data,resume:{...resume,order}}));
});
