const {chromium}=require(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core');
const assert=require('node:assert/strict');
const app='http://127.0.0.1:38172', api='http://127.0.0.1:38173';
const row={at:'2026-12-29T08:00:00.000Z',route:'catalog',referral:'github.com',country:'US',network:'192.0.2.0/24'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-dev-shm-usage']});
 try{
 for(const size of [{width:1366,height:768},{width:390,height:844}]){
  const context=await browser.newContext({viewport:size});
  let state='rows',reads=0,external=0;
  await context.addInitScript(({role})=>{
    const enc=(v)=>btoa(JSON.stringify(v)).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
    localStorage.setItem('accessToken',enc({alg:'HS256',typ:'JWT'})+'.'+enc({_id:'synthetic-admin',memberType:role,memberNick:'Synthetic admin',memberStatus:'ACTIVE',exp:1999999999})+'.synthetic');
  },{role:'ADMIN'});
  await context.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin===app){ if(u.pathname==='/api/visitor-relay-status')return r.fulfill({status:204});return r.continue(); }
    if(u.origin===api){
      const headers={'access-control-allow-origin':app,'access-control-allow-methods':'GET,OPTIONS,POST','access-control-allow-headers':'authorization,content-type'};
      if(u.pathname==='/visitor-activity/admin'){
        if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
        reads++;
        return r.fulfill({status:state==='error'?403:200,headers:{...headers,'content-type':'application/json'},body:JSON.stringify({enabled:state!=='empty',events:state==='rows'?[row,{...row,route:'home',country:null,network:null}]:[]})});
      }
      return r.fulfill({status:200,headers:{...headers,'content-type':'application/json'},body:'{"data":{}}'});
    }
    external++;
    return r.abort();
  });
  const page=await context.newPage();
  await page.goto(app+'/_admin/visitors',{timeout:120000});
  await page.getByRole('heading',{name:'Visitor Activity'}).waitFor({timeout:90000});
  await page.getByRole('cell',{name:'192.0.2.0/24'}).waitFor();
  assert.equal(await page.getByRole('cell',{name:'Unknown',exact:true}).count(),2);
  if(size.width>900) assert(await page.getByText('Visitor Activity',{exact:true}).count()>=2);
  else await page.getByRole('link',{name:'Back to admin menu'}).waitFor();
  await page.getByRole('button',{name:'Verify relay (no recording)'}).click();
  await page.getByText('Relay signing verified.',{exact:false}).waitFor();
  assert(reads>=1 && reads<=2); const initialReads=reads;
  state='empty';await page.getByRole('button',{name:'Refresh activity'}).click();
  await page.getByText('No records available.',{exact:false}).waitFor();
  state='error';await page.getByRole('button',{name:'Refresh activity'}).click();
  await page.getByText('Activity is unavailable',{exact:false}).waitFor();
  assert.equal(reads,initialReads+2);
  const width=await page.evaluate(()=>document.documentElement.scrollWidth);
  assert.equal(width,size.width);
  console.log(size.width+'px admin rows/unknown/empty/error/refresh passed, document width='+width+', external blocked='+external);
  await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
