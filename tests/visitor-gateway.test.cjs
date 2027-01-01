require('./register-typescript.cjs');
const test = require('node:test');
const assert=require('node:assert/strict');
const {default:handler}=require('../pages/api/visitor-activity.ts');
const {signVisit}=require('../libs/visitor/server.ts');
test('gateway production gate, same-origin, privacy signals, signed payload and abuse limits',async()=>{
  const key='synthetic-visitor-secret-00000000000000000';
  const base={method:'POST',headers:{origin:'https://veloura-next-bay.vercel.app','sec-fetch-site':'same-origin','content-type':'application/json'},body:{route:'home',referral:'github.com'}};
  const envs=['VISITOR_ACTIVITY_SECRET','NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED','VERCEL','VERCEL_ENV','VISITOR_ACTIVITY_TRUST_VERCEL_HEADERS','NEXT_PUBLIC_API_URL'];
  const old=Object.fromEntries(envs.map(k=>[k,process.env[k]]));
  const originalFetch=global.fetch;
  const originalNow=Date.now; Date.now=()=>1798526400123;
  const forwarded=[];
  global.fetch=async(url,opts)=>{forwarded.push({url,opts});return {ok:true,status:204};};
  async function handle(req) {
    const res={code:0,headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},end(){return this;}};
    await handler(req,res); assert.equal(res.headers['Cache-Control'],'no-store');return res.code;
  }
  try{
    process.env.NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED='false';
    assert.equal(await handle(base),404);
    Object.assign(process.env,{VISITOR_ACTIVITY_SECRET:key,NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED:'true',VERCEL:'1',VERCEL_ENV:'production',VISITOR_ACTIVITY_TRUST_VERCEL_HEADERS:'false',NEXT_PUBLIC_API_URL:'https://veloura-api-rpx7.onrender.com'});
    assert.equal(await handle({...base,method:'GET'}),405);
    assert.equal(await handle({...base,headers:{...base.headers,origin:'https://evil.invalid'}}),403);
    assert.equal(await handle({...base,headers:{...base.headers,'sec-fetch-site':'cross-site'}}),403);
    for(const h of [{dnt:'1'},{'sec-gpc':'1'},{cookie:'private'},{authorization:'Bearer fake'}])
      assert.equal(await handle({...base,headers:{...base.headers,...h}}),204);
    assert.equal(await handle({...base,body:{...base.body,network:'192.0.2.3'}}),400);
    assert.equal(forwarded.length,0);
    const injected={'x-vercel-ip-country':'US','x-vercel-forwarded-for':'192.0.2.233','x-forwarded-for':'198.51.100.22'};
    assert.equal(await handle({...base,headers:{...base.headers,...injected}}),204);
    const first=forwarded[0];const v=JSON.parse(first.opts.body);
    assert.equal(v.network,null);assert.equal(v.country,null);
    assert.equal(first.opts.headers['x-visitor-signature'],signVisit(v,key));
    process.env.VISITOR_ACTIVITY_TRUST_VERCEL_HEADERS='true';
    assert.equal(await handle({...base,headers:{...base.headers,...injected}}),204);
    const masked=JSON.parse(forwarded[1].opts.body);
    assert.equal(masked.network,'192.0.2.0/24');assert.equal(masked.country,'US');
    assert(!forwarded[1].opts.body.includes('192.0.2.233'));
    for(let i=0;i<18;i++) assert.equal(await handle(base),204);
    assert.equal(await handle(base),429);
  }finally{
    global.fetch=originalFetch; Date.now=originalNow;
    for(const k of envs){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
  }
});

