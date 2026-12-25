'use strict';

// Keep route IDs independent of display order, even after edits or deletions.
let groups,products,items,hubs,cities,regions,areas,directory,settings,popular,previewItem;
let helpline,email,supportNumber,shopsById,productsById;
const defaultTiles = {
  url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  maxZoom:19
};
let tileConfig = defaultTiles;

// The source also contains page citations inside free-text fields.
function publicNote(value = '') {
  return value.replace(/\s*\(বই[য়য]়?ের [০-৯ ও]+পৃষ্ঠা\)/gu,'')
    .replace(/[^।]*(?:পিডিএফের|PDF\s*পৃষ্ঠা)[^।]*।?/giu,'').trim();
}

function displayFields(record) {
  return Object.fromEntries(Object.entries(record).map(([key,value]) =>
    [key,typeof value === 'string' ? escapeHTML(value) : value]));
}

function setDirectory(data) {
  settings = displayFields(data.settings);
  tileConfig = data.tiles && typeof data.tiles.url === 'string' ? data.tiles : defaultTiles;
  helpline = settings.helpline || '[হেল্পলাইন নম্বর]';
  email = settings.email || '[ইমেইল ঠিকানা]';
  supportNumber = settings.supportNumber;
  items = data.products.map(p => ({...displayFields(p),rawName:p.name}));
  productsById = new Map(items.map(p => [p.id,p]));
  products = [];
  for (const p of items) products[p.id] = p.name;
  groups = data.categories.map((group,i) => ({
    id:group.id,no:bn(String(i+1).padStart(2,'0')),name:escapeHTML(group.name),
    items:items.filter(p => p.categoryId === group.id).map(p => p.name)
  }));
  shopsById = new Map();
  const shopsByMarket = new Map();
  const mapReports = listingQuality.maps(data.shops,data.markets);
  for (const shop of data.shops) {
    if (!shopsByMarket.has(shop.marketId)) shopsByMarket.set(shop.marketId,[]);
    const report = mapReports.get(shop.id);
    const usableMap = !['invalid','coordinates','missing'].includes(report.problem);
    const listing = {...displayFields(shop),rawName:shop.name,note:escapeHTML(publicNote(shop.note)),
      rawMap:usableMap ? shop.mapUrl : '',
      mapUrl:usableMap ? escapeHTML(shop.mapUrl) : '',
      mapWarning:report.peers.length>1 ? 'একই ম্যাপ লিংক একাধিক স্থানের জন্য দেওয়া হয়েছে। অবস্থান যাচাই করুন।' :
        report.problem==='outside' ? 'ম্যাপের অবস্থান ঠিকানার সঙ্গে মিলিয়ে নিন।' :
        !usableMap && (shop.mapUrl || shop.guide?.issue) ? 'সরাসরি ম্যাপ লিংক নেই।' : '',
      guide:{...shop.guide,days:publicNote(shop.guide?.days)},mapQuery:[shop.name,shop.address].filter(Boolean).join(', ')};
    shopsByMarket.get(shop.marketId).push(listing);
    shopsById.set(shop.id,listing);
  }
  hubs = data.markets.map(m => {
    const shops = shopsByMarket.get(m.id) || [];
    return {...displayFields(m),rawName:m.name,rawCity:m.city,text:escapeHTML(m.description || m.address),
      tags:m.tags.split(/[,،]/).map(t => escapeHTML(t.trim())).filter(Boolean),shops,
      products:[...new Set([...m.productIds,...shops.flatMap(shop => shop.productIds)])]};
  });
  cities = ['সব',...new Set(hubs.map(h => h.city).sort((a,b) => uiText(a).localeCompare(uiText(b),language)))];
  popular = items.filter(p => p.featured).slice(0,7).map(p => [p.id,p.name]);
  previewItem = items.find(p => data.shops.some(shop => shop.productIds.includes(p.id))) || items[0];
  areas = [];
  regions = [];
  directory = buildSearchIndex(data);
}

function productAreas(id) {
  return hubs.map(h => ({
    id:h.id,name:h.name,sub:h.address || h.city,region:h.city,location:[h.rawName,h.rawCity].join(', '),
    shops:h.shops.filter(s => s.productIds.includes(id))
  })).filter(a => a.shops.length).sort((a,b) => a.shops[0].id-b.shops[0].id);
}


