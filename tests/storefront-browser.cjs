// Requires a preinstalled Chrome executable and the loopback-only production build.
// Every GraphQL request is mocked and every non-loopback request blocked.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');
const path = require('node:path');

const app = 'http://127.0.0.1:3917';
const api = 'http://127.0.0.1:3999';
const env = {
  ...process.env, TZ: 'UTC', NEXT_TELEMETRY_DISABLED: '1',
  NEXT_PUBLIC_API_URL: api, NEXT_PUBLIC_API_GRAPHQL_URL: api + '/graphql',
  NEXT_PUBLIC_API_WS: 'ws://127.0.0.1:3999/ws',
};
const id = '000000000000000000000001';
const product = {
  __typename: 'Product', _id: id, productCategory: 'RING', productBrand: 'Fixture brand',
  productLocation: 'SEOUL', productStatus: 'AVAILABLE', productMaterial: 'GOLD',
  productGender: 'WOMEN', productTitle: 'Synthetic ring', productPrice: 123456,
  productSize: 10, productStock: 2, productViews: 300, productLikes: 50,
  productComments: 0, productRank: 0, productDesc: 'Synthetic product for QA',
  productWeightUnit: 1, productBarter: true, productLimited: true,
  productImages: ['/img/products/fixture.svg'], authorId: '000000000000000000000002',
  memberId: '000000000000000000000002', soldAt: null, deletedAt: null,
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
  memberData: null, meLiked: [],
};
const storeFixture = {
  __typename:'Member',_id:'000000000000000000000002',memberType:'STORE',memberStatus:'ACTIVE',memberAuthType:'EMAIL',
  memberNick:'Synthetic populated store',memberFullName:'PRIVATE_FIXTURE_FULLNAME',memberImage:'https://external.invalid/portrait.png',
  memberDesc:'Synthetic shop for QA',memberProducts:1,memberArticles:0,memberFollowers:0,memberFollowings:0,
  memberPoints:0,memberLikes:0,memberViews:0,memberComments:0,memberRank:0,memberWarnings:0,memberBlocks:0,
  deletedAt:null,createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-01T00:00:00Z',meLiked:[],meFollowed:[],
  memberPhone:'PRIVATE_FIXTURE_CONTACT',memberAddress:'PRIVATE_FIXTURE_ADDRESS',
};
const emptyStoreFixture={...storeFixture,_id:'000000000000000000000003',memberNick:'Synthetic empty store',memberFullName:'Synthetic empty store',memberProducts:0,memberImage:'/uploads/member/11111111-1111-4111-8111-111111111111.png'};
const missingStoreFixture={...storeFixture,_id:'000000000000000000000005',memberNick:'Synthetic missing store',memberFullName:'Synthetic missing store',memberImage:'/uploads/member/55555555-5555-4555-8555-555555555555.png'};
const relatedProduct={...product,_id:'000000000000000000000004',productTitle:'Synthetic related necklace',productCategory:'NECKLACE',productImages:['/uploads/product/44444444-4444-4444-8444-444444444444.png']};
const counter = [{ __typename: 'TotalCounter', total: 1 }];
const legacyArticle={__typename:'BoardArticle',_id:'fixture-article-legacy',articleCategory:'FREE',articleStatus:'ACTIVE',articleTitle:'Synthetic legacy article',articleContent:'<p>Synthetic article fixture body</p><img src="https://external.invalid/tracker.png" srcset="https://external.invalid/alternate.png 2x" style="background:url(https://external.invalid/background.png)"><img src="/uploads/article/22222222-2222-4222-8222-222222222222.png">',articleImage:'/img/products/cartier-demo.jpg',articleViews:0,articleLikes:0,articleComments:0,memberId:storeFixture._id,memberData:storeFixture,createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-01T00:00:00Z',meLiked:[]};
const validArticle={...legacyArticle,_id:'fixture-article-valid',articleTitle:'Synthetic valid article',articleImage:'/uploads/article/22222222-2222-4222-8222-222222222222.png',articleContent:'Synthetic markdown fixture\n\n![Remote image](https://external.invalid/markdown.png)\n\n![Uploaded image](/uploads/article/22222222-2222-4222-8222-222222222222.png)'};
const missingArticle={...legacyArticle,_id:'fixture-article-missing',articleTitle:'Synthetic missing article',articleImage:'/uploads/article/33333333-3333-4333-8333-333333333333.png'};
const tinyPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGO4dXjSfwAH2QMvAxjsIQAAAABJRU5ErkJggg==','base64');


async function main() {
  if (!process.env.CHROME_PATH) throw new Error('Set CHROME_PATH to the already-installed Chrome executable');
  const server = spawn(process.execPath, [path.resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', '3917'], { env, stdio: 'ignore' });
  let browser;
  try {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (server.exitCode !== null) throw new Error('Local production server exited');
      try { if ((await fetch(app + '/product')).ok) break; } catch {}
      if (attempt === 59) throw new Error('Local production server did not start');
      await wait(250);
    }
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let calls = 0, ai = 0, external = 0, writes = 0, fail = true;
    const mockWrites = [];
    const checkoutRequests = [];
    const resolutionRequests = new Map();
    const extraCheckoutRequests = new Map();
    let releaseSwitch;
    const switchGate = new Promise(resolve => { releaseSwitch = resolve; });
    let switchFinished = false;
    const fixtureToken = (role, memberId = role==='ADMIN'?'fixture-admin':'fixture-buyer', claims={}) => [Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'), Buffer.from(JSON.stringify({_id:memberId,memberType:role,memberStatus:'ACTIVE',memberNick:memberId,exp:Math.floor(Date.now()/1000)+3600,...claims})).toString('base64url'), 'not-a-real-signature'].join('.');
    let unauthorizedAdminReads = 0;
    const publicImage404s=[], malformedImageRequests=[]; let missingUploadRequests=0;
    let delayStoreList=false;
    let fulfillmentState = { _id:'fixture-order', orderStatus:'PAUSE', inventoryState:'NONE', orderTotal:123456, createdAt:'2026-12-01T00:00:00Z', __typename:'Order' };
    const routeContext = async (context, mode = 'guest') => {
      if(mode==='guest') context.on('response',res=>{if(res.request().resourceType()==='image'&&res.status()===404)publicImage404s.push(new URL(res.url()).pathname);});
      await context.route('**/*', async (route) => {
        const req = route.request(), url = new URL(req.url());
        if(mode==='guest' && req.resourceType()==='image' && (/undefined\/|https?:\/|\/img\/products\//.test(url.pathname))) malformedImageRequests.push(url.pathname);
        if (url.hostname !== '127.0.0.1') { external++; return route.abort(); }
        if (url.port === '3999') {
          if(['/uploads/member/11111111-1111-4111-8111-111111111111.png','/uploads/article/22222222-2222-4222-8222-222222222222.png','/uploads/product/44444444-4444-4444-8444-444444444444.png'].includes(url.pathname)) return route.fulfill({status:200,contentType:'image/png',body:tinyPng});
          if(['/uploads/article/33333333-3333-4333-8333-333333333333.png','/uploads/member/55555555-5555-4555-8555-555555555555.png'].includes(url.pathname)){missingUploadRequests++;return route.fulfill({status:404});}
          if (url.pathname === '/img/products/fixture.svg') return route.fulfill({ status: 200, contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="gold"/></svg>' });
          if (url.pathname !== '/graphql') return route.fulfill({ status: 404 });
          if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' } });
          calls++;
          assert.equal(req.method(), 'POST', 'GraphQL transport uses POST');
          assert.equal((await req.allHeaders())['apollo-require-preflight'], 'true', 'GraphQL CSRF preflight header');
          const body = req.postDataJSON();
          if(delayStoreList && body?.operationName==='GetStores') await wait(600);
          if (mode === 'guest') assert.doesNotMatch(body.query,/\bmemberPhone\b|\bmemberAddress\b/,'public queries must not request private contact');
          if (mode !== 'admin' && ['GetOrdersByAdmin','GetOrderByAdmin'].includes(body?.operationName)) unauthorizedAdminReads++;
          let data;
          if (body?.operationName === 'CreateOrder' && mode === 'buyer') {
            checkoutRequests.push(body.variables);
            mockWrites.push(body.operationName);
            if (checkoutRequests.length === 1) return route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'synthetic connection failure'});
            data={data:{createOrder:{...fulfillmentState,orderDelivery:0,orderItems:[{_id:'fixture-line',itemQuantity:1,itemPrice:123456,productId:id,productData:product}]}}};
          } else if (body?.operationName === 'CreateOrder' && mode.startsWith('buyer-')) {
            const requests=extraCheckoutRequests.get(mode)||[];
            requests.push(body.variables); extraCheckoutRequests.set(mode,requests);
            mockWrites.push(body.operationName);
            if (mode==='buyer-switch') {
              await switchGate;
              try { return await route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'delayed synthetic failure'}); }
              catch { return; } finally { switchFinished=true; }
            }
            if (requests.length===1) return route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'synthetic connection failure'});
            if (mode==='buyer-abandon' && requests.length===2) data={errors:[{message:'Fixture price changed',extensions:{code:'BAD_REQUEST'}}]};
            else if (mode==='buyer-unknown') data={errors:[{message:'Fixture auth rejected',extensions:{code:'UNAUTHENTICATED'}}]};
            else data={data:{createOrder:{...fulfillmentState,orderTotal:requests.at(-1).input.reduce((sum,row)=>sum+row.itemPrice*row.itemQuantity,0),orderDelivery:0,orderItems:[{_id:'fixture-line',itemQuantity:requests.at(-1).input[0].itemQuantity,itemPrice:123456,productId:id,productData:product}]}}};
          } else if (body?.operationName === 'AbandonOrderAttempt' && ['buyer-abandon','buyer-committed','buyer-unknown'].includes(mode)) {
            const requests=resolutionRequests.get(mode)||[];
            requests.push(body.variables); resolutionRequests.set(mode,requests);
            mockWrites.push(body.operationName);
            assert.equal(body.variables.requestId,extraCheckoutRequests.get(mode)[0].requestId);
            if(mode==='buyer-unknown') return route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},body:'synthetic unresolved abandonment'});
            data={data:{abandonOrderAttempt:{status:mode==='buyer-abandon'?'ABANDONED':'COMMITTED',order:mode==='buyer-abandon'?null:fulfillmentState}}};
          } else if (body?.operationName==='Login' && mode==='buyer-switch') {
            mockWrites.push(body.operationName);
            data={data:{login:{__typename:'Member',_id:'fixture-buyer-b',memberType:'USER',memberStatus:'ACTIVE',memberAuthType:'EMAIL',memberPhone:'',memberNick:'fixture-buyer-b',memberFullName:'Fixture B',memberImage:null,memberAddress:'',memberDesc:'',memberWarnings:0,memberBlocks:0,memberProducts:0,memberRank:0,memberPoints:0,memberLikes:0,memberViews:0,deletedAt:null,createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-01T00:00:00Z',accessToken:fixtureToken('USER','fixture-buyer-b')}}};
          } else if (mode === 'admin' && ['ProcessOrderByAdmin','FinishOrderByAdmin','CancelOrderByAdmin'].includes(body?.operationName)) {
            mockWrites.push(body.operationName);
            if(body.operationName==='ProcessOrderByAdmin') fulfillmentState={...fulfillmentState,orderStatus:'PROCESS',inventoryState:'RESERVED'};
            if(body.operationName==='FinishOrderByAdmin') fulfillmentState={...fulfillmentState,orderStatus:'FINISH',inventoryState:'CONSUMED'};
            if(body.operationName==='CancelOrderByAdmin') fulfillmentState={...fulfillmentState,orderStatus:'CANCEL',inventoryState:'RELEASED'};
            const key=body.operationName[0].toLowerCase()+body.operationName.slice(1);
            data={data:{[key]:fulfillmentState}};
          } else if (/^\s*mutation\b/.test(body?.query ?? '')) { writes++; return route.fulfill({ status: 403 }); }
          else if (body?.operationName === 'GetOrdersByAdmin' && mode === 'admin') data={data:{getOrdersByAdmin:[fulfillmentState]}};
          else if (body?.operationName === 'GetOrderByAdmin' && mode === 'admin') data={data:{getOrderByAdmin:{...fulfillmentState,orderItems:[{_id:'fixture-line',productId:id,itemQuantity:1,itemPrice:123456,productData:product}]}}};
          else if (body?.operationName === 'GetMyOrders' && mode === 'buyer') data={data:{getMyOrders:[{...fulfillmentState,orderDelivery:0,orderItems:[{_id:'fixture-line',productId:id,itemQuantity:1,itemPrice:123456,productData:product}]}]}};
          else if (body?.operationName === 'GetNotifications') data={data:{getNotifications:{list:[],metaCounter:[{total:0}]}}};
          else if (body?.operationName === 'GetProducts') {
            data = fail ? { errors: [{ message: 'fixture backend unavailable' }] }
              : { data: { getProducts: { __typename: 'Products', list: body.variables?.input?.limit===4 ? [product,relatedProduct] : [product], metaCounter: counter } } };
          } else if (body?.operationName === 'GetProduct') {
            data = { data: { getProduct:body.variables?.input===relatedProduct._id?relatedProduct:product } };
          } else if (body?.operationName === 'GetNotices') {
            data = { data: { getNotices: { __typename: 'Notices', list: [{
              __typename: 'Notice', _id: id, noticeStatus: 'ACTIVE', noticeTitle: 'Synthetic notice',
              noticeContent: '<p>Safe notice fixture</p><img src=x onerror="window.__qaUnexpected=1"><img src="https://external.invalid/pixel.png" srcset="https://external.invalid/alternate.png 2x" style="background:url(https://external.invalid/background.png)"><iframe src="https://fixture.invalid/"></iframe><script>window.__qaUnexpected=1</script>',
              memberId: id, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z'
            }], metaCounter: counter } } };
          } else if (body?.operationName === 'GetAllFaqs') {
            data={data:{getAllFaqs:[
              {__typename:'Faq',_id:'fixture-active-faq',question:'Synthetic FAQ question',answer:'Synthetic FAQ answer',status:'ACTIVE',category:'PRODUCT',createdAt:'2026-12-01T00:00:00Z'},
              {__typename:'Faq',_id:'fixture-blocked-faq',question:'PRIVATE_BLOCKED_FAQ',answer:'PRIVATE_BLOCKED_ANSWER',status:'BLOCKED',category:'PRODUCT',createdAt:'2026-12-01T00:00:00Z'}
            ]}};
          } else if (body?.operationName === 'GetComments') {
            data = { data: { getComments: { __typename: 'Comments', list: [], metaCounter: [{ total: 0 }] } } };
          } else if (body?.operationName === 'GetBoardArticles') {
            data = { data: { getBoardArticles: { __typename: 'BoardArticles', list: [legacyArticle,validArticle,missingArticle], metaCounter: [{ total: 3 }] } } };
          } else if (body?.operationName === 'GetBoardArticle') data={data:{getBoardArticle:body.variables?.input===validArticle._id?validArticle:legacyArticle}};
          else if (body?.operationName === 'GetMember') data={data:{getMember:storeFixture}};
          else data = { data: { getStores: { __typename: 'Members', list: [storeFixture,emptyStoreFixture,missingStoreFixture], metaCounter: [{ total: 3 }] } } };
          return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(data) });
        }
        if (url.port !== '3917') { external++; return route.abort(); }
        if (url.pathname.startsWith('/api/ai/')) ai++;
        return route.continue();
      });
    };
    const context = await browser.newContext({viewport:{width:1440,height:900}});
    await routeContext(context);
    const page = await context.newPage();
    await page.goto(app + '/product?input=broken', { waitUntil: 'domcontentloaded' });
    await page.getByText('Products could not be loaded. Please try again.').waitFor({ timeout: 20000 });
    // Clicking retry below the fold scrolls automatically; check the untouched initial viewport first.
    const freshSearch = page.getByRole('textbox',{name:'Search products'});
    await freshSearch.waitFor({timeout:20000});
    const fold = await freshSearch.evaluate(el=>{const r=el.getBoundingClientRect();return {scrollY:window.scrollY,top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:innerWidth,height:innerHeight};});
    assert.equal(fold.scrollY,0,'fresh page is not scrolled before the fold assertion');
    assert.ok(fold.top>=0&&fold.bottom<=fold.height&&fold.left>=0&&fold.right<=fold.width,'catalog search fully visible on untouched 1440×900 viewport: '+JSON.stringify(fold));
    console.log('PASS fresh desktop catalog search fits above fold before retry or scroll');
    fail = false;
    await page.getByRole('button', { name: 'Try again' }).first().click();
    await page.getByText('Synthetic ring', { exact: true }).first().waitFor({ timeout: 20000 });
    assert.equal(calls, 2, 'one failed query plus one explicitly requested retry');
    const productImage = page.locator('img[alt="Photo not available for Synthetic ring"]').first();
    await productImage.waitFor();
    assert.equal(await productImage.getAttribute('src'), '/img/product-photo-unavailable.svg');
    assert.equal(await page.locator('.MuiRating-root').count(),0);
    assert.equal(await page.locator('.card-config').getByText('Listing marked limited (unverified)',{exact:true}).count(),1);
    assert.equal(await page.locator('.card-config').getByText('Barter listed (unverified)',{exact:true}).count(),1);
    await productImage.evaluate(img => img.decode());
    assert.ok(await productImage.evaluate(img => img.naturalWidth > 0));
    console.log('PASS malformed deep link, error state, one retry restores products');
    await page.getByRole('button', { name: 'Open chat' }).first().click();
    await page.getByPlaceholder('Type message').fill('ring sizing');
    await page.getByPlaceholder('Type message').press('Enter');
    await page.getByText(/For sizing, measure/).waitFor({ timeout: 10000 });
    assert.equal(ai, 0);
    console.log('PASS fixed guest guide sends zero API calls');
    await page.goto(app + '/checkout', { waitUntil: 'domcontentloaded' });
    await page.getByText('Sign in with a customer account to place a demo order.').waitFor({ timeout: 10000 });
    assert.equal(await page.getByLabel(/card number|cvv/i).count(), 0);
    console.log('PASS signed-out checkout has no card fields');
    await page.goto(app + '/checkout/success?orderId=fake&total=1', { waitUntil: 'domcontentloaded' });
    await page.getByText('No confirmed order receipt for this visit.', { exact: false }).waitFor({ timeout: 10000 });
    assert.equal(await page.getByText('Payment Successful').count(), 0);
    console.log('PASS arbitrary URL cannot claim successful payment');
    await page.goto(app + '/cs?tab=notice', { waitUntil: 'domcontentloaded' });
    await page.getByText('Synthetic notice', { exact: true }).click({ timeout: 20000 });
    await page.getByText('Safe notice fixture', { exact: true }).waitFor({ timeout: 10000 });
    const notice = page.locator('.notice-content-html');
    assert.equal(await notice.locator('script, iframe, [onerror], img[srcset], img[style]').count(), 0);
    assert.equal(await notice.locator('img[src="/img/media-unavailable.svg"]').count(),2);
    await notice.locator('img').first().evaluate(img=>img.decode());
    console.log('PASS stored notice HTML is sanitized before display');
    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/537.36 Mobile' });
    await routeContext(mobile);
    const mobilePage = await mobile.newPage();
    await mobilePage.goto(app + '/product', {waitUntil: 'domcontentloaded'});
    await mobilePage.getByText('Synthetic ring', {exact:true}).first().waitFor({timeout:20000});
    await mobilePage.getByRole('button', { name: 'View details' }).first().click();
    await mobilePage.getByText('Synthetic ring', {exact:true}).first().waitFor({timeout:20000});
    await mobilePage.getByRole('button', {name:'Add to cart'}).first().waitFor({timeout:10000});
    assert.equal(await mobilePage.getByLabel('Requested ring size').inputValue(),'');
    await mobilePage.getByText('Size is not sent with the order request yet. Mention your requested size and confirm availability via in-app inquiry.',{exact:true}).waitFor({timeout:10000});
    await mobilePage.getByRole('button',{name:'Seller: View store'}).waitFor({timeout:10000});
    await mobilePage.getByRole('heading',{name:'Comments'}).waitFor({timeout:10000});
    await mobilePage.getByText('No comments yet.',{exact:true}).waitFor({timeout:10000});
    await mobilePage.getByRole('button',{name:'Synthetic related necklace'}).waitFor({timeout:10000});
    console.log('PASS mobile catalog opens product details, with explicit size, seller, comments and related link');
    assert.equal(await mobilePage.locator('img[alt="Photo not available for Synthetic ring"]').first().getAttribute('src'),'/img/product-photo-unavailable.svg');
    await mobilePage.getByRole('button',{name:'Synthetic related necklace'}).click();
    const genuinePhoto=mobilePage.locator('img[alt="Synthetic related necklace (listing photo)"]').first();
    await genuinePhoto.waitFor({timeout:20000});
    assert.equal(await genuinePhoto.getAttribute('src'),api+'/uploads/product/44444444-4444-4444-8444-444444444444.png');
    await genuinePhoto.evaluate(img=>img.decode());
    assert.ok(await genuinePhoto.evaluate(img=>img.naturalWidth>0));
    console.log('PASS genuine backend product upload decodes; legacy seeded photo stays placeholder');
    const narrow = await browser.newContext({viewport:{width:390,height:844}});
    await routeContext(narrow);
    const narrowPage = await narrow.newPage();
    await narrowPage.goto(app+'/product',{waitUntil:'domcontentloaded'});
    await narrowPage.getByRole('button',{name:'View details'}).first().waitFor({timeout:20000});
    assert.equal(await narrowPage.evaluate(()=>document.documentElement.scrollWidth),390);
    await narrowPage.getByRole('button',{name:'View details'}).first().click();
    await narrowPage.getByRole('button',{name:'Add to cart'}).waitFor({timeout:10000});
    assert.equal(await narrowPage.evaluate(()=>document.documentElement.scrollWidth),390);
    await narrowPage.getByRole('button',{name:'Add to cart'}).click();
    await narrowPage.waitForURL(/\/account\/join\?referrer=/,{timeout:10000});
    const nickname = narrowPage.getByPlaceholder('Enter Nickname');
    await nickname.waitFor({timeout:10000});
    assert.equal(await narrowPage.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.ok(await nickname.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=390&&r.width>100}));
    await narrowPage.getByRole('tab',{name:'Signup'}).click();
    const phone = narrowPage.locator('input.phone');
    await phone.waitFor({timeout:10000});
    assert.ok(await phone.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=390&&r.width>60}));
    await narrow.close();
    console.log('PASS narrow guest cart redirect opens usable login and signup without writes');
    console.log('PASS narrow desktop user-agent follows responsive catalog/detail layout');
    await page.goto(app + '/', { waitUntil: 'domcontentloaded' });
    await page.getByText('Synthetic ring', { exact: true }).first().waitFor({ timeout: 20000 });
    await page.getByText('Synthetic populated store',{exact:true}).first().waitFor({timeout:20000});
    assert.equal(await page.getByText('Synthetic empty store',{exact:true}).count(),0);
    const externalAvatar=page.getByAltText('Image not available for Synthetic populated store',{exact:true}).first();
    await externalAvatar.waitFor({timeout:20000});
    assert.equal(await externalAvatar.getAttribute('src'),'/img/media-unavailable.svg');
    await externalAvatar.evaluate(img=>img.decode());
    const missingAvatar=page.getByAltText('Image not available for Synthetic missing store',{exact:true}).first();
    await missingAvatar.waitFor({timeout:20000});
    assert.equal(await missingAvatar.getAttribute('src'),'/img/media-unavailable.svg');
    await missingAvatar.evaluate(img=>img.decode());
    const legacyImage=page.getByAltText('Image not available for Synthetic legacy article',{exact:true}).first();
    await legacyImage.waitFor({timeout:20000});await legacyImage.evaluate(img=>img.decode());
    const validImage=page.getByAltText('Synthetic valid article (uploaded image)',{exact:true}).first();
    await validImage.waitFor({timeout:20000});await validImage.evaluate(img=>img.decode());
    assert.equal(await validImage.getAttribute('src'),api+'/uploads/article/22222222-2222-4222-8222-222222222222.png');
    const failedImage=page.getByAltText('Image not available for Synthetic missing article',{exact:true}).first();
    await failedImage.waitFor({timeout:20000});await failedImage.evaluate(img=>img.decode());
    assert.equal(await failedImage.getAttribute('src'),'/img/media-unavailable.svg');
    assert.ok(missingUploadRequests>0,'valid-but-missing upload exercised onError');
    console.log('PASS home store/article images reject unknown URL, decode valid upload, and fallback on missing upload');
    assert.doesNotMatch(await page.locator('body').innerText(), /PRIVATE_FIXTURE_CONTACT|PRIVATE_FIXTURE_ADDRESS|PRIVATE_FIXTURE_FULLNAME/);
    await page.getByRole('button',{name:'About this demo · Engineering case study'}).or(page.getByRole('link',{name:'About this demo · Engineering case study'})).waitFor();
    await page.getByRole('link',{name:'About this demo · Engineering case study'}).click();
    await page.getByRole('heading',{name:'Evidence and boundaries'}).waitFor();
    assert.equal(await page.getByText(/No payment is collected/).count(),1);
    assert.equal(await page.getByRole('link',{name:'Backend CI, December 22'}).getAttribute('href'),'https://github.com/MakhmudSD/veloura-jewelry-backend/actions/runs/51069208956');
    console.log('PASS signed-out engineering case study');
    console.log('PASS homepage loads synthetic catalog and only populated featured stores');
    delayStoreList=true;
    await page.goto(app + '/store',{waitUntil:'domcontentloaded'});
    await page.getByText('Loading stores…',{exact:true}).waitFor({timeout:10000});
    assert.equal(await page.getByText('OOPS',{exact:true}).count(),0);
    delayStoreList=false;
    await page.getByText('Synthetic empty store',{exact:true}).first().waitFor({timeout:20000});
    const genuineAvatar=page.getByAltText('Synthetic empty store (uploaded image)',{exact:true}).first();
    await genuineAvatar.waitFor({timeout:10000});await genuineAvatar.evaluate(img=>img.decode());
    const missingStoreCard=page.getByAltText('Image not available for Synthetic missing store',{exact:true}).first();
    await missingStoreCard.waitFor({timeout:10000});await missingStoreCard.evaluate(img=>img.decode());
    assert.equal(await missingStoreCard.getAttribute('src'),'/img/media-unavailable.svg');
    assert.doesNotMatch(await page.locator('body').innerText(), /PRIVATE_FIXTURE_CONTACT|PRIVATE_FIXTURE_ADDRESS|PRIVATE_FIXTURE_FULLNAME/);
    await mobilePage.goto(app+'/store',{waitUntil:'domcontentloaded'});
    await mobilePage.getByText('Synthetic empty store',{exact:true}).waitFor({timeout:20000});
    await mobilePage.getByRole('button',{name:'View Store Info'}).first().click();
    await mobilePage.getByText('Contact details not verified. Use the in-app inquiry.').waitFor({timeout:20000});
    assert.doesNotMatch(await mobilePage.locator('body').innerText(), /PRIVATE_FIXTURE_CONTACT|PRIVATE_FIXTURE_ADDRESS|PRIVATE_FIXTURE_FULLNAME/);
    await page.goto(app+'/store/detail?id='+storeFixture._id,{waitUntil:'domcontentloaded'});
    await page.getByText('Synthetic populated store',{exact:true}).first().waitFor({timeout:20000});
    assert.doesNotMatch(await page.locator('body').innerText(), /PRIVATE_FIXTURE_CONTACT|PRIVATE_FIXTURE_ADDRESS|PRIVATE_FIXTURE_FULLNAME/);
    console.log('PASS ordinary store list retains empty stores and public detail hides direct contact/full name');
    // A different browser timezone makes accidental rendering of "now"
    // in the pre-rendered shell fail even within the same minute.
    const detailContext = await browser.newContext({
      viewport: {width:1440,height:900}, timezoneId:'Pacific/Honolulu',
    });
    await routeContext(detailContext);
    const detailPage = await detailContext.newPage();
    const detailErrors = [];
    detailPage.on('pageerror', error => detailErrors.push(error.message));
    detailPage.on('console', message => {
      if (message.type() === 'error' && /hydrat|did not match|Minified React error #(418|423|425)\b/i.test(message.text())) {
        detailErrors.push(message.text());
      }
    });
    await detailPage.goto(app+'/community/detail?articleCategory=FREE&id='+legacyArticle._id,{waitUntil:'domcontentloaded'});
    await detailPage.getByText('Synthetic article fixture body',{exact:true}).waitFor({timeout:20000});
    const articleBodyImages=detailPage.locator('img[alt="Image not available"]');
    await articleBodyImages.first().waitFor({timeout:10000});
    assert.equal(await articleBodyImages.first().getAttribute('src'),'/img/media-unavailable.svg');
    await articleBodyImages.first().evaluate(img=>img.decode());
    assert.equal(await detailPage.getByRole('tab',{name:'Free Board'}).getAttribute('aria-selected'),'true');
    assert.deepEqual(detailErrors, [], 'direct article navigation has no hydration or runtime errors');
    const staticDetail = await fetch(app + '/community/detail?articleCategory=FREE&id='+legacyArticle._id);
    assert.equal(staticDetail.status, 200);
    assert.doesNotMatch(await staticDetail.text(), /<time\b[^>]*class="time-added"/i, 'static shell does not invent an article timestamp');
    assert.equal(await detailPage.locator('time.time-added').first().innerText(), '30.11.26 14:00', 'loaded article shows its real timestamp in the browser timezone');
    console.log('PASS untrusted article HTML cannot request external images');
    await detailPage.goto(app+'/community/detail?articleCategory=FREE&id='+validArticle._id,{waitUntil:'domcontentloaded'});
    await detailPage.getByText('Synthetic markdown fixture',{exact:true}).waitFor({timeout:20000});
    const markdownFallback=detailPage.locator('img[alt="Image not available"]').first();
    await markdownFallback.waitFor({timeout:15000});
    assert.equal(await markdownFallback.getAttribute('src'),'/img/media-unavailable.svg');
    const markdownUpload=detailPage.locator('img[alt="Uploaded image"]').first();
    await markdownUpload.waitFor({timeout:10000});await markdownUpload.evaluate(img=>img.decode());
    assert.equal(await markdownUpload.getAttribute('src'),api+'/uploads/article/22222222-2222-4222-8222-222222222222.png');
    console.log('PASS untrusted Markdown media uses the same local fallback and genuine upload resolver');
    let invalidArticleReads = 0;
    detailPage.on('request', request => {
      if (request.url() !== api + '/graphql' || request.method() !== 'POST') return;
      if (['GetBoardArticle','GetComments'].includes(request.postDataJSON()?.operationName)) invalidArticleReads++;
    });
    for (const invalidQuery of ['', '?articleCategory=FREE&id=first&id=second']) {
      detailErrors.length = 0;
      await detailPage.goto(app + '/community/detail' + invalidQuery, {waitUntil:'domcontentloaded'});
      await detailPage.getByRole('status').filter({hasText:'No article selected.'}).waitFor({timeout:10000});
      assert.equal(await detailPage.locator('time.time-added').count(), 0);
      assert.equal(await detailPage.getByPlaceholder('Leave a comment').count(), 0);
      assert.deepEqual(detailErrors, [], 'no hydration errors without a usable article id');
    }
    assert.equal(invalidArticleReads, 0, 'missing or duplicate query id never loads article or comments');
    await detailPage.goto(app+'/community?articleCategory=FREE',{waitUntil:'domcontentloaded'});
    const card = detailPage.getByText(legacyArticle.articleTitle,{exact:true}).first();
    await card.waitFor({timeout:20000});
    detailErrors.length = 0;
    await detailPage.evaluate(() => { window.__velouraClientNav = true; });
    await card.click();
    await detailPage.waitForURL(url => url.pathname === '/community/detail');
    await detailPage.getByText('Synthetic article fixture body',{exact:true}).waitFor({timeout:20000});
    assert.equal(await detailPage.evaluate(() => window.__velouraClientNav), true, 'card uses client-side navigation');
    assert.deepEqual(detailErrors, [], 'both direct and in-app article navigation stay error-free');
    await detailContext.close();
    console.log('PASS guest article opens directly and from the community board without hydration or runtime errors');
    await mobilePage.goto(app+'/cs?tab=notice',{waitUntil:'domcontentloaded'});
    await mobilePage.getByRole('button',{name:'Synthetic notice'}).click({timeout:20000});
    await mobilePage.getByText('Safe notice fixture',{exact:true}).waitFor({timeout:10000});
    assert.equal(await mobilePage.locator('.notice-content-html').locator('script, iframe, [onerror]').count(),0);
    await mobilePage.getByRole('button',{name:'FAQ',exact:true}).click();
    await mobilePage.getByText('Synthetic FAQ question',{exact:true}).click({timeout:20000});
    await mobilePage.getByText('Synthetic FAQ answer',{exact:true}).waitFor({timeout:10000});
    assert.doesNotMatch(await mobilePage.locator('body').innerText(), /PRIVATE_BLOCKED_FAQ|PRIVATE_BLOCKED_ANSWER/);
    assert.equal(await mobilePage.evaluate(()=>document.documentElement.scrollWidth),390);
    console.log('PASS mobile notices and active FAQs render safely without hidden draft content');
    assert.equal(await page.getByText(/100\+ Stores|Curated Scents for Every Mood|Premium Ingredients|1234 Veloura/).count(), 0);
    await page.goto(app + '/cs?tab=contact', {waitUntil:'domcontentloaded'});
    await page.getByText('Sign in with a customer or store account to send an in-app inquiry.', {exact:false}).waitFor({timeout:10000});
    assert.equal(await page.getByRole('button',{name:'Send inquiry'}).count(),0);
    await mobilePage.goto(app + '/cs?tab=contact', {waitUntil:'domcontentloaded'});
    await mobilePage.getByText('Sign in with a customer or store account to send an in-app inquiry.', {exact:false}).waitFor({timeout:10000});
    console.log('PASS footer copy is honest and desktop/mobile guest inquiry never submits');
    // Fresh synthetic sessions. Every mutation intercepted by the loopback mock, never a provider/production write.
    await page.goto(app+'/_admin/orders',{waitUntil:'domcontentloaded'});
    await page.waitForURL(app+'/',{timeout:15000});
    assert.equal(unauthorizedAdminReads,0,'signed-out admin route cannot fetch protected orders');
    const owner = await browser.newContext({viewport:{width:1440,height:900}});
    await routeContext(owner,'owner');
    await owner.addInitScript(token=>localStorage.setItem('accessToken',token),fixtureToken('USER','fixture-private-owner',{memberPhone:'+820000000000',memberAddress:'Fixture private address'}));
    const ownerPage = await owner.newPage();
    await ownerPage.goto(app+'/mypage?category=myProfile',{waitUntil:'domcontentloaded'});
    await ownerPage.getByPlaceholder('Your Phone').waitFor({timeout:20000});
    await ownerPage.waitForFunction(()=>document.querySelector('input[placeholder="Your Phone"]')?.value==='+820000000000');
    assert.equal(await ownerPage.getByPlaceholder('Your address').inputValue(),'Fixture private address');
    await ownerPage.goto(app+'/product/detail?id='+id,{waitUntil:'domcontentloaded'});
    const sizeSelector=ownerPage.getByLabel('Requested ring size');
    await sizeSelector.waitFor({timeout:20000});
    assert.equal(await sizeSelector.inputValue(),'');
    await ownerPage.getByText('Size is not sent with the order request yet. Mention your requested size and confirm availability via in-app inquiry.',{exact:true}).waitFor({timeout:10000});
    await ownerPage.getByRole('button',{name:'Add to Cart',exact:true}).click();
    await ownerPage.getByText('Choose your requested ring size before adding to the cart.',{exact:true}).waitFor({timeout:10000});
    assert.deepEqual(await ownerPage.evaluate(()=>JSON.parse(localStorage.getItem('velouraCart')||'[]')),[]);
    await ownerPage.getByText('Choose your requested ring size before adding to the cart.',{exact:true}).waitFor({state:'hidden',timeout:10000});
    await sizeSelector.selectOption('10');
    await ownerPage.getByRole('button',{name:'Add to Cart',exact:true}).click();
    const selectedCart=await ownerPage.evaluate(()=>JSON.parse(localStorage.getItem('velouraCart')||'[]'));
    assert.equal(selectedCart.length,1);
    assert.equal(selectedCart[0].ringSize,'10');
    assert.equal(selectedCart[0].weight,null);
    await owner.close();
    console.log('PASS authenticated synthetic ring requires explicit size; no guessed weight or implicit cart mutation');
    console.log('PASS own profile still initializes private contact fields from authenticated claims');
    const buyer = await browser.newContext();
    await routeContext(buyer,'buyer');
    await buyer.addInitScript(({token,cart})=>{localStorage.setItem('accessToken',token);if(!localStorage.getItem('fixture-cart-initialized')){localStorage.setItem('velouraCart',JSON.stringify(cart));localStorage.setItem('fixture-cart-initialized','1');}}, {token:fixtureToken('USER'),cart:[{id,_id:id,productId:id,productTitle:'Synthetic ring',productImages:'/img/banner/header1.svg',productPrice:123456,itemQuantity:1}]});
    const buyerPage=await buyer.newPage();
    await buyerPage.goto(app+'/checkout',{waitUntil:'domcontentloaded'});
    await buyerPage.getByRole('checkbox',{name:'I understand this creates a demo order without charging me.'}).check({timeout:10000});
    await buyerPage.getByRole('button',{name:'Place demo order (no payment)'}).click();
    await buyerPage.getByText(/Unable to confirm the saved order request/).waitFor({timeout:10000});
    assert.equal(checkoutRequests.length,1);
    await buyerPage.reload({waitUntil:'domcontentloaded'});
    await buyerPage.getByText(/previous order request was not confirmed/).waitFor({timeout:10000});
    assert.equal(checkoutRequests.length,1,'reload never sends a mutation');
    await buyerPage.getByRole('button',{name:'Check My Orders'}).click();
    await buyerPage.getByText('My Orders',{exact:true}).first().waitFor({timeout:10000});
    await buyerPage.getByText('Pending request (not reserved)',{exact:true}).waitFor({timeout:10000});
    await buyerPage.goto(app+'/checkout',{waitUntil:'domcontentloaded'});
    await buyerPage.getByRole('button',{name:'Retry same saved request'}).click({timeout:10000});
    await buyerPage.getByText('Demo order recorded',{exact:true}).waitFor({timeout:15000});
    assert.deepEqual(checkoutRequests[1],checkoutRequests[0],'explicit retry retains exact key and payload');
    assert.match(checkoutRequests[0].requestId,/^[0-9a-f-]{36}$/);
    console.log('PASS checkout ambiguity survives reload; explicit retry uses exact request UUID and lines');
    await buyer.close();
    const setupBuyer = async (mode, memberId='fixture-buyer')=>{
      const ctx=await browser.newContext(); await routeContext(ctx,mode);
      await ctx.addInitScript(({token,cart})=>{if(!localStorage.getItem('accessToken'))localStorage.setItem('accessToken',token);if(!localStorage.getItem('fixture-cart-initialized')){localStorage.setItem('velouraCart',JSON.stringify(cart));localStorage.setItem('fixture-cart-initialized','1');}}, {token:fixtureToken('USER',memberId),cart:[{id,_id:id,productId:id,productTitle:'Synthetic ring',productImages:'/img/banner/header1.svg',productPrice:123456,itemQuantity:1}]});
      const p=await ctx.newPage(); await p.goto(app+'/checkout',{waitUntil:'domcontentloaded'});
      await p.getByRole('checkbox',{name:'I understand this creates a demo order without charging me.'}).check({timeout:10000});
      await p.getByRole('button',{name:'Place demo order (no payment)'}).click();
      return {ctx,p};
    };
    const rejected = await setupBuyer('buyer-abandon');
    await rejected.p.getByText(/Unable to confirm the saved order request/).waitFor({timeout:10000});
    await rejected.p.getByRole('button',{name:'Retry same saved request'}).click();
    await rejected.p.getByText(/The retry was rejected/).waitFor({timeout:10000});
    assert.equal(await rejected.p.getByRole('button',{name:'Place demo order (no payment)'}).isDisabled(),true);
    await rejected.p.getByRole('button',{name:'Cancel unresolved request',exact:true}).click();
    assert.equal(resolutionRequests.has('buyer-abandon'),false,'explicit confirmation before durable abandon');
    await rejected.p.getByRole('button',{name:'Confirm cancellation of unresolved request'}).click();
    await rejected.p.getByText(/unresolved request was cancelled/).waitFor({timeout:10000});
    assert.equal(await rejected.p.evaluate(()=>sessionStorage.getItem('veloura:pendingDemoOrder:fixture-buyer')),null);
    assert.equal(await rejected.p.getByRole('checkbox',{name:'I understand this creates a demo order without charging me.'}).isChecked(),false);
    await rejected.p.getByRole('button',{name:'Increase quantity'}).click();
    await rejected.p.getByRole('checkbox',{name:'I understand this creates a demo order without charging me.'}).check();
    await rejected.p.getByRole('button',{name:'Place demo order (no payment)'}).click();
    await rejected.p.getByText('Demo order recorded',{exact:true}).waitFor({timeout:15000});
    const retired=extraCheckoutRequests.get('buyer-abandon');
    assert.deepEqual(retired[0],retired[1]);assert.notEqual(retired[2].requestId,retired[0].requestId);assert.equal(retired[2].input[0].itemQuantity,2);
    await rejected.ctx.close();
    console.log('PASS price/stock rejection remains locked until explicit ABANDONED terminal result; updated cart gets a new key');
    const committed=await setupBuyer('buyer-committed');
    await committed.p.getByText(/Unable to confirm the saved order request/).waitFor({timeout:10000});
    await committed.p.getByRole('button',{name:'Cancel unresolved request',exact:true}).click();
    await committed.p.getByRole('button',{name:'Confirm cancellation of unresolved request'}).click();
    await committed.p.getByText('Demo order recorded',{exact:true}).waitFor({timeout:15000});
    assert.equal(extraCheckoutRequests.get('buyer-committed').length,1,'COMMITTED resolution never places a duplicate order');
    await committed.ctx.close();
    console.log('PASS COMMITTED cancellation response displays the existing receipt, no new create');
    const unknown=await setupBuyer('buyer-unknown');
    await unknown.p.getByText(/Unable to confirm the saved order request/).waitFor({timeout:10000});
    await unknown.p.getByRole('button',{name:'Retry same saved request'}).click();
    await unknown.p.getByText(/The retry was rejected/).waitFor({timeout:10000});
    await unknown.p.getByRole('button',{name:'Cancel unresolved request',exact:true}).click();
    await unknown.p.getByRole('button',{name:'Confirm cancellation of unresolved request'}).click();
    await unknown.p.getByText(/Unable to confirm cancellation/).waitFor({timeout:10000});
    assert.equal(await unknown.p.getByRole('button',{name:'Place demo order (no payment)'}).isDisabled(),true);
    assert.ok(await unknown.p.evaluate(()=>sessionStorage.getItem('veloura:pendingDemoOrder:fixture-buyer')));
    await unknown.ctx.close();
    console.log('PASS auth rejection and unknown cancellation retain exact locked key');
    const switching=await setupBuyer('buyer-switch','fixture-buyer-a');
    for(let i=0;!extraCheckoutRequests.get('buyer-switch')&&i<40;i++)await wait(50);
    assert.equal(extraCheckoutRequests.get('buyer-switch')?.length,1);
    // Use the actual Pages Router to navigate without unloading the document, preserving delayed A request.
    await switching.p.evaluate(()=>window.next.router.push('/account/join?referrer=/checkout'));
    await switching.p.getByPlaceholder('Enter Nickname').fill('fixture-buyer-b');
    await switching.p.getByPlaceholder('Enter Password').fill('fixture-only-password');
    await switching.p.getByRole('checkbox',{name:/I agree to the.*Terms/i}).check();
    await switching.p.getByRole('button',{name:'LOGIN',exact:true}).click();
    await switching.p.waitForURL(app+'/checkout',{timeout:15000});
    await switching.p.getByRole('checkbox',{name:'I understand this creates a demo order without charging me.'}).waitFor({timeout:10000});
    releaseSwitch(); for(let i=0;!switchFinished&&i<40;i++)await wait(50);
    await wait(200);
    assert.equal(await switching.p.getByText(/Unable to confirm the saved order request|The order request was rejected|The retry was rejected/).count(),0);
    assert.ok(await switching.p.evaluate(()=>sessionStorage.getItem('veloura:pendingDemoOrder:fixture-buyer-a')));
    assert.equal(await switching.p.evaluate(()=>sessionStorage.getItem('veloura:pendingDemoOrder:fixture-buyer-b')),null);
    await switching.ctx.close();
    console.log('PASS delayed A failure cannot appear in B checkout; A key remains scoped');
    const admin=await browser.newContext();
    await routeContext(admin,'admin');
    await admin.addInitScript(token=>localStorage.setItem('accessToken',token),fixtureToken('ADMIN'));
    const adminPage=await admin.newPage();
    await adminPage.goto(app+'/_admin/orders',{waitUntil:'domcontentloaded'});
    await adminPage.getByText('Order fulfillment',{exact:true}).waitFor({timeout:10000});
    await adminPage.getByRole('button',{name:'View order'}).click({timeout:10000});
    await adminPage.getByRole('button',{name:'Reserve stock and process'}).click({timeout:10000});
    assert.equal(mockWrites.filter(x=>x==='ProcessOrderByAdmin').length,0,'confirmation before mock mutation');
    await adminPage.getByRole('button',{name:'Confirm Reserve stock and process'}).click();
    await adminPage.getByRole('button',{name:'Complete fulfillment'}).waitFor({timeout:10000});
    await adminPage.getByRole('button',{name:'Complete fulfillment'}).click();
    await adminPage.getByRole('button',{name:'Confirm Complete fulfillment'}).click();
    await adminPage.getByText('Order updated: Completed. No payment was made.').waitFor({timeout:10000});
    assert.equal(mockWrites.filter(x=>x==='ProcessOrderByAdmin').length,1);
    assert.equal(mockWrites.filter(x=>x==='FinishOrderByAdmin').length,1);
    console.log('PASS synthetic admin confirmation, reserve and consume workflow');
    await admin.close();
    assert.deepEqual(mockWrites,['CreateOrder','CreateOrder','CreateOrder','CreateOrder','AbandonOrderAttempt','CreateOrder','CreateOrder','AbandonOrderAttempt','CreateOrder','CreateOrder','AbandonOrderAttempt','CreateOrder','Login','ProcessOrderByAdmin','FinishOrderByAdmin']);
    assert.equal(writes, 0, 'no ordering/auth/mutation calls');
    assert.equal(ai, 0, 'no model requests');
    assert.equal(external, 0, 'no remote browser requests');
    assert.deepEqual(malformedImageRequests,[],'no malformed legacy image requests');
    assert.ok(publicImage404s.length>0,'valid missing upload exercised');
    assert.ok(publicImage404s.every(path=>['/uploads/article/33333333-3333-4333-8333-333333333333.png','/uploads/member/55555555-5555-4555-8555-555555555555.png'].includes(path)),'only intentionally missing valid upload may return 404: '+JSON.stringify(publicImage404s));
    console.log(`All UI scenarios passed: ${calls} mocked GraphQL calls, ${mockWrites.length} intercepted fixture mutations, ${writes} unexpected writes, ${ai} AI requests, ${external} remote requests.`);
    await context.close();
    await mobile.close();
  } finally {
    await browser?.close();
    server.kill('SIGTERM');
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
