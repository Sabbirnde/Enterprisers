import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {request as httpRequest} from 'node:http';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import listingQuality from '../js/quality.js';
import listingDuplicates from '../js/duplicates.js';
import {directory,openDatabase} from '../database.mjs';
import {createBackup} from '../backup.mjs';

const data = await mkdtemp(join(tmpdir(),'enterprisers-'));
const file = join(data,'enterprisers.sqlite');
const tokenFile = join(data,'admin-setup.txt');
let processHandle,origin,session;

async function launch() {
  processHandle = spawn(process.execPath,['server.mjs'],{
    cwd:new URL('../',import.meta.url),
    env:{...process.env,PORT:'0',DEMO_DB:'',ENTERPRISERS_DATA:data},
    windowsHide:true,stdio:['ignore','pipe','inherit']
  });
  for await (const line of createInterface({input:processHandle.stdout})) {
    if (line.startsWith('Enterprisers running at ')) {
      origin = line.split(' ').at(-1);
      return;
    }
  }
  assert.fail('Server failed to start');
}
async function stop() {
  if (processHandle?.exitCode == null && processHandle?.pid) {
    const closed = once(processHandle,'exit');
    processHandle.kill();
    await closed;
  }
}
async function call(path,method='GET',body,cookie=session,status=200) {
  const headers = {Cookie:cookie || '',Origin:origin,'Content-Type':'application/json'};
  const response = await fetch(origin+'/api/'+path,{method,headers,body:JSON.stringify(body)});
  const result = await response.json();
  assert.equal(response.status,status,method+' '+path+' '+(result.error || ''));
  return {...result,cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
const create = async (table,body) => (await call('admin/'+table,'POST',body)).id;
const adminAccount = {name:'Manager',contact:'admin@example.test',password:'test-password-123'};

before(async () => {
  await launch();
  const code = await readFile(tokenFile,'utf8');
  await call('setup','POST',{...adminAccount,code:'incorrect'},'',403);
  const setup = await call('setup','POST',{...adminAccount,code});
  assert.equal(setup.user.admin,true);
  session = setup.cookie;
  await call('setup','POST',{...adminAccount,code},'',403);
  await assert.rejects(readFile(tokenFile),{code:'ENOENT'});
});
after(async () => {
  await stop();
  await rm(data,{recursive:true,force:true});
});

test('Migration preserves earlier accounts and form records and only seeds once',() => {
  const oldFile = join(data,'legacy.sqlite');
  const prior = new DatabaseSync(oldFile);
  prior.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,contact TEXT,salt BLOB,password_hash BLOB);
    INSERT INTO users VALUES(1,'Old user','old@example.test',X'01',X'01');
    CREATE TABLE submissions(id INTEGER PRIMARY KEY,kind TEXT,name TEXT,contact TEXT,subject INTEGER,detail TEXT,message TEXT,created TEXT);
    INSERT INTO submissions VALUES(1,'contact','Sender','test@example.test',0,'','Hello',CURRENT_TIMESTAMP);`);
  prior.close();
  const db = openDatabase(oldFile);
  assert.equal(db.prepare('SELECT role FROM users').get().role,'member');
  assert.equal(db.prepare('SELECT status FROM submissions').get().status,'new');
  assert.equal(directory(db).products.length,149);
  db.close();
  const reopened = openDatabase(oldFile);
  assert.equal(directory(reopened).shops.length,456);
  reopened.close();
});

test('Admin data is private and access changes invalidate sessions',async () => {
  await call('admin','GET',undefined,'',403);
  const member = {name:'Reader',contact:'reader@example.test',password:'test-password-123',consent:'on',role:'admin'};
  const signup = await call('signup','POST',member,'');
  assert.equal(signup.user.admin,undefined);
  await call('admin/categories','POST',{name:'Invalid',published:true},signup.cookie,403);
  const dashboard = await call('admin');
  assert.ok(dashboard.users.every(u => !('password_hash' in u) && !('salt' in u)));
  const id = dashboard.users.find(u => u.contact === member.contact).id;
  const update = {name:'New reader',role:'member',active:false};
  await call('admin/users/'+dashboard.adminId,'PUT',update,session,409);
  await call('admin/users/'+id,'PUT',update);
  assert.equal((await call('session','GET',undefined,signup.cookie)).user,null);
  await call('login','POST',member,'',403);
  await call('admin/users/'+id,'PUT',{...update,active:true,role:'admin'});
  const promoted = await call('admin-login','POST',member,'');
  await call('admin','GET',undefined,promoted.cookie);
  await call('admin/users/'+id,'PUT',{...update,active:true});
  await call('admin','GET',undefined,promoted.cookie,403);
});

test('Directory CRUD preserves relationships and respects publication at every level',async () => {
  const category = {name:'Test category',published:true};
  const categoryId = await create('categories',category);
  const product = {name:'Test product',categoryId,published:true,featured:true};
  const productId = await create('products',product);
  const market = {name:'Test market',city:'Dhaka',productIds:[productId],published:true};
  const marketId = await create('markets',market);
  const shop = {name:'Test shop',phone:'০১৭০০০০০০০০',marketId,productIds:[productId,0],published:true};
  const shopId = await create('shops',shop);
  const byId = (table,id) => call('directory').then(d => d[table].find(r => r.id === id));
  assert.equal((await byId('shops',shopId)).phone,'01700000000');
  await call('admin/categories/'+categoryId,'PUT',{...category,published:false});
  assert.equal(await byId('products',productId),undefined);
  assert.deepEqual((await byId('shops',shopId)).productIds,[0]);
  await call('admin/categories/'+categoryId,'PUT',category);
  await call('admin/markets/'+marketId,'PUT',{...market,published:false});
  assert.equal(await byId('shops',shopId),undefined);
  await call('admin/markets/'+marketId,'PUT',market);
  await call('admin/shops/'+shopId,'PUT',{...shop,productIds:[productId,999999]},session,409);
  assert.equal((await byId('shops',shopId)).productIds.length,2);
  await call('admin/shops/'+shopId,'PUT',{...shop,mapUrl:'https://example.com/location'},session,400);
  await call('admin/shops/'+shopId,'PUT',{...shop,name:'Renamed',productIds:[productId]});
  assert.equal((await byId('shops',shopId)).name,'Renamed');
  await call('admin/products/'+productId,'PUT',{...product,published:false});
  assert.equal(await byId('shops',shopId),undefined);
  for (const path of ['categories/'+categoryId,'products/'+productId,'markets/'+marketId])
    await call('admin/'+path,'DELETE',{},session,409);
  for (const path of ['shops/'+shopId,'products/'+productId,'markets/'+marketId,'categories/'+categoryId])
    await call('admin/'+path,'DELETE',{});
  assert.equal(await byId('categories',categoryId),undefined);
  assert.equal((await byId('products',0)).name,'পাঞ্জাবি');
});

test('Only admins can grant and revoke a dated supplier badge on a named listing',async () => {
  const {shops} = await call('directory');
  const shop = shops.find(s => s.id === 25);
  const unnamed = shops.find(s => !s.name);
  const path = 'admin/shops/'+shop.id;
  const today = new Date(Date.now()+6*3600000).toISOString().slice(0,10);
  const tomorrow = new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
  const approved = {...shop,verified:today};
  const read = async () => (await call('directory')).shops.find(s => s.id === shop.id).verified;
  await call(path,'PUT',approved,'',403);
  await call('admin/shops/'+unnamed.id,'PUT',{...unnamed,verified:today},session,400);
  for (const verified of [tomorrow,'2023-02-29','invalid']) {
    await call(path,'PUT',{...shop,verified},session,400);
  }
  assert.equal(await read(),'');
  await call(path,'PUT',approved);
  assert.equal(await read(),today);
  await call(path,'PUT',shop);
  assert.equal(await read(),'');
});

test('Application and contact review have separate workflows and private notes',async () => {
  const common = {name:'Demo user',contact:'01700000000',message:'Example request'};
  await call('contact','POST',{...common,topic:'0'},'',201);
  await call('community','POST',{...common,role:'1',product:'Fabric'},'',201);
  for (const row of (await call('admin')).submissions) {
    const endpoint = 'admin/submissions/'+row.id;
    const status = row.kind==='contact' ? 'resolved' : 'approved';
    await call(endpoint,'PUT',{status:row.kind==='contact' ? 'approved' : 'resolved'},session,400);
    await call(endpoint,'PUT',{status,notes:'Private review'});
    const saved = (await call('admin')).submissions.find(r => r.id === row.id);
    assert.equal(saved.status,status);
    assert.equal(saved.notes,'Private review');
  }
  const publicData = await call('directory');
  assert.equal(publicData.submissions,undefined);
  assert.equal(publicData.users,undefined);
});

test('Settings, catalog and admin account persist across restart',async () => {
  const settings = (await call('directory')).settings;
  settings.siteName = 'Demo directory';
  await call('admin/settings','PUT',settings);
  assert.equal((await call('directory')).settings.siteName,settings.siteName);
  const id = await create('categories',{name:'Saved category',published:true});
  await stop();
  await launch();
  assert.equal((await call('setup')).available,false);
  await call('admin','GET',undefined,'',403);
  await call('admin','GET',undefined,session,200);
  session = (await call('admin-login','POST',adminAccount,'')).cookie;
  const saved = await call('admin');
  assert.ok(saved.categories.some(c=>c.id===id));
  assert.equal(saved.settings.siteName,settings.siteName);
  assert.equal(saved.submissions.length,2);
});

test('Duplicate detection normalizes names, Bengali digits, local phone formats and map parameters',() => {
  const base = {id:0,name:'হাবিব ব্রাদার্স',marketId:0,phone:'০১৭৫৫-৫৬৯৪৩১',address:'১২ বাংলা রোড',
    productIds:[0],mapUrl:'https://maps.google.com/?cid=12345&entry=gps'};
  const other = {...base,id:1,name:'HABIB  Brothers.',phone:'+880 17555 69431',address:'12 বাংলা রোড',
    mapUrl:'https://www.google.com/maps?hl=en&cid=12345'};
  const [match] = listingDuplicates.scan([base,other]);
  assert.deepEqual(match.reasons,['name','phone','area','address','map','product']);
  assert.equal(match.level,'likely');
  assert.equal(listingDuplicates.scan([base,{...other,id:0}]).length,0);
  const additional = {...other,phone:'',guide:{alt:'008801755569431'},marketId:8,name:'Example',mapUrl:''};
  assert.equal(listingDuplicates.scan([base,additional])[0].level,'possible');
  const misspelling = {...other,phone:'',name:'Habib Brothars'};
  assert.ok(listingDuplicates.scan([base,misspelling])[0].reasons.includes('similar'));
  const different = {...other,phone:'',name:'Another shop'};
  assert.deepEqual(listingDuplicates.scan([base,different]),[]);
  assert.deepEqual(listingDuplicates.scan([{...base,name:'',address:'',phone:''},{...other,name:'',address:'',phone:''}]),[]);
  assert.deepEqual(listingDuplicates.scan([base,{...other,marketId:2,mapUrl:'',phone:''}]),[]);
  const group = {...base,guide:{kind:'Market / building'},phone:''};
  assert.equal(listingDuplicates.scan([group,{...group,id:1,productIds:[5]}])[0].level,'location');
  const short = 'https://maps.app.goo.gl/';
  const branches = listingDuplicates.scan([{...base,mapUrl:short+'ABC'},{...other,mapUrl:short+'abc'}]);
  assert.ok(!branches[0].reasons.includes('map'));
});

test('Duplicate reviews are private, reversible, persistent and invalidated by material edits',async () => {
  const shop = {name:'Example Outlet',marketId:0,productIds:[0],phone:'01700000123',published:true};
  const left = await create('shops',shop);
  const right = await create('shops',{...shop,published:false});
  const endpoint = 'admin/duplicates';
  const decision = {left,right,distinct:true};
  const pair = async () => (await call('admin')).duplicates.find(p => p.left === left && p.right === right);
  assert.equal((await pair()).level,'likely');
  assert.equal((await pair()).distinct,false);
  assert.equal((await call('directory')).duplicates,undefined);
  await call(endpoint,'POST',decision,'',403);
  await call(endpoint,'POST',{...decision,left:right},session,400);
  await call(endpoint,'POST',{...decision,right:right+12345},session,409);
  await call(endpoint,'POST',decision);
  await stop();
  await launch();
  session = (await call('admin-login','POST',adminAccount,'')).cookie;
  assert.equal((await pair()).distinct,true);
  await call('admin/shops/'+right,'PUT',{...shop,note:'Different floor'});
  assert.equal((await pair()).distinct,true);
  await call(endpoint,'POST',{...decision,distinct:false});
  assert.equal((await pair()).distinct,false);
  await call(endpoint,'POST',decision);
  await call('admin/shops/'+right,'PUT',{...shop,phone:'01700000124'});
  assert.equal((await pair()).distinct,false);
  await call(endpoint,'POST',decision);
  await call('admin/shops/'+right,'DELETE',{});
  assert.equal(await pair(),undefined);
  await call('admin/shops/'+left,'DELETE',{});
});

test('Favourites are private, idempotent and persistent across sign-ins and server restarts', async () => {
  const account = {name:'Buyer',contact:'buyer@example.test',password:'test-password-123',consent:'on'};
  const initial = ['shop/1','product/1','product/0'];
  const update = {routes:[...initial,'shop/1'],saved:true};
  const read = async cookie => (await call('favourites','GET',undefined,cookie)).routes;
  await call('favourites','GET',undefined,'',401);
  await call('favourites','POST',update,'',401);
  const buyer = (await call('signup','POST',account,'')).cookie;
  const other = (await call('signup','POST',{...account,contact:'other@example.test'},'')).cookie;
  const {owner,routes} = await call('favourites','POST',update,buyer);
  assert.deepEqual(routes,initial);
  assert.deepEqual((await call('favourites','POST',update,buyer)).routes,initial);
  assert.deepEqual(await read(other),[]);
  await call('favourites','POST',{owner,routes:['shop/1'],saved:false},other,409);
  assert.deepEqual(await read(buyer),initial);
  assert.equal((await call('directory')).favourites,undefined);
  for (const invalid of [{routes:[],saved:true},{routes:['product/1'],saved:'false'},
    {routes:['hubs/1','shop/25'],saved:true},{routes:[null],saved:true},{routes:['shop/01'],saved:true}])
    await call('favourites','POST',invalid,buyer,400);
  await call('favourites','POST',{routes:['shop/999999','shop/25'],saved:true},buyer,404);
  assert.deepEqual(await read(buyer),initial);
  const remove = {routes:['product/1'],saved:false};
  for (let i=0;i<2;i++)
    assert.deepEqual((await call('favourites','POST',remove,buyer)).routes,['shop/1','product/0']);
  await call('logout','POST',{},buyer);
  await call('favourites','GET',undefined,buyer,401);
  await stop();
  await launch();
  session = (await call('admin-login','POST',adminAccount,'')).cookie;
  const again = (await call('login','POST',account,'')).cookie;
  assert.deepEqual(await read(again),['shop/1','product/0']);
});

test('Unpublished favourites return after republishing and deleted shops leave no saved links',async () => {
  const shop = {name:'Saved outlet',marketId:0,productIds:[0],published:true};
  const id = await create('shops',shop);
  const route = 'shop/'+id;
  const add = {routes:[route],saved:true};
  assert.deepEqual((await call('favourites','POST',add)).routes,[route]);
  await call('admin/shops/'+id,'PUT',{...shop,published:false});
  assert.deepEqual((await call('favourites')).routes,[]);
  await call('favourites','POST',add,session,404);
  await call('admin/shops/'+id,'PUT',shop);
  assert.deepEqual((await call('favourites')).routes,[route]);
  await call('admin/shops/'+id,'DELETE',{});
  assert.deepEqual((await call('favourites')).routes,[]);
  const check = new DatabaseSync(file,{readOnly:true});
  try {
    assert.equal(check.prepare('SELECT count(*) AS n FROM favourites WHERE shopId=?').get(id).n,0);
  } finally { check.close(); }
});

test('Data quality counts each listing once and treats alternate phones and area pins correctly',async () => {
  const {shops,markets} = await call('admin');
  const report = listingQuality.scan(shops,markets);
  assert.equal(report.length,456);
  assert.equal(report.filter(row=>row.flags.length).length,410);
  assert.deepEqual(['phone','address','missingMap','reviewMap'].map(key=>
    report.filter(row=>row.flags.includes(key)).length),[383,203,100,60]);
  assert.equal(report.filter(r=>r.supplier).length,102);
  assert.deepEqual(report.find(r=>r.shop.id===195).map.peers,[195,196]);
  const record = {id:0,marketId:0,name:'New shop',phone:' ',address:'—',
    guide:{alt:'০১৭০০০০০০০০',search:'https://www.google.com/maps/search/?api=1&query=Dhaka'}};
  const rows = listingQuality.scan([record],markets);
  assert.deepEqual(rows[0].flags,['address','missingMap']);
  assert.equal(rows[0].supplier,true);
  assert.equal(listingQuality.normal('০১৭-০০ ১২৩'),listingQuality.normal('01700123'));
  assert.equal((await call('directory')).quality,undefined);
});

test('Map checks distinguish valid destinations, malformed links and coordinates to review',()=>{
  const check = listingQuality.destination;
  for (const url of ['https://www.google.com/maps','https://google.com/search?q=Dhaka','https://maps.google.com/url?q=Dhaka',
    'https://maps.app.goo.gl/','https://www.google.com/maps/search/?api=1&query=',
    'https://google.com.example/maps/place/Shop','https://bad@maps.google.com/?q=Dhaka',
    'http://maps.google.com/?cid=12','not a URL','https://maps.google.com/?cid=x'])
    assert.equal(check(url).problem,'invalid',url);
  assert.equal(check('').problem,'missing');
  assert.equal(check('https://maps.google.com/?q=123.5,92').problem,'coordinates');
  assert.equal(check('https://google.com/maps/@0,0,18z').problem,'outside');
  assert.equal(check('https://www.google.com/maps/search/?query=২৩.৭১,৯০.৪১').key,
    check('https://maps.google.com/?q=23.710%2C90.41&entry=gps').key);
  assert.notEqual(check('https://maps.app.goo.gl/Abc').key,check('https://maps.app.goo.gl/abc').key);
  for (const url of ['https://maps.app.goo.gl/Abc?g_st=ic','https://goo.gl/maps/AbC',
    'https://g.co/kgs/ABC','https://www.google.com/maps/place/Test+Store/@23.7,90.4,16z',
    'https://www.google.com/maps/dir/?api=1&destination=Dhaka'])
    assert.ok(check(url).key,url);
});

test('Shared map warnings follow current destinations, district edits and publication changes',async () => {
  const markets = [{id:0,city:'ঢাকা'},{id:1,city:'Dhaka'},{id:2,city:'ঢাকা'}];
  const a = {id:0,marketId:0,mapUrl:'https://maps.google.com/?cid=12345&entry=gps'};
  const b = {id:1,marketId:0,mapUrl:'https://www.google.com/maps?hl=en&cid=12345'};
  const check = () => listingQuality.maps([a,b],markets).get(0).problem;
  assert.equal(check(),'');
  b.marketId=2;
  assert.equal(check(),'markets');
  markets[2].city='খুলনা';
  assert.equal(check(),'districts');
  a.guide=b.guide={issue:'Same URL for different districts'};
  b.marketId=0;
  assert.equal(check(),'');
  a.guide=b.guide={issue:'Same URL for two shops'};
  assert.equal(check(),'reported');
  b.mapUrl = 'https://maps.google.com/?cid=12346';
  assert.equal(check(),'');
  const body = {name:'Local quality test',marketId:0,productIds:[0],published:false};
  const id = await create('shops',body);
  const read = async () => {
    const data = await call('admin');
    return listingQuality.scan(data.shops,data.markets).find(row=>row.shop.id===id);
  };
  try {
    assert.deepEqual((await read()).flags,['phone','address','missingMap']);
    await call('admin/shops/'+id,'PUT',{...body,phone:'০১৭০০০০০০০০',address:'Test address',mapUrl:a.mapUrl,published:true});
    assert.deepEqual((await read()).flags,[]);
  } finally { await call('admin/shops/'+id,'DELETE',{}); }
});

test('Shop and market map pins support Bengali decimals and independent updates without changing links',async ()=>{
  const area = {name:'Map Test Area',city:'Dhaka',productIds:[],published:true,latitude:'২৩.৭১',longitude:'৯০.৪২'};
  const marketId = await create('markets',area);
  const shop = {name:'Map Test Shop',marketId,productIds:[0],published:true,mapUrl:'https://maps.app.goo.gl/ShopTest'};
  const id = await create('shops',shop);
  const endpoint='admin/shops/'+id;
  const read = async () => (await call('directory')).shops.find(s=>s.id===id);
  try {
    const hub = (await call('directory')).markets.find(m=>m.id===marketId);
    assert.deepEqual([hub.latitude,hub.longitude],[23.71,90.42]);
    assert.equal((await read()).latitude,null);
    await call(endpoint,'PUT',{...shop,latitude:23.731,longitude:90.425},'',403);
    await call(endpoint,'PUT',{...shop,latitude:'২৩.৭৩১',longitude:'90.425'});
    await call(endpoint,'PUT',{...shop,note:'Changed'});
    const saved = await read();
    assert.deepEqual([saved.latitude,saved.longitude,saved.mapUrl],[23.731,90.425,shop.mapUrl]);
    for (const [latitude,longitude] of [[0,0],[90,23],['NaN',90],[23,''],[23,undefined],[23,179],['২৩','x']])
      await call(endpoint,'PUT',{...shop,latitude,longitude},session,400);
    assert.equal((await read()).latitude,23.731);
    await call(endpoint,'PUT',{...shop,latitude:'',longitude:''});
    assert.equal((await read()).longitude,null);
  } finally {
    await call(endpoint,'DELETE',{});
    await call('admin/markets/'+marketId,'DELETE',{});
  }
});

test('Listing photos stay private with their owners and survive ordinary edits and restarts',async () => {
  const photo = {width:400,height:100,pixels:Buffer.alloc(400*100*3,90).toString('base64')};
  const category = {name:'With photos',published:true};
  const categoryId = await create('categories',category);
  const product = {name:'Photo product',categoryId,published:true,featured:false};
  await call('admin/products','POST',{...product,photo},'',403);
  const productId = await create('products',{...product,photo});
  const shop = {name:'Photo shop',marketId:0,published:true,productIds:[productId]};
  const shopId = await create('shops',{...shop,photo});
  const row = async (table,id) => (await call('directory'))[table].find(r=>r.id===id);
  const show = async (path,status=200,cookie='') => {
    const response = await fetch(origin+'/api/images/'+path,{headers:{Cookie:cookie}});
    assert.equal(response.status,status);
    if (status===200) {
      assert.equal(response.headers.get('content-type'),'image/png');
      const file = Buffer.from(await response.arrayBuffer());
      assert.equal(file.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      return [file.readUInt32BE(16),file.readUInt32BE(20)];
    }
  };
  const {imageId:shopImage} = await row('shops',shopId);
  const record = await row('products',productId);
  const productImage = record.imageId;
  assert.ok(shopImage && productImage && shopImage!==productImage);
  assert.equal('photo' in record,false);
  assert.deepEqual(await show(shopImage),[400,100]);
  assert.deepEqual(await show(productImage+'/thumb'),[192,48]);
  await call('admin/shops/'+shopId,'PUT',{...shop,note:'Still here'});
  await stop();
  await launch();
  session = (await call('admin-login','POST',adminAccount,'')).cookie;
  assert.equal((await row('shops',shopId)).imageId,shopImage);
  await call('admin/categories/'+categoryId,'PUT',{...category,published:false});
  await show(productImage,404);
  await show(shopImage+'/thumb',404);
  await show(shopImage,200,session);
  await call('admin/categories/'+categoryId,'PUT',category);
  await call('admin/shops/'+shopId,'PUT',{...shop,published:false});
  await show(shopImage,404);
  await show(productImage);
  for (const bad of ['data:image/svg+xml;base64,xyz',{}, {...photo,width:961},
      {width:1,height:1,pixels:'!!!!'},{width:2,height:1,pixels:'YQ=='}]) {
    await call('admin/products/'+productId,'PUT',{...product,name:'Bad change',photo:bad},session,400);
  }
  assert.equal((await row('products',productId)).name,product.name);
  await show(productImage);
  await call('admin/products/'+productId,'PUT',{...product,photo:{width:1,height:1,pixels:'AP8A'}});
  const replacement = (await row('products',productId)).imageId;
  assert.notEqual(replacement,productImage);
  assert.deepEqual(await show(replacement+'/thumb'),[1,1]);
  await show(productImage,404,session);
  await call('admin/products/'+productId,'PUT',{...product,photo:null});
  assert.equal((await row('products',productId)).imageId,null);
  await show(replacement,404,session);
  await call('admin/shops/'+shopId,'DELETE',{});
  await show(shopImage,404,session);
  await call('admin/products/'+productId,'DELETE',{});
  await call('admin/categories/'+categoryId,'DELETE',{});
});

const supplierSignup = async name => (await call('signup','POST',{
  name,contact:name+'@example.test',password:'supplier-password',consent:'on'
},'')).cookie;
const profile = cookie => call('supplier','GET',undefined,cookie);
const saveSupplier = (cookie,{owner,revision},body,status=200) =>
  call('supplier','POST',{owner,revision,authorised:true,...body},cookie,status);
const decide = ({id,revision},status,extra={},expected=200) =>
  call('admin/suppliers/'+id,'PUT',{revision,status,...extra},session,expected);

test('Signed-in users publish their own shop details and photos immediately',async()=>{
  await call('supplier','GET',undefined,'',401);
  await call('supplier','POST',{},'',401);
  const first = await supplierSignup('SupplierOne');
  const other = await supplierSignup('SupplierTwo');
  const start = await profile(first);
  const details = {name:'Blue Loom',address:'10 Lane',marketId:0,productIds:[0],phone:'০১৭১২৩৪৫৬৭৮',
    verified:'2024-10-10',shopId:4,published:false,role:'admin',userId:4,latitude:24,longitude:90};
  for (const bad of [{authorised:false},{name:''},{phone:'xx'},{productIds:[]},{productIds:[987654]},{marketId:98765},
    {mapUrl:'https://example.org'},{photo:'invalid'}]) await saveSupplier(first,start,{...details,...bad},400);
  assert.equal((await profile(first)).status,'start');
  const before = (await call('directory')).shops;
  assert.ok(!before.some(s=>s.name===details.name));
  const live = await saveSupplier(first,start,{...details,photo:{width:1,height:1,pixels:'Q3Jh'}});
  assert.equal(live.visible,true);
  assert.equal(live.draft,null);
  assert.ok(live.shopId>4);
  const publicShop = async ()=>(await call('directory','GET',undefined,'')).shops.find(s=>s.id===live.shopId);
  const shop = await publicShop();
  assert.equal(shop.name,details.name);
  assert.equal(shop.phone,'01712345678');
  assert.ok(shop.imageId);
  assert.equal(shop.verified,'');
  assert.equal(shop.latitude,null);
  assert.equal(shop.userId,undefined);
  assert.equal((await call('directory')).suppliers,undefined);
  const photoStatus = async (id) => (await fetch(origin+'/api/images/'+id+'/thumb')).status;
  assert.equal(await photoStatus(shop.imageId),200);
  const preview = origin+'/api/supplier-photo/'+live.id+'/'+live.revision+'/thumb';
  for (const cookie of [first,session,other,'']) {
    const result = await fetch(preview,{headers:{cookie}});
    assert.equal(result.status,cookie===first || cookie===session ? 200 : 404);
  }
  const adminView = (await call('admin')).suppliers.find(s=>s.id===live.id);
  assert.equal(adminView.status,'active');
  assert.equal(adminView.draft,null);
  await decide(live,'rejected',{feedback:'Not a request'},409);
  await saveSupplier(other,live,details,409);
  await saveSupplier(first,live,{claimId:25,reason:'not mine'},409);
  await saveSupplier(first,live,{...details,name:'Rollback',photo:'invalid'},400);
  assert.equal((await publicShop()).name,details.name);
  const two = await saveSupplier(other,await profile(other),{...details,name:'Second shop',shopId:live.shopId});
  assert.notEqual(two.shopId,live.shopId);
  assert.equal((await publicShop()).name,details.name);
  await call('admin/shops/'+live.shopId,'PUT',{...shop,verified:'2024-02-01'});
  await saveSupplier(first,live,details,409);
  const edit = await saveSupplier(first,await profile(first),{...details,name:'Blue Loom Shop',productIds:[5]});
  assert.equal(edit.shopId,live.shopId);
  const changed = await publicShop();
  assert.equal(changed.name,'Blue Loom Shop');
  assert.equal(changed.verified,'');
  assert.deepEqual(changed.productIds,[5]);
  assert.equal(changed.imageId,shop.imageId);
  const replaced = await saveSupplier(first,edit,{...edit.shop,photo:{width:1,height:1,pixels:'AP8A'}});
  const newImage = (await publicShop()).imageId;
  assert.notEqual(newImage,shop.imageId);
  assert.equal(await photoStatus(newImage),200);
  assert.equal(await photoStatus(shop.imageId),404);
  await saveSupplier(first,replaced,{...replaced.shop,photo:null});
  assert.equal((await publicShop()).imageId,null);
  assert.equal(await photoStatus(newImage),404);
  const manager = await saveSupplier(session,await profile(session),{...details,name:'Manager shop'});
  assert.equal(manager.visible,true);
  for (const {shopId} of [live,two,manager]) await call('admin/shops/'+shopId,'DELETE',{});
  assert.equal((await profile(first)).status,'start');
  assert.deepEqual((await call('directory')).shops,before);
});

test('Supplier ownership requests require admin confirmation and can be revoked without deleting the shop',async()=>{
  const owner = await supplierSignup('ClaimOne');
  const other = await supplierSignup('ClaimTwo');
  const original = (await call('directory')).shops.find(s=>s.id===25);
  const claim = {claimId:original.id,reason:'Owner of this shop'};
  const request = await saveSupplier(owner,await profile(owner),claim);
  assert.equal(request.shopId,null);
  await decide(request,'rejected',{},400);
  await decide(request,'rejected',{feedback:'Please confirm your role'});
  const refused = await profile(owner);
  assert.equal(refused.feedback,'Please confirm your role');
  const a = await saveSupplier(owner,refused,claim);
  await decide(request,'approved',{confirmOwner:true},409);
  const b = await saveSupplier(other,await profile(other),claim);
  await decide(a,'approved',{},400);
  await decide(a,'approved',{confirmOwner:true});
  await decide(b,'approved',{confirmOwner:true},409);
  assert.equal((await profile(owner)).shopId,25);
  assert.deepEqual((await call('directory')).shops.find(s=>s.id===25),original);
  await saveSupplier(other,b,{discard:true});
  await saveSupplier(other,await profile(other),claim,409);
  const old = await profile(owner);
  await decide(old,'revoke');
  assert.equal((await profile(owner)).status,'start');
  await saveSupplier(owner,old,original,409);
  assert.deepEqual((await call('directory')).shops.find(s=>s.id===25),original);
});

test('Published supplier profiles survive restart, require active accounts and respect hidden shops',async()=>{
  const member = await supplierSignup('SupplierReview');
  const details = {name:'River Craft',address:'1 Port Road',marketId:0,productIds:[0],phone:'01700001234'};
  const published = await saveSupplier(member,await profile(member),details);
  await stop();
  await launch();
  session = (await call('admin-login','POST',adminAccount,'')).cookie;
  const account = {contact:'SupplierReview@example.test',password:'supplier-password'};
  const loggedIn = (await call('login','POST',account,'')).cookie;
  assert.equal((await profile(loggedIn)).shop.name,details.name);
  const inactive = {role:'member',name:'SupplierReview',active:false};
  await call('admin/users/'+published.owner,'PUT',inactive);
  await call('supplier','POST',details,loggedIn,401);
  await call('admin/users/'+published.owner,'PUT',{...inactive,active:true});
  const owner = (await call('login','POST',account,'')).cookie;
  const live = await profile(owner);
  await call('admin/shops/'+live.shopId,'PUT',{...details,published:false});
  const hidden = await profile(owner);
  assert.equal(hidden.visible,false);
  const edit = await saveSupplier(owner,hidden,{...details,published:true,note:'New details'});
  assert.equal(edit.visible,false);
  assert.equal((await profile(owner)).visible,false);
  assert.ok(!(await call('directory')).shops.find(s=>s.id===live.shopId));
  assert.equal((await call('admin')).shops.find(s=>s.id===live.shopId).note,'New details');
  await call('admin/shops/'+live.shopId,'DELETE',{});
});

test('Password reset codes are admin-issued, single-use, expiring and invalidate existing sessions',async()=>{
  const contact = 'reset-user@example.test';
  const signup = await call('signup','POST',{name:'Reset User',contact,password:'old-password-1',consent:'on'},'');
  const memberCookie = signup.cookie;
  const users = (await call('admin')).users;
  const member = users.find(u=>u.contact===contact);
  assert.ok(member);

  // Only admins can issue reset codes.
  await call(`admin/users/${member.id}/reset-code`,'POST',{},'',403);
  await call(`admin/users/${member.id}/reset-code`,'POST',{},memberCookie,403);

  const first = await call(`admin/users/${member.id}/reset-code`,'POST',{});
  assert.ok(first.code && first.code.length >= 20);
  assert.ok(first.expires > Date.now());

  // Generating a new code replaces and invalidates the previous code.
  const second = await call(`admin/users/${member.id}/reset-code`,'POST',{});
  assert.notEqual(second.code,first.code);
  await call('reset-password','POST',{contact,code:first.code,password:'new-password-2'},'',403);
  await call('reset-password','POST',{contact:'other@example.test',code:second.code,password:'new-password-2'},'',403);
  await call('reset-password','POST',{contact,code:second.code,password:'short'},'',400);

  // Using the valid code resets password, invalidates active sessions and consumes the token.
  const reset = await call('reset-password','POST',{contact,code:second.code,password:'new-password-2'},memberCookie);
  assert.equal(reset.reset,true);
  assert.equal((await call('session','GET',undefined,memberCookie)).user,null);
  await call('login','POST',{contact,password:'old-password-1'},'',401);
  const relogin = await call('login','POST',{contact,password:'new-password-2'},'');
  assert.equal(relogin.user.name,'Reset User');
  await call('reset-password','POST',{contact,code:second.code,password:'third-password-3'},'',403);

  // Expired reset token is rejected.
  const expired = await call(`admin/users/${member.id}/reset-code`,'POST',{});
  const liveDb = openDatabase(file);
  liveDb.prepare('UPDATE password_resets SET expires=? WHERE userId=?').run(Date.now()-1000,member.id);
  liveDb.close();
  await call('reset-password','POST',{contact,code:expired.code,password:'after-expiry-4'},'',403);

  // Deactivating a user clears any active reset code and blocks creating a new one.
  const pending = await call(`admin/users/${member.id}/reset-code`,'POST',{});
  await call(`admin/users/${member.id}`,'PUT',{name:'Reset User',role:'member',active:false});
  await call(`admin/users/${member.id}/reset-code`,'POST',{},session,409);
  await call('reset-password','POST',{contact,code:pending.code,password:'while-inactive-5'},'',403);
});

test('SQLite sessions persist across server restarts, honour logout and expire cleanly',async()=>{
  const contact = 'session-user@example.test';
  const {cookie:memberCookie,user} = await call('signup','POST',{name:'Session User',contact,password:'session-password-1',consent:'on'},'');
  const {cookie:adminCookie} = await call('admin-login','POST',adminAccount,'');

  // Verify raw session tokens are hashed, never stored in plaintext.
  const sid = memberCookie.split('=')[1];
  const dbBefore = openDatabase(file);
  const stored = dbBefore.prepare('SELECT token_hash FROM sessions').all();
  assert.ok(stored.length >= 2);
  assert.ok(stored.every(row => !Buffer.from(row.token_hash).toString('hex').includes(sid)));
  dbBefore.close();

  // Both member and admin sessions remain valid after restart.
  await stop();
  await launch();
  assert.equal((await call('session','GET',undefined,memberCookie)).user.name,user.name);
  assert.equal((await call('session','GET',undefined,adminCookie)).user.admin,true);

  // Logout removes the session persistently across restarts.
  await call('logout','POST',{},memberCookie);
  await stop();
  await launch();
  assert.equal((await call('session','GET',undefined,memberCookie)).user,null);
  assert.equal((await call('session','GET',undefined,adminCookie)).user.admin,true);

  // Expired session is rejected and pruned.
  const relogin = (await call('login','POST',{contact,password:'session-password-1'},'')).cookie;
  const dbExpire = openDatabase(file);
  dbExpire.prepare('UPDATE sessions SET expires=? WHERE userId=(SELECT id FROM users WHERE contact=?)').run(Date.now()-1000,contact);
  dbExpire.close();
  assert.equal((await call('session','GET',undefined,relogin)).user,null);
  await stop();
  await launch();
  const dbCheck = openDatabase(file);
  assert.equal(dbCheck.prepare('SELECT COUNT(*) AS n FROM sessions WHERE expires<=?').get(Date.now()).n,0);
  dbCheck.close();
  session = adminCookie;
});

test('Reverse proxy HTTPS settings enforce Host/Origin, HSTS, Secure cookies and health endpoint',async()=>{
  assert.deepEqual(await call('health','GET',undefined,''),{ok:true,cookie:undefined});

  const child = spawn(process.execPath,['server.mjs'],{
    cwd:new URL('../',import.meta.url),
    env:{...process.env,PORT:'0',DEMO_DB:'memory',PUBLIC_URL:'https://directory.example.test',TRUST_PROXY:'1'},
    windowsHide:true,stdio:['ignore','pipe','pipe']
  });
  try {
    let proxyOrigin = '';
    for await (const line of createInterface({input:child.stdout})) {
      if (line.startsWith('Enterprisers running at ')) { proxyOrigin = line.split(' ').at(-1); break; }
    }
    assert.ok(proxyOrigin);
    const rawCall = (path,method,headers,body) => new Promise((resolve,reject) => {
      const target = new URL(path,proxyOrigin);
      const req = httpRequest(target,{method,headers},res => {
        res.resume();
        res.on('end',() => resolve({status:res.statusCode,headers:res.headers}));
      });
      req.on('error',reject);
      if (body) req.write(body);
      req.end();
    });

    const badHost = await rawCall('/api/health','GET',{Host:'evil.example.test'});
    assert.equal(badHost.status,403);

    const headers = {Host:'directory.example.test','X-Forwarded-Proto':'https',Origin:'https://directory.example.test','Content-Type':'application/json'};
    const okRes = await rawCall('/api/health','GET',headers);
    assert.equal(okRes.status,200);
    assert.equal(okRes.headers['strict-transport-security'],'max-age=31536000; includeSubDomains');
    assert.equal(okRes.headers['referrer-policy'],'strict-origin-when-cross-origin');

    const badOrigin = await rawCall('/api/signup','POST',{...headers,Origin:'https://attacker.example.test'},JSON.stringify({}));
    assert.equal(badOrigin.status,403);

    const signup = await rawCall('/api/signup','POST',headers,JSON.stringify({name:'Proxy User',contact:'proxy@example.test',password:'proxy-password-1',consent:'on'}));
    assert.equal(signup.status,200);
    assert.match(signup.headers['set-cookie'][0],/;\s*Secure\b/);
  } finally {
    if (child.exitCode == null && child.pid) {
      const closed = once(child,'exit');
      child.kill();
      await closed;
    }
  }
});

test('Online SQLite backup creates verified snapshots and prunes oldest beyond keep',async()=>{
  const backupDir = join(data,'backups-test');
  const liveDb = openDatabase(file);
  try {
    assert.equal(liveDb.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
    const b1 = createBackup(liveDb,{backupDir,keep:2});
    const b2 = createBackup(liveDb,{backupDir,keep:2});
    const b3 = createBackup(liveDb,{backupDir,keep:2});
    assert.equal(b3.pruned.length,1);
    const snap = new DatabaseSync(b3.file,{readOnly:true});
    assert.equal(snap.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.ok(snap.prepare('SELECT COUNT(*) AS n FROM shops').get().n >= 450);
    snap.close();
    assert.ok(b1.bytes > 0 && b2.bytes > 0 && b3.bytes > 0);
  } finally {
    liveDb.close();
  }
});

test('SQLite rate limiting persists across restarts and blocks by both contact and IP',async()=>{
  const limitData = await mkdtemp(join(tmpdir(),'enterprisers-rl-'));
  let child, rlOrigin;
  const start = async () => {
    child = spawn(process.execPath,['server.mjs'],{
      cwd:new URL('../',import.meta.url),
      env:{...process.env,PORT:'0',DEMO_DB:'',ENTERPRISERS_DATA:limitData,TRUST_PROXY:'1',RATE_LIMIT_CONTACT:'3',RATE_LIMIT_IP:'4'},
      windowsHide:true,stdio:['ignore','pipe','pipe']
    });
    for await (const line of createInterface({input:child.stdout})) {
      if (line.startsWith('Enterprisers running at ')) { rlOrigin = line.split(' ').at(-1); return; }
    }
    assert.fail('Rate limit test server failed to start');
  };
  const stopChild = async () => {
    if (child?.exitCode == null && child?.pid) {
      const closed = once(child,'exit');
      child.kill();
      await closed;
    }
  };
  const attempt = (contact,ip) => fetch(rlOrigin+'/api/login',{
    method:'POST',
    headers:{'Content-Type':'application/json',Origin:rlOrigin,'X-Forwarded-For':ip},
    body:JSON.stringify({contact,password:'wrong-password'})
  });
  try {
    await start();
    // 3 attempts for same contact across different IPs trigger contact limit.
    assert.equal((await attempt('rl@example.test','198.51.100.1')).status,401);
    assert.equal((await attempt('rl@example.test','198.51.100.2')).status,401);
    assert.equal((await attempt('rl@example.test','198.51.100.3')).status,401);
    assert.equal((await attempt('rl@example.test','198.51.100.4')).status,429);

    // Rate limit state survives server restart.
    await stopChild();
    await start();
    assert.equal((await attempt('rl@example.test','198.51.100.5')).status,429);

    // 4 attempts from the same IP across distinct contacts trigger IP limit.
    for (let i=1;i<=4;i++) {
      assert.equal((await attempt(`spray${i}@example.test`,'203.0.113.10')).status,401);
    }
    assert.equal((await attempt('spray5@example.test','203.0.113.10')).status,429);
    // Different IP can still attempt a fresh contact.
    assert.equal((await attempt('spray5@example.test','203.0.113.11')).status,401);
  } finally {
    await stopChild();
    await rm(limitData,{recursive:true,force:true});
  }
});

test('Signed-in password change verifies current password, rotates caller session and signs out other sessions',async()=>{
  const contact = 'changepw@example.test';
  const s1 = (await call('signup','POST',{name:'Change PW',contact,password:'initial-pass-1',consent:'on'},'')).cookie;
  const s2 = (await call('login','POST',{contact,password:'initial-pass-1'},'')).cookie;
  const member = (await call('admin')).users.find(u=>u.contact===contact);
  const reset = await call(`admin/users/${member.id}/reset-code`,'POST',{});

  await call('change-password','POST',{currentPassword:'initial-pass-1',newPassword:'updated-pass-2'},'',401);
  await call('change-password','POST',{currentPassword:'wrong-pass',newPassword:'updated-pass-2'},s1,403);
  await call('change-password','POST',{currentPassword:'initial-pass-1',newPassword:'short'},s1,400);
  await call('change-password','POST',{currentPassword:'initial-pass-1',newPassword:'initial-pass-1'},s1,400);

  const changed = await call('change-password','POST',{currentPassword:'initial-pass-1',newPassword:'updated-pass-2'},s1);
  assert.equal(changed.changed,true);
  assert.ok(changed.cookie && changed.cookie !== s1);
  // Caller's rotated cookie stays valid; old and secondary sessions are invalidated.
  assert.equal((await call('session','GET',undefined,changed.cookie)).user.name,'Change PW');
  assert.equal((await call('session','GET',undefined,s1)).user,null);
  assert.equal((await call('session','GET',undefined,s2)).user,null);
  // Outstanding reset code is cleared and old password no longer works.
  await call('reset-password','POST',{contact,code:reset.code,password:'third-pass-3'},'',403);
  await call('login','POST',{contact,password:'initial-pass-1'},'',401);
  assert.equal((await call('login','POST',{contact,password:'updated-pass-2'},'')).user.name,'Change PW');
});
