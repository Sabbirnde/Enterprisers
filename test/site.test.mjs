import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {runInNewContext} from 'node:vm';

const root = new URL('../',import.meta.url);
let server;
let url;

before(async () => {
  server = spawn(process.execPath, ['server.mjs'], {
    cwd:root, env:{...process.env, DEMO_DB:'memory', PORT:'0'},
    stdio:['ignore','pipe','inherit'], windowsHide:true
  });
  const lines = createInterface({input:server.stdout});
  for await (const line of lines) {
    if (line.startsWith('Enterprisers running at ')) {
      url = line.split(' ').at(-1);
      break;
    }
  }
  assert.ok(url,'Development server failed to start');
});
after(() => server.kill());

function post(path,data,cookie = '') {
  return fetch(url + '/api/' + path,{
    method:'POST',
    headers:{'Content-Type':'application/json', Cookie:cookie, Origin:url},
    body:JSON.stringify(data)
  });
}

test('The HTML, scripts, styles and all accompanying fonts are available',async () => {
  const html = await (await fetch(url)).text();
  assert.match(html,/lang="bn"/);
  const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]);
  assert.ok(files.includes('js/app.js'));
  const fonts = await (await fetch(url + '/css/fonts.css')).text();
  for (const [,file] of fonts.matchAll(/url\("\.\.\/(.*?)"\)/g)) files.push(file);
  for (const file of files) {
    const response = await fetch(url + '/' + file);
    assert.equal(response.status,200,file);
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
  for (const file of ['server.mjs','.data/enterprisers.sqlite']) {
    assert.equal((await fetch(url + '/' + file)).status,404);
  }
});

async function directoryViews() {
  const scripts = await Promise.all(['data','icons','shared','catalog-en','language','layout','quality','market-locations','supplier-geo','nearby','directory','discovery','browse','favourites'].map(name =>
    readFile(new URL('js/' + name + '.js',root),'utf8')));
  return runInNewContext(scripts.join('\n') + `
    let viewed = [];
    const storeList = () => {};
    ({products,hubs,getMatches,setDirectory,shopPage,productPage,searchResult,
      marketOptions,productOptions,validViewed,rememberProduct,viewedSection,queryField,englishText,uiText,
      visibleFavourites,useFavourites,writeGuestRoutes,favouritesPage,favouriteLink,supplierGeo,mapRows,mapPage})
  `,{URL});
}

test('Product and hub searches resolve to valid directory entries', async () => {
  const {products,hubs,getMatches} = await directoryViews();
  for (const [i,name] of products.entries()) assert.equal(getMatches(name)[0].route,'product/' + i);
  for (const [i,hub] of hubs.entries()) {
    assert.equal(getMatches(hub.name)[0].route,'hubs/' + i);
    hub.products.forEach(id => assert.ok(products[id]));
  }
  assert.equal(getMatches('Panjabi')[0].name,'পাঞ্জাবি');
  assert.equal(getMatches('মোবাইল')[0].name,'মোবাইল, গ্যাজেট ও অ্যাকসেসরিজ');
  assert.equal(getMatches('unlisted-item').length,0);
});

test('Bilingual names and autocomplete routes cover the complete imported directory',async () => {
  const {getMatches,englishText,uiText,queryField} = await directoryViews();
  const data = await (await fetch(url+'/api/directory')).json();
  for (const record of [...data.products,...data.markets,...data.shops,...data.categories]) {
    if (record.name) assert.doesNotMatch(englishText(record.name),/[\u0980-\u09ff]/,record.name);
  }
  for (const market of data.markets) assert.doesNotMatch(englishText(market.city),/[\u0980-\u09ff]/);
  assert.equal(englishText('পাঞ্জাবি'),'Panjabi');
  assert.equal(uiText('পাঞ্জাবি'),'পাঞ্জাবি');
  assert.equal(englishText('১টি ফলাফল'),'1 result');
  assert.equal(englishText('ঢাকা · সদরঘাট'),'Dhaka · Sadarghat');
  assert.equal(getMatches('Habib Brothers')[0].route,'shop/25');
  assert.equal(getMatches('হাবিব')[0].route,'shop/25');
  assert.equal(getMatches('Bhulta')[0].route,'hubs/15');
  assert.equal(getMatches('Panjabi',{district:'ঢাকা',market:9,product:0})[0].route,'shop/1');
  assert.equal(getMatches('Habib',{district:'ঢাকা'}).length,0);
  for (const id of ['home','directory']) {
    const markup = queryField(id);
    assert.match(markup,/role="combobox"/);
    assert.ok(markup.includes('aria-controls="'+id+'-options"'));
    assert.ok(markup.includes('id="'+id+'-options"'));
  }
});