const {default:relayStatus}=require('../pages/api/visitor-relay-status.ts');
const {signRelayProbe}=require('../libs/visitor/server.ts');
test('manual admin relay diagnostic differentiates config, signature mismatch, unavailable and success',async()=>{
  const envs=['VISITOR_ACTIVITY_SECRET','NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED','VERCEL','VERCEL_ENV','NEXT_PUBLIC_API_URL'];
  const old=Object.fromEntries(envs.map(k=>[k,process.env[k]]));const originalFetch=global.fetch;
  const key='synthetic-visitor-secret-00000000000000000';
  const base={method:'POST',headers:{origin:'https://veloura-next-bay.vercel.app','sec-fetch-site':'same-origin',authorization:'Bearer synthetic-admin-token'}};
  const calls=[]; let result=204;
  global.fetch=async(url,opts)=>{calls.push({url,opts});if(result===503)throw Error('cold start');return {status:result};};
  async function handle(req){
    const res={code:0,headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},end(){return this;}};
    await relayStatus(req,res);assert.equal(res.headers['Cache-Control'],'no-store');return res.code;
  }
  try{
    Object.assign(process.env,{VISITOR_ACTIVITY_SECRET:key,NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED:'false',VERCEL:'1',VERCEL_ENV:'production',NEXT_PUBLIC_API_URL:'https://veloura-api-rpx7.onrender.com'});
    assert.equal(await handle({...base,headers:{...base.headers,authorization:undefined}}),401);
    assert.equal(await handle({...base,headers:{...base.headers,origin:'https://evil.invalid'}}),403);
    process.env.NEXT_PUBLIC_API_URL='https://evil.invalid';
    assert.equal(await handle(base),409);assert.equal(calls.length,0);
    process.env.NEXT_PUBLIC_API_URL='https://veloura-api-rpx7.onrender.com';
    assert.equal(await handle(base),204);
    assert.equal(String(calls[0].url),'https://veloura-api-rpx7.onrender.com/visitor-activity/admin/relay');
    assert.equal(calls[0].opts.method,'GET');assert.equal(calls[0].opts.body,undefined);
    assert.equal(calls[0].opts.redirect,'error');
    const h=calls[0].opts.headers;
    assert.equal(h['x-visitor-signature'],signRelayProbe(h['x-visitor-probe-time'],key));
    for(const status of [401,403,409,422,503]){result=status;assert.equal(await handle(base),status);}
  }finally{global.fetch=originalFetch;for(const k of envs){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}
});

test('relay marks only definite pre-forward refusal, never uncertain upstream outcomes',async()=>{
  const {VISITOR_NOT_FORWARDED_HEADER,visitDispatchOutcome}=require('../libs/visitor/public.ts');
  const key='synthetic-visitor-secret-00000000000000000';
  const base={method:'POST',headers:{origin:'https://veloura-next-bay.vercel.app','sec-fetch-site':'same-origin','content-type':'application/json'},body:{route:'home',referral:'github.com'}};
  const envs=['VISITOR_ACTIVITY_SECRET','NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED','VERCEL','VERCEL_ENV','NEXT_PUBLIC_API_URL'];
  const old=Object.fromEntries(envs.map(k=>[k,process.env[k]]));const originalFetch=global.fetch;const originalNow=Date.now;
  let forwards=0;let upstreamStatus=204;let committed=0;
  Date.now=()=>1798526460123;
  global.fetch=async()=>{forwards++;if(upstreamStatus===503){committed++;throw Error('simulated late committed timeout');}return {status:upstreamStatus,ok:upstreamStatus===204};};
  async function handle(req) {
    const res={code:0,headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},end(){return this;}};
    await handler(req,res);assert.equal(res.headers['Cache-Control'],'no-store');return {status:res.code,headers:new Headers(res.headers)};
  }
  try{
    Object.assign(process.env,{VISITOR_ACTIVITY_SECRET:key,NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED:'true',VERCEL:'1',VERCEL_ENV:'production',NEXT_PUBLIC_API_URL:'https://evil.invalid'});
    let result=await handle(base);assert.equal(result.status,503);assert.equal(result.headers.get(VISITOR_NOT_FORWARDED_HEADER),'1');assert.equal(visitDispatchOutcome(result),'not-forwarded');assert.equal(forwards,0);
    process.env.NEXT_PUBLIC_API_URL='https://veloura-api-rpx7.onrender.com';
    for(const code of [204,429,503]){
      upstreamStatus=code;result=await handle(base);assert.equal(result.status,code);assert.equal(result.headers.get(VISITOR_NOT_FORWARDED_HEADER),null);assert.equal(visitDispatchOutcome(result),'consume');
    }
    assert.equal(committed,1);assert.equal(forwards,3);
    upstreamStatus=204;for(let i=0;i<16;i++)assert.equal((await handle(base)).status,204);
    result=await handle(base);assert.equal(result.status,429);assert.equal(result.headers.get(VISITOR_NOT_FORWARDED_HEADER),'1');assert.equal(visitDispatchOutcome(result),'not-forwarded');assert.equal(forwards,19);
    for(const code of [204,400,404,500])assert.equal(visitDispatchOutcome({status:code,headers:new Headers({[VISITOR_NOT_FORWARDED_HEADER]:'1'})}),'consume');
  }finally{
    global.fetch=originalFetch;Date.now=originalNow;for(const k of envs){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
  }
});
