require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const { startNotificationSession, notificationSocketUrl } = require('../libs/notifications/session.ts');
const { guideQuestion, guideReply } = require('../libs/assistant/guide.ts');
const handler = require('../pages/api/ai/stream.ts').default;
const { orderInput, confirmedOrder, isConfirmedOrderRejection } = require('../libs/checkout/order.ts');
const { catalogState, readCatalogInput } = require('../libs/catalog/queryState.ts');

test('socket URL never carries credentials, uses only one path, HTTPS disallows cleartext', () => {
  assert.equal(notificationSocketUrl('wss://fixture.invalid/graphql', 'https:'), 'wss://fixture.invalid/ws');
  assert.equal(notificationSocketUrl('https://fixture.invalid/graphql', 'https:'), 'wss://fixture.invalid/ws');
  assert.equal(notificationSocketUrl('ws://fixture.invalid/ws', 'https:'), null);
  assert.equal(notificationSocketUrl('wss://fixture.invalid/ws?token=private', 'https:'), null);
  assert.equal(notificationSocketUrl('wss://user:pass@fixture.invalid/ws', 'https:'), null);
});
function fakeSession(t, token = 'synthetic-jwt') {
  const sockets = [], states = [], refreshes = [];
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const stop = startNotificationSession({
    url: 'wss://fixture.invalid/ws', token,
    createSocket(url) {
      const sock = { url, readyState: 1, writes: [], closeCalls: [],
        send(data) { this.writes.push(JSON.parse(data)); },
        close(code) { this.closeCalls.push(code); },
      };
      sockets.push(sock); return sock;
    },
    onState: state => states.push(state), onRefresh: () => refreshes.push(true),
    isVisible: () => true,
  });
  t.after(stop);
  return { sockets, states, refreshes, stop };
}
test('auth frame first; ignore notifications before ack; coalesce burst after ack', t => {
  const { sockets, states, refreshes } = fakeSession(t);
  const socket = sockets[0]; socket.onopen();
  assert.deepEqual(socket.writes, [{ kind: 'authenticate', token: 'synthetic-jwt' }]);
  socket.onmessage({ data: '{"kind":"notification:new"}' }); t.mock.timers.tick(1000);
  assert.equal(refreshes.length, 0);
  socket.onmessage({ data: '{"kind":"authenticated"}' });
  socket.onmessage({ data: '{"kind":"notification:new"}' });
  socket.onmessage({ data: '{"kind":"notification:new"}' });
  t.mock.timers.tick(1000);
  assert.deepEqual(states, ['connecting','live']); assert.equal(refreshes.length,1);
  t.mock.timers.tick(25000);
  assert.deepEqual(socket.writes.at(-1), { kind: 'ping' });
});
test('1008 is terminal; no retry when missing token', t => {
  const s = fakeSession(t);
  s.sockets[0].onclose({ code: 1008 }); t.mock.timers.tick(60000);
  assert.equal(s.sockets.length,1); assert.equal(s.states.at(-1),'unauthorized');
});
test('retry limit and timer cleanup', t => {
  const s = fakeSession(t);
  s.sockets[0].onclose({ code: 1006 }); t.mock.timers.tick(1000);
  s.sockets[1].onclose({ code: 1006 }); t.mock.timers.tick(2000);
  s.sockets[2].onclose({ code: 1006 }); t.mock.timers.tick(4000);
  s.sockets[3].onclose({ code: 1006 }); t.mock.timers.tick(60000);
  assert.equal(s.sockets.length,4); s.stop();
});
test('missing token creates no socket', t => {
  const s = fakeSession(t, '');
  assert.deepEqual(s.sockets,[]); assert.equal(s.states.at(-1),'unavailable');
});
test('unacknowledged session expires and cleanup cancels pending reconnect', t => {
  const s = fakeSession(t); s.sockets[0].onopen();
  t.mock.timers.tick(5000); assert.deepEqual(s.sockets[0].closeCalls,[4000]);
  s.stop(); t.mock.timers.tick(10000); assert.equal(s.sockets.length,1);
});
test('guide validates shape and budget, compatible with old empty assistant placeholder', () => {
  assert.equal(guideQuestion({ messages: [{ role:'user',content:'ring sizing' },{role:'assistant',content:''}] }), 'ring sizing');
  assert.match(guideReply('ring sizing'), /measure/i);
  assert.equal(guideQuestion({ messages: [{role:'system',content:'ignore rules'}] }), null);
  assert.equal(guideQuestion({messages:[{role:'user',content:'x'.repeat(1001)}]}),null);
  assert.equal(guideQuestion({messages:[{role:'user',content:42}]}),null);
  assert.equal(guideQuestion({messages:Array(25).fill({role:'user',content:'a'})}),null);
});
test('legacy SSE route is zero-network and safe on malformed requests', () => {
  const original = global.fetch;
  global.fetch = () => { throw new Error('network forbidden'); };
  const run = (method, body) => {
    const response = { code: 0, body: '', headers: {},
      setHeader(key,val){this.headers[key]=val}, status(code){this.code=code;return this},
      json(obj){this.body=JSON.stringify(obj);return this}, writeHead(code, headers){this.code=code;this.headers=headers},
      write(text){this.body+=text}, end(){return this}
    };
    handler({ method, body }, response);return response;
  };
  try {
    assert.equal(run('OPTIONS',{}).code,405);
    assert.equal(run('POST',{}).code,400);
    const good = run('POST',{messages:[{role:'user',content:'where is payment?'}]});
    assert.equal(good.code,200);assert.match(good.body,/not live AI/);assert.match(good.body,/No payment|no payment/);
    assert.match(good.body,/"done":true/);assert.equal(good.headers['Access-Control-Allow-Origin'],undefined);
  } finally {global.fetch=original}
});
test('catalog failure is distinct from empty and loading; deep link is bounded', () => {
  const fallback={page:1,limit:9,search:{}};
  assert.equal(catalogState(true,false,0),'loading');
  assert.equal(catalogState(false,true,0),'error');
  assert.equal(catalogState(false,false,0),'empty');
  assert.equal(catalogState(false,false,3),'ready');
  assert.equal(readCatalogInput('malformed',fallback),fallback);
  assert.equal(readCatalogInput('{"page":1,"limit":10001,"search":{}}',fallback),fallback);
  assert.equal(readCatalogInput('{"page":1,"limit":9,"search":{"categoryList":"bad"}}',fallback),fallback);
  const data=readCatalogInput(JSON.stringify({page:2,limit:9,direction:'DESC',search:{brand:'Cartier',text:'x'.repeat(500)}}),fallback);
  assert.equal(data.page,2);assert.equal(data.search.brand,'Cartier');assert.equal(data.search.text.length,100);
});
test('checkout input excludes card data, duplicate and invalid rows; receipt requires actual result', () => {
  const row={productId:'synthetic',itemQuantity:2,productPrice:123,cardNumber:'not-a-real-number'};
  assert.deepEqual(orderInput([row]),[{productId:'synthetic',itemQuantity:2,itemPrice:123}]);
  assert.equal(orderInput([row,row]),null);assert.equal(orderInput([{...row,itemQuantity:100}]),null);
  assert.equal(orderInput(Array.from({length:51},(_,i)=>({...row,productId:String(i)}))),null);
  assert.ok(orderInput([{...row,itemQuantity:99,productPrice:0}]));assert.equal(orderInput([{...row,itemQuantity:0}]),null);
  assert.equal(confirmedOrder({}),null);assert.equal(confirmedOrder({_id:'x',orderTotal:'123'}),null);
  assert.deepEqual(confirmedOrder({_id:'test-order',orderTotal:246}),{orderId:'test-order',total:246});
});
test('public query documents omit accessToken; no public provider key or card field', () => {
  for (const f of ['apollo/user/query.ts','apollo/admin/query.ts']) assert.doesNotMatch(fs.readFileSync(f,'utf8'),/\baccessToken\b/);
  assert.doesNotMatch(fs.readFileSync('pages/api/ai/stream.ts','utf8'),/OPENAI_API_KEY|fetch\(/);
  assert.doesNotMatch(fs.readFileSync('pages/checkout/index.tsx','utf8'),/cardNumber|cardCvv|cardExpiry/);
});

test('only known explicit pre-write checkout errors permit manual retry', () => {
  const rejection = { extensions: { code: 'BAD_REQUEST' }, message: 'private stock detail' };
  assert.equal(isConfirmedOrderRejection({ graphQLErrors: [rejection] }), true);
  assert.equal(isConfirmedOrderRejection({ graphQLErrors: [{code:'FORBIDDEN'}] }), true);
  assert.equal(isConfirmedOrderRejection({ networkError:{statusCode:400,result:{errors:[rejection]}} }), true);
  assert.equal(isConfirmedOrderRejection({ networkError:{statusCode:500,result:{errors:[rejection]}} }), false);
  assert.equal(isConfirmedOrderRejection({ networkError:new Error('timeout') }), false);
  assert.equal(isConfirmedOrderRejection({ graphQLErrors:[rejection,{extensions:{code:'INTERNAL_SERVER_ERROR'}}] }), false);
  assert.equal(isConfirmedOrderRejection(new Error('unknown result')), false);
});

test('catalog image URLs preserve backend media and local fallback, reject unsafe protocols', () => {
  const { resolveImageUrl, REACT_APP_API_URL } = require('../libs/config.ts');
  const base = REACT_APP_API_URL.replace(/\/+$/, '');
  assert.equal(resolveImageUrl('/img/products/fixture.jpeg'), base + '/img/products/fixture.jpeg');
  assert.equal(resolveImageUrl('/uploads/product/fixture.jpeg'), base + '/uploads/product/fixture.jpeg');
  assert.equal(resolveImageUrl('uploads/product/fixture.jpeg'), base + '/uploads/product/fixture.jpeg');
  assert.equal(resolveImageUrl('/img/banner/header1.svg'), '/img/banner/header1.svg');
  assert.equal(resolveImageUrl('https://localhost:3004/uploads/fixture.jpeg'), base + '/uploads/fixture.jpeg');
  assert.equal(resolveImageUrl('//example.invalid/fixture.jpeg', '/fallback'), '/fallback');
  assert.equal(resolveImageUrl('javascript:alert(1)', '/fallback'), '/fallback');
});

test('checkout attempt is persisted before submission, scoped by member and frozen across reload', () => {
  const { beginAttempt, readAttempt, clearAttempt, sameCart } = require('../libs/checkout/attempt.ts');
  const values = new Map();
  const storage = { getItem:key=>values.get(key)??null, setItem:(key,value)=>values.set(key,value), removeItem:key=>values.delete(key) };
  const id = '00000000-0000-4000-8000-000000000001';
  const rows = [{productId:'p1',itemQuantity:2,itemPrice:10},{productId:'p2',itemQuantity:1,itemPrice:5}];
  const attempt = beginAttempt(storage,'buyer-a',rows,()=>id);
  assert.deepEqual(readAttempt(storage,'buyer-a'),attempt);
  assert.equal(readAttempt(storage,'buyer-b'),null);
  assert.throws(()=>beginAttempt(storage,'buyer-a',rows,()=>id));
  assert.equal(sameCart(rows,[...rows].reverse()),true);
  assert.equal(sameCart(rows,[{...rows[0],itemQuantity:3},rows[1]]),false);
  clearAttempt(storage,'buyer-a','wrong'); assert.deepEqual(readAttempt(storage,'buyer-a'),attempt);
  clearAttempt(storage,'buyer-a',id); assert.equal(readAttempt(storage,'buyer-a'),null);
  assert.throws(()=>beginAttempt({...storage,setItem(){throw Error('storage blocked')}},'buyer-a',rows,()=>id));
  assert.throws(()=>beginAttempt(storage,'buyer-a',rows,()=> 'not-uuid'));
});

test('admin fulfillment actions reflect actual reservation state, never imply payment', () => {
  const { allowedFulfillmentActions, fulfillmentLabel } = require('../libs/checkout/fulfillment.ts');
  const row = {_id:'test',orderStatus:'PAUSE',inventoryState:'NONE'};
  assert.deepEqual(allowedFulfillmentActions(row),['process','cancel']);
  assert.deepEqual(allowedFulfillmentActions({...row,orderStatus:'PROCESS',inventoryState:'RESERVED'}),['finish','cancel']);
  assert.deepEqual(allowedFulfillmentActions({...row,orderStatus:'PROCESS',inventoryState:null}),['cancel']);
  assert.match(fulfillmentLabel({...row,orderStatus:'PROCESS',inventoryState:null}),/unverified/);
  for(const state of ['FINISH','CANCEL','DELETE'])assert.deepEqual(allowedFulfillmentActions({...row,orderStatus:state}),[]);
  assert.doesNotMatch(fulfillmentLabel(row),/paid/i);
});

test('available stock is never invented and cart additions respect actual available units and 99 cap',()=>{
 const {availableStock,canAddToCart}=require('../libs/checkout/fulfillment.ts');
 assert.equal(availableStock({productStatus:'AVAILABLE',productStock:0}),0);
 assert.equal(availableStock({productStatus:'SOLD',productStock:20}),0);
 assert.equal(availableStock({productStatus:'AVAILABLE',productStock:1.5}),0);
 assert.equal(canAddToCart({productStatus:'AVAILABLE',productStock:1},1,1),false);
 assert.equal(canAddToCart({productStatus:'AVAILABLE',productStock:200},99,1),false);
 assert.equal(canAddToCart({productStatus:'AVAILABLE',productStock:2},1,1),true);
});

test('only durable arbitration states permit unlocking an ambiguous attempt', () => {
  const {confirmedAttemptResolution,currentCheckoutSession}=require('../libs/checkout/order.ts');
  assert.deepEqual(confirmedAttemptResolution({status:'ABANDONED',order:null}),{status:'ABANDONED'});
  assert.deepEqual(confirmedAttemptResolution({status:'COMMITTED',order:{_id:'fixture',orderTotal:0}}),{status:'COMMITTED',receipt:{orderId:'fixture',total:0}});
  for(const malformed of [null,{}, {status:'ABANDONED'}, {status:'ABANDONED',order:{_id:'fixture',orderTotal:0}}, {status:'COMMITTED',order:null}, {status:'COMMITTED',order:{_id:'fixture',orderTotal:'0'}},{status:'UNKNOWN',order:null}]) assert.equal(confirmedAttemptResolution(malformed),null);
  assert.equal(currentCheckoutSession('a',true,{_id:'b',memberType:'USER'}),false);
  assert.equal(currentCheckoutSession('a',false,{_id:'a',memberType:'USER'}),false);
  assert.equal(currentCheckoutSession('a',true,{_id:'a',memberType:'ADMIN'}),false);
  assert.equal(currentCheckoutSession('a',true,{_id:'a',memberType:'USER'}),true);
});

test('seller must enter stock explicitly; zero is valid but empty/fractional/overflow are not',()=>{
 const {validAvailableStockInput}=require('../libs/checkout/fulfillment.ts');
 assert.equal(validAvailableStockInput(0),true);assert.equal(validAvailableStockInput(15),true);
 for(const bad of [undefined,null,'', '0', -1,1.5,Infinity,NaN,2147483648])assert.equal(validAvailableStockInput(bad),false);
});

test('unverified seed images and untrusted URLs become a clearly labeled local placeholder; uploads are preserved', () => {
  const { resolveProductPhoto, PRODUCT_PHOTO_PLACEHOLDER, REACT_APP_API_URL } = require('../libs/config.ts');
  const base = REACT_APP_API_URL.replace(/\/+$/, '');
  for (const value of [null, '', '/img/products/pearl-with-chain.jpg', 'img/products/brand.jpg', base + '/img/products/mismatched.jpg', '/img/banner/header1.svg', 'https://external.invalid/uploads/brand.jpg', 'javascript:alert(1)']) {
    assert.equal(resolveProductPhoto(value), PRODUCT_PHOTO_PLACEHOLDER);
  }
  assert.equal(resolveProductPhoto('/uploads/product/44444444-4444-4444-8444-444444444444.jpg'), base + '/uploads/product/44444444-4444-4444-8444-444444444444.jpg');
  assert.equal(resolveProductPhoto(base + '/uploads/product/44444444-4444-4444-8444-444444444444.jpg'), base + '/uploads/product/44444444-4444-4444-8444-444444444444.jpg');
  assert.equal(resolveProductPhoto(PRODUCT_PHOTO_PLACEHOLDER), PRODUCT_PHOTO_PLACEHOLDER);
  assert.match(fs.readFileSync('public' + PRODUCT_PHOTO_PLACEHOLDER, 'utf8'), /Photo not available/);
});
test('public member queries do not select direct contact details', () => {
  const publicQueries = fs.readFileSync('apollo/user/query.ts','utf8');
  assert.doesNotMatch(publicQueries, /\bmemberPhone\b|\bmemberAddress\b/);
  assert.match(fs.readFileSync('libs/components/mypage/MyProfile.tsx','utf8'), /memberPhone/);
});

test('listing flags are shown independently of photo availability, with unverified non-rating labels', () => {
  const { listingOptions } = require('../libs/catalog/listingPresentation.ts');
  assert.deepEqual(listingOptions({productLimited:false,productBarter:false}),[]);
  assert.deepEqual(listingOptions({}),[]);
  assert.deepEqual(listingOptions({productLimited:true,productBarter:true}),['Listing marked limited (unverified)','Barter listed (unverified)']);
  assert.deepEqual(listingOptions({productLimited:true,productBarter:false}),['Listing marked limited (unverified)']);
});
test('owner profile initializes editable private fields from own JWT claims and authenticated mutation documents', () => {
  const auth = fs.readFileSync('libs/auth/index.ts','utf8');
  const profile = fs.readFileSync('libs/components/mypage/MyProfile.tsx','utf8');
  const privateMutations = fs.readFileSync('apollo/user/mutation.ts','utf8');
  const adminQueries = fs.readFileSync('apollo/admin/query.ts','utf8');
  assert.match(auth,/memberPhone: claims.memberPhone/);
  assert.match(auth,/memberAddress: claims.memberAddress/);
  assert.match(profile,/memberPhone: user.memberPhone/);
  assert.match(profile,/memberAddress: user.memberAddress/);
  for(const source of [privateMutations,adminQueries]) {
    assert.match(source,/\bmemberPhone\b/);
    assert.match(source,/\bmemberAddress\b/);
  }
});

test('unavailable images are described accurately and a failed upload falls back locally', () => {
  const { productPhotoError, productPhotoAlt, PRODUCT_PHOTO_PLACEHOLDER } = require('../libs/config.ts');
  assert.equal(productPhotoAlt('Fixture ring','/img/products/mismatched.jpg'),'Photo not available for Fixture ring');
  assert.equal(productPhotoAlt('Fixture ring','/uploads/product/44444444-4444-4444-8444-444444444444.jpg'),'Fixture ring (listing photo)');
  const image={src:'/uploads/product/55555555-5555-4555-8555-555555555555.jpg',alt:'Fixture ring',getAttribute(){return this.src}};
  productPhotoError({currentTarget:image},'Fixture ring');
  assert.equal(image.src,PRODUCT_PHOTO_PLACEHOLDER);
  assert.equal(image.alt,'Photo not available for Fixture ring');
  productPhotoError({currentTarget:image},'Fixture ring'); // no fallback loop
  assert.equal(image.src,PRODUCT_PHOTO_PLACEHOLDER);
});

test('ring requests require an explicit valid size rather than an invented default', () => {
  const { isRingListing, requestedRingSize } = require('../libs/catalog/listingPresentation.ts');
  assert.equal(isRingListing('RING'),true);
  assert.equal(isRingListing('WEDDING_RING'),true);
  assert.equal(isRingListing('NECKLACE'),false);
  for(const value of ['', '0', '25', '2.5', ' 10', 'NaN']) assert.equal(requestedRingSize(value),null);
  assert.equal(requestedRingSize('10'),10);
});

test('public media resolver only permits real backend upload paths and never malformed, remote or cross-kind data', () => {
  const { resolvePublicUpload, resolvePublicMedia, resolveProductPhoto, PUBLIC_MEDIA_PLACEHOLDER, PRODUCT_PHOTO_PLACEHOLDER, REACT_APP_API_URL } = require('../libs/config.ts');
  const base = new URL(REACT_APP_API_URL).origin;
  for(const raw of [undefined,null,'','/uploads/member/unknown.png','undefined/https://external.invalid/p.png','https:/external.invalid/p.png','https://external.invalid/uploads/member/11111111-1111-4111-8111-111111111111.png','//external.invalid/uploads/member/11111111-1111-4111-8111-111111111111.png','/undefined/img/products/cartier.jpg','/img/products/cartier.jpg','/img/banner/header1.svg','/uploads/member/../secret.png','/uploads/member/%2e%2e/secret.png','/uploads/MEMBER/photo.png','/uploads/member/11111111-1111-4111-8111-111111111111.png?token=fixture','/uploads/member/photo.php','/uploads/unknown/photo.png','javascript:alert(1)','data:image/png;base64,abc','/uploads/member/x\\photo.png',base+'/uploads/member/11111111-1111-4111-8111-111111111111.png#x',base+'.external.invalid/uploads/member/11111111-1111-4111-8111-111111111111.png']) {
    assert.equal(resolvePublicMedia(raw),PUBLIC_MEDIA_PLACEHOLDER, 'unsafe or unknown image must not be requested');
  }
  assert.equal(resolvePublicMedia('uploads/member/11111111-1111-4111-8111-111111111111.png','member'),base+'/uploads/member/11111111-1111-4111-8111-111111111111.png');
  assert.equal(resolvePublicMedia(base+'/uploads/article/22222222-2222-4222-8222-222222222222.webp','article'),base+'/uploads/article/22222222-2222-4222-8222-222222222222.webp');
  assert.equal(resolvePublicMedia('/uploads/member/11111111-1111-4111-8111-111111111111.JPEG','member'),base+'/uploads/member/11111111-1111-4111-8111-111111111111.JPEG');
  assert.equal(resolvePublicMedia('/uploads/article/22222222-2222-4222-8222-222222222222.jpeg','member'),PUBLIC_MEDIA_PLACEHOLDER);
  assert.equal(resolveProductPhoto('/uploads/member/11111111-1111-4111-8111-111111111111.jpg'),PRODUCT_PHOTO_PLACEHOLDER);
  assert.equal(resolveProductPhoto('/uploads/product/44444444-4444-4444-8444-444444444444.jpg'),base+'/uploads/product/44444444-4444-4444-8444-444444444444.jpg');
  assert.match(fs.readFileSync('public'+PUBLIC_MEDIA_PLACEHOLDER,'utf8'),/Image not available/);
});
test('public media resolution remains safe when both API env overrides are absent', () => {
  const { execFileSync } = require('node:child_process');
  const output=execFileSync(process.execPath,['-e', "require('./tests/register-typescript.cjs'); const c=require('./libs/config.ts'); process.stdout.write(JSON.stringify([c.resolvePublicMedia('/uploads/member/11111111-1111-4111-8111-111111111111.png','member'),c.resolvePublicMedia('https://external.invalid/uploads/member/11111111-1111-4111-8111-111111111111.png','member')]))"], {env:{...process.env,REACT_APP_API_URL:'',NEXT_PUBLIC_API_URL:'',NODE_ENV:'production'},encoding:'utf8'});
  assert.deepEqual(JSON.parse(output),['https://veloura-api-rpx7.onrender.com/uploads/member/11111111-1111-4111-8111-111111111111.png','/img/media-unavailable.svg']);
  const invalid=execFileSync(process.execPath,['-e', "require('./tests/register-typescript.cjs'); const c=require('./libs/config.ts'); process.stdout.write(c.resolvePublicMedia('/uploads/member/11111111-1111-4111-8111-111111111111.png','member'))"], {env:{...process.env,REACT_APP_API_URL:'undefined',NEXT_PUBLIC_API_URL:'',NODE_ENV:'production'},encoding:'utf8'});
  assert.equal(invalid,'/img/media-unavailable.svg');
});
test('failed public image falls back only once; valid and invalid image descriptions remain honest', () => {
  const { publicMediaError, publicMediaAlt, PUBLIC_MEDIA_PLACEHOLDER }=require('../libs/config.ts');
  const image={_src:'/uploads/member/33333333-3333-4333-8333-333333333333.png',alt:'Synthetic store',assignments:0,getAttribute(){return this._src},set src(v){this.assignments++;this._src=v},get src(){return this._src},removeAttribute(){}};
  publicMediaError({currentTarget:image},'Synthetic store');
  publicMediaError({currentTarget:image},'Synthetic store');
  assert.equal(image.src,PUBLIC_MEDIA_PLACEHOLDER);
  assert.equal(image.assignments,1);
  assert.equal(image.alt,'Image not available for Synthetic store');
  assert.equal(publicMediaAlt('Synthetic store','https://example.invalid/image.jpg','member'),'Image not available for Synthetic store');
  assert.equal(publicMediaAlt('Synthetic store','/uploads/member/11111111-1111-4111-8111-111111111111.png','member'),'Synthetic store (uploaded image)');
});

test('public store card markup uses both truthful alt and one-shot failed-load handler', () => {
  for(const [file,count] of [['libs/components/homepage/TopStoreCard.tsx',2],['libs/components/common/StoreCard.tsx',1]]) {
    const source=fs.readFileSync(file,'utf8');
    assert.equal((source.match(/alt=\{publicMediaAlt\(store.memberNick, store.memberImage/g)||[]).length,count);
    assert.equal((source.match(/onError=\{e => publicMediaError\(e, store.memberNick\)\}/g)||[]).length,count);
  }
});