test('Product history is ordered, deduplicated and limited to eight published products',async () => {
  const {validViewed,rememberProduct,viewedSection,setDirectory} = await directoryViews();
  assert.equal(viewedSection(),'');
  assert.deepEqual([...validViewed([0,null,0,-1,'5',5,99999])],[0,5]);
  for (const id of [8,7,6,5,4,3,2,1,0,5]) rememberProduct(id);
  const html = viewedSection();
  assert.deepEqual([...html.matchAll(/#product\/(\d+)/g)].map(m => +m[1]),[5,0,1,2,3,4,6,7]);
  assert.match(viewedSection(true),/data-clear-viewed/);
  const data = await (await fetch(url+'/api/directory')).json();
  data.products = data.products.filter(p => p.id !== 5);
  data.shops = data.shops.filter(s => !s.productIds.includes(5));
  setDirectory(data);
  assert.doesNotMatch(viewedSection(),/#product\/5"/);
});

test('Multi-term search combines district, product, market, category, phone and Bengali digits',async () => {
  const {getMatches,marketOptions,productOptions} = await directoryViews();
  const matches = getMatches('Panjabi Dhaka');
  assert.ok(matches.length > 1);
  assert.ok(matches.every(m => m.kind === 'shop' && m.district === 'ঢাকা' && m.productIds.includes(0)));
  const options = {district:'ঢাকা',market:'9',category:'0',product:'0',phone:true};
  assert.equal(getMatches('০১৭১২-৯০৭৪৪৮',options)[0].route,'shop/1');
  for (const wrong of [{district:'খুলনা'},{market:0},{category:1},{product:1}])
    assert.equal(getMatches('01712907448',{...options,...wrong}).length,0);
  assert.equal(getMatches('Habib 27943587634').length,0);
  assert.match(marketOptions('ঢাকা'),/value="9"/);
  assert.doesNotMatch(marketOptions('খুলনা'),/value="9"/);
  assert.match(productOptions('0'),/value="0"/);
  assert.doesNotMatch(productOptions('1'),/value="0"/);
  assert.equal(getMatches('',{verified:true}).length,0);
});

test('Every published listing has a detail link, a product, a map and no source citations',async () => {
  const {getMatches,setDirectory,shopPage,searchResult} = await directoryViews();
  const data = await (await fetch(url+'/api/directory')).json();
  setDirectory(data);
  const matches = getMatches('');
  assert.equal(matches.length,456);
  assert.equal(new Set(matches.map(m => m.route)).size,data.shops.length);
  for (const match of matches) {
    const shop = data.shops.find(s => s.id === match.id);
    const html = shopPage(shop.id);
    assert.ok(searchResult(match).includes('href="#shop/'+shop.id+'"'));
    assert.ok(html.includes('href="#hubs/'+shop.marketId+'"'));
    assert.ok(html.includes('href="#product/'+shop.productIds[0]+'/'));
    assert.match(html,/class="row shop-actions"/);
    assert.doesNotMatch(html,/PDF|পিডিএফ|পৃষ্ঠা|supplier-badge|undefined/i);
    if (!shop.name) assert.match(html,/নির্দিষ্ট দোকানের নাম দেওয়া নেই/);
  }
  assert.match(shopPage(-1),/পাওয়া যায়নি/);
});

test('Verification appears on named suppliers only and refreshing published data removes stale results', async () => {
  const {getMatches,setDirectory,shopPage,productPage,searchResult} = await directoryViews();
  const data = await (await fetch(url+'/api/directory')).json();
  const shop = data.shops.find(s => s.id === 25);
  shop.name = '<Example & Co>';
  shop.verified = '2024-02-29';
  data.shops.find(s => !s.name).verified = shop.verified;
  data.shops[0].verified = '2099-01-01';
  setDirectory(data);
  const verified = getMatches('',{verified:true});
  assert.equal(verified.length,1);
  assert.equal(verified[0].id,shop.id);
  for (const view of [searchResult(verified[0]),shopPage(shop.id),productPage(shop.productIds[0])]) {
    assert.match(view,/supplier-badge/);
    assert.match(view,/&lt;Example &amp; Co&gt;/);
    assert.doesNotMatch(view,/<Example/);
  }
  shop.verified = '';
  setDirectory(data);
  assert.equal(getMatches('',{verified:true}).length,0);
  assert.doesNotMatch(shopPage(shop.id),/supplier-badge/);
  data.shops = data.shops.filter(s => s.id !== shop.id);
  setDirectory(data);
  assert.equal(getMatches(shop.phone).length,0);
  assert.match(shopPage(shop.id),/পাওয়া যায়নি/);
});

test('Contact and community forms validate required fields', async () => {
  const info = {name:'Demo',contact:'০১৭০০০০০০০০',message:'Sample message'};
  assert.equal((await post('contact',{...info,topic:'1'})).status,400);
  assert.equal((await post('contact',{...info,topic:'1',place:'Demo market'})).status,201);
  assert.equal((await post('contact',{...info,topic:'0',contact:'user@example.test'})).status,201);
  assert.equal((await post('community',{...info,role:'1',product:'পাঞ্জাবি',message:''})).status,201);
  assert.equal((await post('community',{...info,role:'1',product:'পাঞ্জাবি',contact:'invalid'})).status,400);
});

test('Account creation, duplicate prevention, sign out and sign in',async () => {
  const account = {name:'Test',contact:'tester@example.test',password:'Local-test-account',consent:'on'};
  const created = await post('signup',account);
  assert.equal(created.status,200);
  const cookie = created.headers.get('set-cookie').split(';')[0];
  const session = async () => (await fetch(url + '/api/session',{headers:{Cookie:cookie}})).json();
  assert.deepEqual(await session(),{user:{name:'Test'}});
  assert.equal((await post('logout',{},cookie)).status,200);
  assert.deepEqual(await session(),{user:null});
  assert.equal((await post('signup',account)).status,409);
  assert.equal((await post('login',{...account,password:'Incorrect!'})).status,401);
  assert.equal((await post('login',account)).status,200);
});

test('Guest favourites accept only live shop and product routes and can be filtered',async () => {
  const {visibleFavourites,useFavourites,writeGuestRoutes,favouritesPage,favouriteLink,shopPage,productPage,englishText} = await directoryViews();
  const routes = ['product/0','shop/25','product/0','hubs/1',null,'shop/99999','shop/25"><img>'];
  assert.deepEqual([...visibleFavourites(routes)],['product/0','shop/25']);
  writeGuestRoutes(routes);
  useFavourites(null);
  const list = favouritesPage();
  assert.equal((list.match(/data-favourite=/g) || []).length,2);
  assert.doesNotMatch(list,/<img>|data-import-favourites/);
  assert.match(favouriteLink(),/data-saved-count[^>]*>২</);
  assert.match(list,/href="#login\/signin\/favourites"/);
  assert.match(shopPage(25),/data-favourite="shop\/25"\s+aria-pressed="true"/);
  assert.match(productPage(0),/data-favourite="product\/0"\s+aria-pressed="true"/);
  assert.doesNotMatch(favouritesPage('shops'),/data-favourite="product/);
  assert.doesNotMatch(favouritesPage('products'),/data-favourite="shop/);
  assert.equal(englishText('পছন্দের তালিকা'),'Favourites');
  useFavourites({name:'Member'},{owner:1,routes:[]});
  assert.match(favouritesPage(),/data-import-favourites/);
  assert.doesNotMatch(favouritesPage(),/data-favourite=/);
  useFavourites(null);
  assert.equal(favouritesPage(),list);
});

test('Public maps clear old source warnings after correction and fall back safely for malformed URLs',async () => {
  const {setDirectory,shopPage} = await directoryViews();
  const data = await (await fetch(url+'/api/directory')).json();
  const shop = data.shops.find(s=>s.id===195);
  setDirectory(data);
  assert.match(shopPage(195),/class="map-alert"/);
  shop.mapUrl='https://maps.google.com/?cid=128674';
  setDirectory(data);
  for (const id of [195,196]) assert.doesNotMatch(shopPage(id),/class="map-alert"/);
  assert.match(shopPage(195),/maps\.google\.com\/\?cid=128674/);
  shop.mapUrl='https://example.test/invalid-location';
  shop.guide.search='https://example.test/invalid-fallback';
  setDirectory(data);
  assert.doesNotMatch(shopPage(195),/example\.test/);
  assert.match(shopPage(195),/google\.com\/maps\/search/);
});

test('Interactive maps separate market estimates from listing pins and leave unknown positions unplaced',async ()=>{
  const {setDirectory,getMatches,mapRows,supplierGeo,mapPage,productPage,shopPage} = await directoryViews();
  const data=await (await fetch(url+'/api/directory')).json();
  setDirectory(data);
  const all=()=>mapRows(getMatches(''));
  const rows=all();
  assert.equal(rows.length,456);
  assert.equal(rows.filter(r=>r.point).length,421);
  assert.equal(rows.filter(r=>r.point && r.shop.guide.kind==='Shop / supplier').length,102);
  assert.ok(rows.some(r=>r.point && r.area));
  assert.ok(rows.some(r=>r.point && !r.area));
  assert.match(mapPage(),/id="map-filters"/);
  assert.match(shopPage(25),/class="live-map"/);
  assert.match(productPage(0),/class="live-map"/);
  const item=rows.find(r=>r.shop.id===25);
  assert.equal(item.area,true);
  assert.equal(supplierGeo.google(item.shop,item.hub),data.shops.find(s=>s.id===25).mapUrl);
  const record=data.shops.find(s=>s.id===25);
  const market=data.markets.find(m=>m.id===record.marketId);
  market.name='Renamed area';
  setDirectory(data);
  const find=()=>all().find(r=>r.shop.id===25);
  assert.equal(find().point,null);
  market.latitude=23.75;market.longitude=90.42;
  setDirectory(data);
  assert.deepEqual([...find().point],[23.75,90.42]);
  record.latitude=23.77;record.longitude=90.43;
  setDirectory(data);
  assert.equal(find().area,false);
  assert.deepEqual([...find().point],[23.77,90.43]);
  assert.equal(supplierGeo.google(find().shop,find().hub),record.mapUrl);
  record.mapUrl='';
  setDirectory(data);
  assert.equal(supplierGeo.google(find().shop,find().hub),'https://www.google.com/maps/search/?api=1&query=23.77%2C90.43');
});

test('Nearby distance, URL extraction and destination fallbacks use geographic coordinates',async ()=>{
  const {supplierGeo:geo}=await directoryViews();
  const a=[23.71,90.4], b=[23.72,90.4];
  assert.equal(geo.distance(a,a),0);
  assert.ok(Math.abs(geo.distance(a,b)-1.112)<0.001);
  assert.equal(geo.distance(a,b),geo.distance(b,a));
  assert.deepEqual([...geo.fromURL('https://maps.google.com/?q=২৩.৭১%2C৯০.৪')],a);
  assert.deepEqual([...geo.fromURL('https://www.google.com/maps/place/A/@23,90,14z/data=!3d23.72!4d90.4')],b);
  for (const value of ['https://maps.app.goo.gl/abc','https://www.google.com/maps/place/A/@23,90,14z',
    'https://maps.google.com/?q=0,0','https://example.test/?q=23,90','broken']) assert.equal(geo.fromURL(value),null);
  assert.match(geo.google({guide:{},mapQuery:'Shop & A'},{rawName:'Dhaka',rawCity:'Bangladesh'}),/maps\/search.*Shop%20%26%20A/);
});

test('Optional photos appear on shop, product and search cards without embedding file data',async () => {
  const view = await directoryViews();
  const data = await (await fetch(url+'/api/directory')).json();
  const shop = data.shops.find(s=>s.id===25);
  const product = data.products.find(p=>p.id===shop.productIds[0]);
  assert.doesNotMatch(view.shopPage(shop.id),/data-photo=/);
  shop.imageId = 92;
  product.imageId = 93;
  view.setDirectory(data);
  assert.match(view.shopPage(shop.id),/data-photo="92"/);
  assert.match(view.shopPage(shop.id),/images\/93\/thumb/);
  assert.match(view.productPage(product.id),/data-photo="93"/);
  const matches = view.getMatches(product.name);
  const productMatch = matches.find(r=>r.route==='product/'+product.id);
  const shopMatch = matches.find(r=>r.route==='shop/'+shop.id);
  assert.match(view.searchResult(productMatch),/images\/93\/thumb/);
  assert.match(view.searchResult(shopMatch),/images\/92\/thumb/);
  shop.imageId = '7" onload="bad()';
  view.setDirectory(data);
  assert.doesNotMatch(view.shopPage(shop.id),/onload|data-photo=/);
});

test('Map tile provider is configurable via env vars and reflected in CSP img-src',async () => {
  const res = await fetch(url+'/api/directory');
  assert.match(res.headers.get('content-security-policy'),/img-src 'self' data: https:\/\/tile\.openstreetmap\.org;/);
  const body = await res.json();
  assert.equal(body.tiles.url,'https://tile.openstreetmap.org/{z}/{x}/{y}.png');
  assert.equal(body.tiles.maxZoom,19);

  const customUrl = 'https://{s}.tiles.example.test/v1/{z}/{x}/{y}{r}.png';
  const child = spawn(process.execPath,['server.mjs'],{
    cwd:new URL('../',import.meta.url),
    env:{...process.env,PORT:'0',DEMO_DB:'memory',TILE_URL:customUrl,TILE_ATTRIBUTION:'Custom Tiles',TILE_SUBDOMAINS:'abcd',TILE_MAX_ZOOM:'18'},
    windowsHide:true,stdio:['ignore','pipe','pipe']
  });
  try {
    let customOrigin = '';
    for await (const line of createInterface({input:child.stdout})) {
      if (line.startsWith('Enterprisers running at ')) { customOrigin = line.split(' ').at(-1); break; }
    }
    assert.ok(customOrigin);
    const customRes = await fetch(customOrigin+'/api/directory');
    assert.match(customRes.headers.get('content-security-policy'),/img-src 'self' data: https:\/\/\*\.tiles\.example\.test;/);
    const customData = await customRes.json();
    assert.deepEqual(customData.tiles,{url:customUrl,attribution:'Custom Tiles',maxZoom:18,subdomains:'abcd'});
  } finally {
    if (child.exitCode == null && child.pid) {
      const closed = once(child,'exit');
      child.kill();
      await closed;
    }
  }

  const bad = spawn(process.execPath,['server.mjs'],{
    cwd:new URL('../',import.meta.url),
    env:{...process.env,PORT:'0',DEMO_DB:'memory',TILE_URL:'http://insecure.example.test/{z}/{x}/{y}.png'},
    windowsHide:true,stdio:['ignore','ignore','pipe']
  });
  const [code] = await once(bad,'exit');
  assert.notEqual(code,0);
});