const mapLink = query => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query + ', বাংলাদেশ')}`;
function productLink(name) {
  const id = products.indexOf(name);
  return `<a class="row-link" href="#product/${id}">${listingThumb(productsById.get(id))}${name}${next}</a>`;
}

// The name is the same escaped display text as the adjacent heading.
function photoButton(row,name) {
  const id = row.imageId;
  if (!Number.isSafeInteger(id) || id<=0) return '';
  return `<button type="button" class="listing-photo" data-photo="${id}" aria-label="ছবি বড় করে দেখুন" title="ছবি বড় করে দেখুন">
    <img src="/api/images/${id}/thumb" alt="${name}">
    <span>${icon('expandMap',16)}</span></button>`;
}
const hubLink = i => `<a class="row-link" href="#hubs/${hubs[i].id}">${hubs[i].name} · ${hubs[i].city}${next}</a>`;

function hubCard(hub,i,compact = false) {
  return `<a href="#hubs/${hubs[i].id}" class="hub card hover" data-city="${cities.indexOf(hub.city)}">
    <div class="row">${icon('pin',16)}${hub.city}</div><h3>${hub.name}</h3><p>${hub.text}</p>
    ${compact ? '' : `<div class="tags">${renderList(hub.tags, tag => `<span>${tag}</span>`)}</div>`}
    <span class="link">ম্যাপ ও দোকান দেখুন ${arrow}</span>
  </a>`;
}

function hubDetail(i) {
  const hub = hubs[i];
  return `<div class="eyebrow">হাবের ভেতরে</div><h2>${hub.name} · ${hub.city}</h2>
    <div class="hub-columns">
      <div class="card">
        <div class="between"><h3>${hub.name} <small>· <span>${hub.city}</span></small></h3>${icon('map',21)}</div>
        ${miniMap()}
        <a class="link" target="_blank" rel="noopener" href="${mapLink(hub.rawName + ', ' + hub.rawCity)}">${icon('pin',18)} গুগল ম্যাপে এলাকা দেখুন ${arrow}</a>
      </div>
      <div class="card related">
        <div><h3>এই হাবে যা পাবেন</h3>পণ্য বেছে সরাসরি এলাকাভিত্তিক তালিকায় যান</div>
        ${renderList(hub.products, id => productLink(products[id]))}
        ${hub.products.length ? '' : '<p class="no-products">এই মার্কেটের পণ্য এখনও যোগ করা হয়নি।</p>'}
      </div>
    </div>
    ${hub.shops.length ? `<div class="nearby"><h3>দোকান ও ঠিকানা · ${bn(hub.shops.length)}</h3>
      <div class="three">${renderList(hub.shops.slice(0,6),s => listingLink(s,hub))}</div>
      ${hub.shops.length > 6 ? `<a class="link" href="#search?market=${hub.id}">সব ঠিকানা দেখুন ${arrow}</a>` : ''}
    </div>` : ''}`;
}

function hubPage(selected) {
  const tabs = `<div class="district-picker row">
    <label for="hub-district" class="row">${icon('pin',18)}জেলা</label>
    <select id="hub-district">${renderList(cities,(city,i) =>
      `<option value="${i}">${i ? city : 'সব জেলা'} (${bn(i ? hubs.filter(h => h.city === city).length : hubs.length)})</option>`)}
    </select><a class="link" id="district-map" href="#map">${icon('map',17)}ম্যাপ ভিউ</a><a class="link" id="district-search" href="#search">দোকান খুঁজুন ${arrow}</a>
  </div>`;
  return `${intro('hubs','এক এলাকায় অনেক পণ্য<span class="desktop">—হাব ধরে খুঁজুন</span>',
    '<span class="desktop">কিছু এলাকায় একই ধরনের অনেক দোকান থাকে। </span>একবার গেলেই দাম ও মান তুলনা করা যায়। জেলা বেছে নিয়ে হাব দেখুন।',tabs)}
    <div class="wrap three hub-grid">${renderList(hubs,(h,i) => hubCard(h,i))}</div>
    <section id="detail" class="wrap ${selected == null ? 'desktop' : ''}">${hubs.length ? hubDetail(selected ?? 0) : '<p>কোনো মার্কেট প্রকাশিত হয়নি।</p>'}</section>
    <section class="wrap prep"><div class="eyebrow desktop">হাবে যাওয়ার আগে</div>
      <h2><span class="mobile">হাবে যাওয়ার আগে </span>তিনটি প্রস্তুতি</h2>
      ${numberedSteps(prep)}
      <a class="link" href="#caution">সতর্কতার পূর্ণ তালিকা দেখুন ${arrow}</a>
    </section>`;
}

function selectCity(index) {
  const city = cities[index];
  const hub = hubs.find(h => !index || h.city === city);
  $('#district-search').href = index && hub ? '#search?district=' + encodeURIComponent(hub.rawCity) : '#search';
  $('#district-map').href=$('#district-search').getAttribute('href').replace('#search','#map');
  document.querySelectorAll('.hub-grid .hub').forEach(card => card.hidden = index !== 0 && +card.dataset.city !== index);
  if (hub) {
    $('#detail').innerHTML = hubDetail(hubs.indexOf(hub));
    inlineMap({market:hub.id});
  }
}

function areaFilters() {
  return `<div class="filters scroller" aria-label="জেলা">
    ${renderList(regions, (label,i) => `<button data-region="${i}" aria-pressed="${i === 0}">${label}</button>`)}
  </div>`;
}

function shopActions(shop) {
  const info = displayFields(shop.guide);
  const mapLabel = !shop.mapUrl ? 'ম্যাপে খুঁজুন' : shop.mapWarning ? 'ম্যাপ যাচাই করুন' : info.linktype === 'Area / group' ? 'এলাকার ম্যাপ' : 'ম্যাপে দেখুন';
  const url = escapeHTML(supplierGeo.google(shop,hubs.find(h=>h.id===shop.marketId)));
  return `${shop.mapWarning ? `<p class="map-alert">${shop.mapWarning}</p>` : ''}
    <div class="row shop-actions">
      <a href="${url}" target="_blank" rel="noopener" class="btn">${icon('pin',18)}${mapLabel}</a>
      ${renderList([shop.phone,info.alt].filter(Boolean),phone =>
        `<a class="btn outline" href="tel:${phone}">${icon('phone',18)}${phone}</a>`)}
    </div>`;
}

function shopCard(shop,area) {
  const place = shop.name || area.name;
  const info = displayFields(shop.guide);
  const details = [info.days,info.channel,info.email,info.web,info.postal && 'পোস্ট কোড '+bn(info.postal)].filter(Boolean);
  return `<article class="shop card" id="shop-${shop.id}">
    <div class="shop-name"><h3><a href="#shop/${shop.id}">${listingThumb(shop)}${place}</a></h3>
      ${supplierBadge(shop) || '<span class="badge">পাইকারি</span>'}${favouriteButton('shop/'+shop.id)}</div>
    ${shop.note ? `<p>${shop.note}</p>` : ''}${shop.address ? `<p>${shop.address}</p>` : ''}
    ${details.length ? `<p>${details.join(' · ')}</p>` : ''}
    ${shopActions(shop)}
    <div class="verification between"><a class="link" href="#shop/${shop.id}">বিস্তারিত দেখুন ${arrow}</a>
      ${isVerified(shop) ? bn(shop.verified) : shop.name ? 'যাচাই বাকি' : 'এলাকার তথ্য'}</div>
  </article>`;
}

function listings() {
  return `<div class="list-controls">${areaFilters()}<span class="desktop result-count" aria-live="polite"></span></div>
    ${miniMap()}
    <div class="mobile result-count" aria-live="polite"></div>
    ${renderList(areas,(a,i) => `<section class="area" data-area="${i}" id="area-${a.id}">
      <div class="row"><h2>${a.name}</h2>${a.sub}</div>
      <div class="two">${renderList(a.shops, shop => shopCard(shop,a))}</div>
    </section>`)}
    <button class="btn mobile map-jump" data-scroll="map">${icon('map',20)}ম্যাপ ভিউ</button>`;
}

function selectRegion(index) {
  const visible = areas.filter(a => !index || a.region === regions[index]);
  if (currentPage==='product' && !overlay.open) {
    const filter = {product:Number(location.hash.split('/')[1])};
    if (index) filter.district=hubs.find(h=>h.city===regions[index]).rawCity;
    inlineMap(filter);
  }
  const count = visible.reduce((total,a) => total + a.shops.length,0);
  document.querySelectorAll('[data-region]').forEach(btn => btn.setAttribute('aria-pressed', +btn.dataset.region === index));
  document.querySelectorAll('[data-area]').forEach(node => node.hidden = !visible.includes(areas[node.dataset.area]));
  document.querySelectorAll('.result-count').forEach(el => el.textContent = `${bn(visible.length)}টি এলাকায় ${bn(count)}টি ফলাফল`);
}

function otherListings(id) {
  const suggestions = hubs.map((h,i) => h.products.includes(id) ? hubLink(i) : '').join('');
  return `<section class="related card">
    <div><h3>${suggestions ? 'সম্পর্কিত মার্কেট হাব' : 'ঠিকানা খুঁজুন'}</h3>এই পণ্যের দোকানের তথ্য এখনও যোগ করা হয়নি।</div>
    ${suggestions}
    <a class="row-link" href="${mapLink(items.find(p=>p.id===id).rawName + ' পাইকারি বাজার')}" target="_blank" rel="noopener">গুগল ম্যাপে খুঁজুন ${icon('pin',18)}</a>
    <a class="row-link" href="#contact/new">নতুন ঠিকানা পাঠান ${arrow}</a>
  </section>`;
}

function productPage(id) {
  const name = products[id];
  const item = productsById.get(id);
  areas = productAreas(id);
  regions = ['সব জেলা', ...new Set(areas.map(a => a.region))];
  const group = groups.find(g => g.items.includes(name));
  return `<section class="product-header"><div class="wrap">
    ${crumbs(name,`<button data-catalog="${groups.indexOf(group)}">${group.name}</button> › `)}
    <div class="between"><div><div class="row product-title">${photoButton(item,name)}<h1 class="desktop">${name}</h1>
      ${favouriteButton('product/'+id,true)}</div>
      <p>${item.description || 'পাইকারি সোর্সিংয়ের জন্য কোন এলাকায় যাবেন, এক নজরে দেখে নিন।'}</p>
    </div>
    ${!areas.length ? '' : `<div class="totals desktop"><div><strong>${bn(areas.length)}</strong>এলাকা</div><div><strong>${bn(areas.reduce((n,a) => n+a.shops.length,0))}</strong>দোকান ও মার্কেট</div></div>`}
    </div>
  </div></section>
  <div class="wrap product-layout">
    <aside class="card desktop"><h3>${group.name}</h3>${renderList(group.items,productLink)}</aside>
    <div>
      ${areas.length ? listings() : otherListings(id)}
      <section class="tips"><h3 class="row">${tile('shield',22)}এই পণ্য কেনার আগে</h3>${bullets(tips)}</section>
    </div>
  </div>`;
}

function catalog(index) {
  const selected = groups[index];
  return `<header class="between"><h2 id="overlay-title">${selected?.name || 'সব ক্যাটাগরি'}</h2>
    <button class="square" data-close aria-label="বন্ধ করুন">${icon('close')}</button></header>
    <div class="catalog-list">
    ${renderList(selected ? [selected] : groups, g => `${selected ? '' : `<h3>${g.name}</h3>`}${renderList(g.items,name =>
        `<div class="catalog-product">${productLink(name)}${favouriteButton('product/'+products.indexOf(name))}</div>`)}`)}
    <button class="link" data-panel="${selected ? 'catalog' : 'search'}">${icon('back',18)} ${selected ? 'সব ক্যাটাগরি' : 'খুঁজুন'}</button>
    </div>`;
}

// Keep a single index of public records for the home page and advanced search.
const districtAliases = {
  'ঢাকা':'dhaka dacca','চট্টগ্রাম':'chattogram chittagong ctg','নরসিংদী':'narsingdi','নারায়ণগঞ্জ':'narayanganj',
  'বরিশাল':'barishal barisal','গাজীপুর':'gazipur','টাঙ্গাইল':'tangail','রাজশাহী':'rajshahi','সিলেট':'sylhet',
  'মুন্সিগঞ্জ':'munshiganj','যশোর':'jashore jessore','খুলনা':'khulna','নোয়াখালী':'noakhali','পিরোজপুর':'pirojpur',
  'বাগেরহাট':'bagerhat','চুয়াডাঙ্গা':'chuadanga','ঝিনাইদহ':'jhenaidah','সিলেট অঞ্চল':'sylhet',
  'পঞ্চগড়':'panchagarh','চাঁপাইনবাবগঞ্জ':'chapainawabganj','নওগাঁ':'naogaon','দিনাজপুর':'dinajpur',
  'নাটোর':'natore','সাতক্ষীরা':'satkhira','কক্সবাজার':"cox's bazar coxsbazar cox bazar",'সিরাজগঞ্জ':'sirajganj',
  'পাবনা':'pabna','মানিকগঞ্জ':'manikganj','শরীয়তপুর':'shariatpur','মাদারীপুর':'madaripur','ফরিদপুর':'faridpur'
};

function searchText(value) {
  return value.normalize('NFC').toLowerCase().replace(/[০-৯]/g,d => '০১২৩৪৫৬৭৮৯'.indexOf(d))
    .replace(/[\u200c\u200d]/g,'').replace(/[\s,./+()'-]+/g,' ').trim();
}

function buildSearchIndex(data) {
  const categoryNames = new Map(data.categories.map(c => [c.id,c.name]));
  const byProduct = new Map(data.products.map(p => [p.id,p]));
  const byMarket = new Map(data.markets.map(h => [h.id,h]));
  const english = value => Object.hasOwn(catalogEnglish,value) ? catalogEnglish[value] : '';
  const place = h => [h.name,english(h.name),h.aliases,h.city,english(h.city),districtAliases[h.city],h.address,h.tags];
  function entry(name,route,words,details = {}) {
    const title = searchText(name).replaceAll(' ','');
    const englishTitle = searchText(english(name)).replaceAll(' ','');
    const text = searchText([name,english(name),...words].join(' '));
    return {name,route,title,englishTitle,text,...details};
  }
  return [
    ...data.products.map(p => entry(p.name,'product/'+p.id,[p.aliases,categoryNames.get(p.categoryId),p.description],
      {kind:'product',imageId:p.imageId,subtitle:categoryNames.get(p.categoryId)})),
    ...data.markets.map(h => entry(h.name,'hubs/'+h.id,place(h),{kind:'hubs',subtitle:h.city})),
    ...data.shops.map(s => {
      const hub = byMarket.get(s.marketId);
      const related = s.productIds.map(id => byProduct.get(id));
      const words = related.flatMap(p => [p.name,english(p.name),p.aliases,categoryNames.get(p.categoryId),english(categoryNames.get(p.categoryId))]);
      const info = s.guide || {};
      return entry(s.name || hub.name,'shop/'+s.id,[...place(hub),...words,s.address,publicNote(s.note),s.phone,
        info.alt,info.postal,info.email,info.web],{kind:'shop',id:s.id,marketId:s.marketId,district:hub.city,
        productIds:s.productIds,categories:related.map(p => p.categoryId),phone:!!(s.phone || info.alt),verified:isVerified(s)});
    })
  ];
}

function getMatches(value,filters = {}) {
  const query = searchText(value);
  const terms = query.split(' ').filter(Boolean);
  const compact = terms.join('');
  const {district,category,product,market,phone,verified} = filters;
  const hasId = id => id != null && id !== '';
  const onlyListings = !query || district || hasId(category) || hasId(product) || hasId(market) || verified || phone;
  const results = [];
  for (const item of directory) {
    if ((onlyListings && item.kind !== 'shop') || (district && item.district !== district) ||
        (hasId(market) && item.marketId !== +market) || (hasId(category) && !item.categories.includes(+category)) ||
        (hasId(product) && !item.productIds.includes(+product)) || (phone && !item.phone) || (verified && !item.verified)) continue;
    let rank = 0;
    if (compact) {
      if (item.title === compact || item.englishTitle === compact) rank = 0;
      else if (item.title.startsWith(compact) || item.englishTitle.startsWith(compact)) rank = 1;
      else if (item.title.includes(compact) || item.englishTitle.includes(compact)) rank = 2;
      else if (terms.every(term => item.text.includes(term))) rank = 3;
      else continue;
    }
    results.push({...item,rank});
  }
  // Keep direct product and market links ahead of their matching listings.
  return results.sort((a,b) => a.rank - b.rank ||
    (a.kind === 'shop' && b.kind === 'shop' ? Number(b.verified) - Number(a.verified) : 0));
}

setDirectory(seedDirectory());
