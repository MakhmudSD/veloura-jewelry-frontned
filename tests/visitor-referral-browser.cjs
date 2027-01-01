// Exercise the exact observer and React component in Chromium using a tiny
// synthetic router fixture and intercepted requests. No live server or URLs.
const {chromium}=require(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');
const readUMD=(name,file)=>fs.readFileSync(path.join(path.dirname(require.resolve(name+'/package.json')),'umd',file),'utf8');
const compile=file=>ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText;
const publicCode=compile('libs/visitor/public.ts'); const componentCode=compile('libs/visitor/VisitorActivity.tsx');
const origin='http://127.0.0.1:38174';
const html='<div id="root"></div><script src="/react.js"></script><script src="/react-dom.js"></script><script src="/fixture.js"></script>';
const waitFor=async(predicate,ms=6000)=>{const end=Date.now()+ms;while(!predicate()){if(Date.now()>end)throw Error('Synthetic request observation timed out');await new Promise(r=>setTimeout(r,20));}};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-dev-shm-usage']});
 async function scenario({enabled=true,gpc=false,dnt=false,blocked=false,token=false}={},run){
   const context=await browser.newContext();const requests=[];const external=[];
   const fixture=`window.process={env:{NEXT_PUBLIC_VISITOR_ACTIVITY_ENABLED:${JSON.stringify(String(enabled))}}};window.router={isReady:true,pathname:'/'};let modulePublic={exports:{}}; (function(module,exports){${publicCode}})(modulePublic,modulePublic.exports);let moduleComponent={exports:{}};(function(module,exports,require){${componentCode}})(moduleComponent,moduleComponent.exports,(name)=>name==='react'?React:name==='next/router'?{useRouter:()=>window.router}:modulePublic.exports);const root=ReactDOM.createRoot(document.getElementById('root'));window.nav=(pathname)=>{window.router={isReady:true,pathname};root.render(React.createElement(moduleComponent.exports.default))};window.nav('/');`;
   await context.addInitScript(({gpc,dnt,blocked,token})=>{
     Object.defineProperty(document,'referrer',{value:'https://github.com/synthetic/private?not-retained=1'});
     if(gpc)Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
     if(dnt)Object.defineProperty(navigator,'doNotTrack',{value:'1'});
     if(blocked)Object.defineProperty(window,'sessionStorage',{get(){throw Error('blocked');}});
     if(token)localStorage.setItem('accessToken','synthetic-only');
   },{gpc,dnt,blocked,token});
   await context.route('**/*',async route=>{
     const u=new URL(route.request().url());if(u.origin!==origin){external.push(u.origin);return route.abort();}
     if(u.pathname==='/react.js')return route.fulfill({status:200,contentType:'application/javascript',body:readUMD('react','react.production.min.js')});
     if(u.pathname==='/react-dom.js')return route.fulfill({status:200,contentType:'application/javascript',body:readUMD('react-dom','react-dom.production.min.js')});
     if(u.pathname==='/fixture.js')return route.fulfill({status:200,contentType:'application/javascript',body:fixture});
     if(u.pathname==='/api/visitor-activity'){
       let done; const status=new Promise(r=>{done=r;});const req=route.request();
       requests.push({body:req.postDataJSON(),headers:req.headers(),respond:done});
       try { const result=await status;return await route.fulfill(typeof result==='number'?{status:result}:result); } catch {/* a synthetic scenario may have ended */}
     }
     return route.fulfill({status:200,contentType:'text/html',body:html});
   });
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
     await page.goto(origin);await page.waitForFunction(()=>typeof window.nav==='function');
     await run(page,requests);
     assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
     for(const r of requests){ assert.equal(r.headers.cookie,undefined);assert.equal(r.headers.authorization,undefined);assert.equal(r.headers.referer,undefined);assert.deepEqual(Object.keys(r.body).sort(),['referral','route']);}
   } finally {for(const r of requests)r.respond(503);await context.close();}
 }
 try {
 const nav=async(page,p)=>{await page.evaluate(p=>window.nav(p),p);await page.waitForTimeout(100);};
 await scenario({},async(page,r)=>{
   await waitFor(()=>r.length===1);await nav(page,'/product');await page.waitForTimeout(2700);assert.equal(r.length,1);r[0].respond(503);await waitFor(()=>r.length===2);
   // First call may have been stored before the relay returned 503.
   const committed=[r[0].body,r[1].body];assert.equal(committed.filter(v=>v.referral==='github.com').length,1);
   assert.deepEqual(committed,[{route:'home',referral:'github.com'},{route:'catalog',referral:'internal'}]);r[1].respond(204);await page.waitForTimeout(80);await nav(page,'/store');await waitFor(()=>r.length===3);assert.deepEqual(r[2].body,{route:'stores',referral:'internal'});r[2].respond(204);
 });
 await scenario({},async(page,r)=>{
   await waitFor(()=>r.length===1);await nav(page,'/product');
   // No response at all, letting the real client abort expire. The first
   // dispatch might already be committed; any queued navigation is internal.
   await waitFor(()=>r.length===2,8500);assert.deepEqual(r[1].body,{route:'catalog',referral:'internal'});r[0].respond(503);r[1].respond(204);
 });
 await scenario({},async(page,r)=>{
   await waitFor(()=>r.length===1);await nav(page,'/product');r[0].respond({status:429,headers:{'X-Visitor-Not-Forwarded':'1'}});await waitFor(()=>r.length===2);assert.deepEqual(r[1].body,{route:'catalog',referral:'github.com'});r[1].respond(204);
 });
 await scenario({},async(page,r)=>{
   await waitFor(()=>r.length===1);await nav(page,'/product');r[0].respond(429);await waitFor(()=>r.length===2);assert.deepEqual(r[1].body,{route:'catalog',referral:'internal'});r[1].respond(204);
 });
 await scenario({},async(page,r)=>{
   await waitFor(()=>r.length===1);await nav(page,'/product');await nav(page,'/store');assert.equal(r.length,1);r[0].respond(204);await waitFor(()=>r.length===2);assert.deepEqual(r[1].body,{route:'stores',referral:'internal'});r[1].respond(204);
 });
 await scenario({},async(page,r)=>{
   await waitFor(()=>r.length===1);await nav(page,'/product');await page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'accessToken',oldValue:'synthetic-only',newValue:null})));r[0].respond(503);await page.waitForTimeout(100);await nav(page,'/store');assert.equal(r.length,1);
 });
 await scenario({},async(page,r)=>{
   await waitFor(()=>r.length===1);await nav(page,'/product');await nav(page,'/checkout');r[0].respond(503);await page.waitForTimeout(100);assert.equal(r.length,1);await nav(page,'/store');await waitFor(()=>r.length===2);assert.deepEqual(r[1].body,{route:'stores',referral:'internal'});r[1].respond(204);
 });
 for(const options of [{enabled:false},{gpc:true},{dnt:true},{blocked:true},{token:true}])await scenario(options,async(page,r)=>{await nav(page,'/product');await page.waitForTimeout(150);assert.equal(r.length,0);});
 console.log('12 Chromium scenarios passed: late committed response, client abort, explicit pre-forward refusal, unmarked rate limit, rapid navigation, auth/logout, private route, OFF, GPC, DNT, blocked storage, signed in; no external requests.');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
