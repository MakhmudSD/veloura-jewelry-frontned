// Run after compiling the dependency-free policy files to temporary JS.
require('./register-typescript.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const {publicVisitRoute,referralSource,shouldCollect,tabMayCollect,rememberPrivateTab}=require('../libs/visitor/public.ts');
const {maskedNetwork,minimizeVisit,signVisit}=require('../libs/visitor/server.ts');
test('no private or dynamic URL ever captured',()=>{
  assert.equal(publicVisitRoute('/product/detail'),'product');
  for(const route of ['/product/detail?id=12','/checkout','/_admin/visitors','/member','/mypage','/account/join','/constructor','/api/ai/stream']) assert.equal(publicVisitRoute(route),undefined);
});
test('referral categories never store paths, queries or arbitrary subdomains',()=>{
  assert.equal(referralSource('https://github.com/user/secret?token=1','https://site.example'),'github.com');
  assert.equal(referralSource('https://mail.google.com/mail/u/0/#inbox/secret','https://site.example'),'mail.google.com');
  assert.equal(referralSource('https://person.example/id','https://site.example'),'other-external');
  assert.equal(referralSource('https://user:pw@github.com/','https://site.example'),'direct-or-hidden');
  assert.equal(referralSource('https://site.example/private','https://site.example'),'internal');
});
test('auth and user privacy switches opt out',()=>{
  assert.equal(shouldCollect(true,'0',false),false);
  assert.equal(shouldCollect(false,'1',false),false);
  assert.equal(shouldCollect(false,'0',true),false);
  assert.equal(shouldCollect(false,'0',false),true);
});
test('mask public network and discard private or malformed input',()=>{
  assert.equal(maskedNetwork('192.0.2.233'),'192.0.2.0/24');
  assert.equal(maskedNetwork('2001:db8:abcd:beef:face:124:1:2'),'2001:db8:abcd::/48');
  assert.equal(maskedNetwork('2001:db8::ffff'),'2001:db8:0::/48');
  for(const input of ['2002:c000:0201::1','2002:c000:201:1234::4','127.0.0.1','192.168.1.2','192.0.2.1, 10.0.0.1','::1','fe80::1','fd00::1','::ffff:192.0.2.1']) assert.equal(maskedNetwork(input),null);
});
test('never trusts client body or unproven ingress headers',()=>{
  const b={route:'home',referral:'github.com'};
  const h={'x-vercel-ip-country':'US','x-vercel-forwarded-for':'192.0.2.233','x-forwarded-for':'198.51.100.1'};
  assert.deepEqual(minimizeVisit(b,h,false,5),{...b,country:null,network:null,timestamp:5});
  const v=minimizeVisit(b,h,true,5);
  assert.deepEqual(v,{...b,country:'US',network:'192.0.2.0/24',timestamp:5});
  assert.equal(minimizeVisit({...b,country:'RU'},h,true,5),null);
  assert.equal(minimizeVisit({...b,route:'checkout'},h,true,5),null);
  assert.equal(signVisit(v,'synthetic-test').length,64);
  assert.notEqual(signVisit(v,'synthetic-test'),signVisit({...v,country:'KR'},'synthetic-test'));
});

test('signed-in, expired and sign-out reload tab remains excluded',()=>{
 const map=new Map(), storage={setItem(k,v){map.set(k,v);},getItem(k){return map.get(k)??null;}};
 assert.equal(tabMayCollect(false,storage,'0',false),true);
 assert.equal(tabMayCollect(true,storage,'0',false),false);
 assert.equal(tabMayCollect(false,storage,'0',false),false);
 const second=new Map(), fresh={setItem(k,v){second.set(k,v);},getItem(k){return second.get(k)??null;}};
 rememberPrivateTab(fresh);
 assert.equal(tabMayCollect(false,fresh,'0',false),false);
 assert.equal(tabMayCollect(false,{getItem(){throw Error('blocked')}},'0',false),false);
});

const {createVisitObserver}=require('../libs/visitor/public.ts');
function observerHarness(source='github.com') {
 let allowed=true; const calls=[];
 const observer=createVisitObserver({mayCollect:()=>allowed, firstReferral:()=>source,
   send:visit=>new Promise((resolve,reject)=>calls.push({visit,resolve,reject}))});
 return {observer,calls,disallow:()=>{allowed=false;},allow:()=>{allowed=true;}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const observations=h=>h.calls.map(c=>c.visit);
test('definite pre-forward refusal preserves first source on next genuine navigation, not on a retry',async()=>{
 const h=observerHarness();h.observer.observe('/');h.calls[0].resolve('not-forwarded');await tick();
 assert.equal(h.calls.length,1);h.observer.observe('/');assert.equal(h.calls.length,1);
 h.observer.observe('/product');assert.deepEqual(observations(h),[{route:'home',referral:'github.com'},{route:'catalog',referral:'github.com'}]);
 h.calls[1].resolve('consume');await tick();h.observer.observe('/store');assert.deepEqual(h.calls[2].visit,{route:'stores',referral:'internal'});
});
test('rapid navigation sends only latest pending page after acknowledgement, without double referral',async()=>{
 const h=observerHarness();h.observer.observe('/');h.observer.observe('/product');h.observer.observe('/store');
 assert.equal(h.calls.length,1);h.calls[0].resolve('consume');await tick();
 assert.deepEqual(observations(h),[{route:'home',referral:'github.com'},{route:'stores',referral:'internal'}]);
});
test('rapid navigation after ambiguous network timeout consumes source, never replays the failed page',async()=>{
 const h=observerHarness();h.observer.observe('/');h.observer.observe('/product');h.calls[0].reject(Error('network timeout'));await tick();
 assert.deepEqual(observations(h),[{route:'home',referral:'github.com'},{route:'catalog',referral:'internal'}]);
 h.calls[1].resolve('consume');await tick();assert.equal(h.calls.length,2);
});
test('private route drops queued public page and original source; signed-in/opt-out failure is sticky',async()=>{
 const h=observerHarness();h.observer.observe('/');h.observer.observe('/product');h.observer.observe('/checkout');
 h.calls[0].resolve('consume');await tick();assert.equal(h.calls.length,1);h.observer.observe('/store');
 assert.deepEqual(h.calls[1].visit,{route:'stores',referral:'internal'});
 h.observer.observe('/community');h.disallow();h.calls[1].resolve('consume');await tick();h.allow();h.observer.observe('/product');assert.equal(h.calls.length,2);
});
test('opt-out/OFF/blocked storage suppress even first request and cross-tab logout clears pending attribution',async()=>{
 const h=observerHarness();h.disallow();h.observer.observe('/');h.allow();h.observer.observe('/product');assert.equal(h.calls.length,0);
 const x=observerHarness();x.observer.observe('/');x.observer.observe('/product');x.observer.stop();
 x.calls[0].resolve('consume');await tick();x.observer.observe('/store');assert.equal(x.calls.length,1);
 const unsafe=observerHarness('https://person.example/raw?secret=x');unsafe.observer.observe('/');assert.equal(unsafe.calls[0].visit.referral,'direct-or-hidden');
});

test('late committed first event followed by relay failure cannot duplicate original source',async()=>{
 const h=observerHarness();h.observer.observe('/');h.observer.observe('/product');
 const committed=[h.calls[0].visit];h.calls[0].resolve('consume');await tick();
 committed.push(h.calls[1].visit);assert.equal(committed.filter(v=>v.referral==='github.com').length,1);
 assert.equal(committed[1].referral,'internal');h.calls[1].resolve('consume');await tick();
});
