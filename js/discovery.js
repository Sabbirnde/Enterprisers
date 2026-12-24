'use strict';

function supplierBadge(shop) {
  return isVerified(shop) ? `<span class="supplier-badge" title="সর্বশেষ যাচাই ${bn(shop.verified)}">
    ${icon('shield',16)}যাচাইকৃত</span>` : '';
}

function listingType(shop) {
  if (!shop.name) return 'এলাকা';
  if (isVerified(shop)) return 'সরবরাহকারী';
  const kinds = {'Market / building':'মার্কেট','Brand':'ব্র্যান্ড','Sourcing option':'পণ্যের উৎস'};
  return kinds[shop.guide.kind] || 'দোকান';
}

function locationLabel(parts) {
  return [...new Set(parts.filter(Boolean))].map(part => `<span>${part}</span>`).join(', ');
}

function listingLink(shop,hub) {
  const location = locationLabel([shop.address,shop.name && hub.name,hub.city]);
  const phone = shop.phone || escapeHTML(shop.guide.alt || '');
  return saveableCard('shop/'+shop.id,`<a class="card hover listing-link" href="#shop/${shop.id}">
    <div class="between"><span class="eyebrow">${listingType(shop)}</span>${supplierBadge(shop)}</div>
    <h3>${listingThumb(shop)}${shop.name || hub.name}</h3>
    <p class="row">${icon('pin',16)}<span>${location}</span></p>
    <p class="row">${icon('grid',16)}${shop.productIds.map(id => products[id]).join(' · ')}</p>
    <div class="between listing-bottom">
      ${phone ? `<span class="row">${icon('phone',15)}${phone}</span>` : ''}
      <span class="link">বিস্তারিত ${arrow}</span>
    </div>
  </a>`);
}

function shopPage(id) {
  const shop = shopsById.get(id);
  if (!shop) return `<section class="wrap missing-shop"><h1>এই ঠিকানাটি পাওয়া যায়নি</h1>
    <a class="btn" href="#search">অন্য ঠিকানা খুঁজুন ${arrow}</a></section>`;
  const hub = hubs.find(h => h.id === shop.marketId);
  const name = shop.name || hub.name;
  const info = displayFields(shop.guide);
  const address = locationLabel([shop.address,hub.address,hub.name,hub.city]);
  const web = /^(?:https:\/\/)?[\w.-]+\.[a-z]{2,}(?:\/\S*)?$/i.test(info.web) ?
    `<a class="link" href="${info.web.startsWith('https://') ? '' : 'https://'}${info.web}" target="_blank" rel="noopener">${info.web}</a>` : info.web;
  const details = [
    ['ঠিকানা', address],['পোস্ট কোড',info.postal && bn(info.postal)],['সময় ও ছুটি',info.days],
    ['যোগাযোগ',info.channel],['ইমেইল',info.email && `<a class="link" href="mailto:${info.email}">${info.email}</a>`],
    ['ওয়েবসাইট',web],['অতিরিক্ত তথ্য',shop.note]
  ].filter(([,detail]) => detail);
  const others = hub.shops.filter(s => s.id !== id).slice(0,3);
  return `<section class="profile-head"><div class="wrap">
      ${crumbs(name,`<a href="#search">খুঁজুন</a> › <a href="#hubs/${hub.id}">${hub.name}</a> › `)}
      <div class="profile-title row">
        ${photoButton(shop,name) || tile(shop.name ? 'warehouse' : 'pin',32)}
        <div>
          <div class="row"><span class="eyebrow">${listingType(shop)}</span>${supplierBadge(shop)}</div>
          <h1>${name}</h1>
          ${shop.name && catalogEnglish[shop.rawName] ? `<div class="original-name" lang="bn" translate="no">${shop.name}</div>` : ''}
          <a class="link" href="#hubs/${hub.id}">${icon('pin',17)}${shop.name ? hub.name + ' · ' : ''}${hub.city}</a>
        </div>
        <div class="row shop-tools">${favouriteButton('shop/'+shop.id,true)}
          <button id="copy-shop" class="btn outline">${icon('copy',17)}লিংক কপি</button>
        </div>
      </div>
    </div></section>
    <div class="wrap profile-body">
      <div class="profile-layout">
        <section class="card profile-info">
          <h2>ঠিকানা ও যোগাযোগ</h2>
          <dl>${renderList(details,([key,value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`)}</dl>
          ${miniMap()}
          ${shopActions(shop)}
        </section>
        <div class="profile-side">
          <section class="card related"><div><h2>যেসব পণ্য পাবেন</h2></div>
            ${renderList(shop.productIds,p => `<a href="#product/${p}/${hub.id}/${id}" class="row-link">${listingThumb(productsById.get(p))}${products[p]}${next}</a>`)}
          </section>
          <section class="profile-trust">
            <h3 class="row">${icon('shield',21)}${isVerified(shop) ? 'যাচাইকৃত সরবরাহকারী' : shop.name ? 'তথ্য যাচাই বাকি' : 'এলাকার তথ্য'}</h3>
            <p>${isVerified(shop) ? `<span>সর্বশেষ যাচাই ${bn(shop.verified.split('-').reverse().join('-'))}</span><br>` :
              !shop.name ? '<span>নির্দিষ্ট দোকানের নাম দেওয়া নেই।</span> ' : ''}কেনার আগে নিজে ঠিকানা, দাম ও পণ্যের মান নিশ্চিত করুন।</p>
            ${shop.name ? `<a class="link claim-shop" href="#supplier?shop=${id}">${icon('warehouse',17)}এই দোকানটি পরিচালনা করুন</a>` : ''}
            <a class="link" href="#contact/report/${id}">ভুল তথ্য জানান ${arrow}</a>
          </section>
        </div>
      </div>
      ${others.length ? `<section class="nearby"><div class="between"><h2>একই এলাকায় আরও</h2>
        <a class="link" href="#search?market=${hub.id}">সব দেখুন ${arrow}</a></div>
        <div class="three">${renderList(others,s => listingLink(s,hub))}</div></section>` : ''}
    </div>`;
}

async function copyShop() {
  try {
    await navigator.clipboard.writeText(location.href);
    notify('ঠিকানার লিংক কপি হয়েছে।');
  } catch {
    window.prompt(uiText('লিংকটি কপি করুন'),location.href);
  }
}

function compareLabels(a,b) {
  return uiText(a).localeCompare(uiText(b),language);
}

function marketOptions(district) {
  const markets = hubs.filter(h => !district || h.rawCity === district)
    .sort((a,b) => compareLabels(a.rawName,b.rawName));
  return `<option value="">সব এলাকা</option>${renderList(markets,h =>
    `<option value="${h.id}">${h.name}${district ? '' : ' · '+h.city}</option>`)}`;
}

function productOptions(category) {
  const available = items.filter(p => !category || p.categoryId === +category)
    .sort((a,b) => compareLabels(a.rawName,b.rawName));
  return `<option value="">সব পণ্য</option>${renderList(available,p =>
    `<option value="${p.id}">${p.name}</option>`)}`;
}

function searchPage() {
  const districts = [...new Set(hubs.map(h => h.rawCity))].sort(compareLabels);
  return `<form role="search" id="directory-search" autocomplete="off">
    <section class="search-head"><div class="wrap">
      <div class="desktop">${crumbs(titleFor.search)}</div>
      <h1>পাইকারি ঠিকানা খুঁজুন</h1>
      <div class="search-box row">${icon('search')}
        ${queryField('directory')}
        <button type="submit" class="btn">খুঁজুন</button>
      </div>
    </div></section>
    <div class="wrap search-layout">
      <aside class="search-options card">
        <div class="between"><h2 class="row">${icon('filter',19)}ফিল্টার</h2>
          <button class="link" type="button" data-clear-search>সব মুছুন</button></div>
        <div class="option-grid">
          <label>জেলা<select name="district"><option value="">সব জেলা</option>
            ${renderList(districts,d => `<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`)}</select></label>
          <label>এলাকা / মার্কেট<select name="market"></select></label>
          <label>ক্যাটাগরি<select name="category"><option value="">সব ক্যাটাগরি</option>
            ${renderList(groups,g => `<option value="${g.id}">${g.name}</option>`)}</select></label>
          <label>পণ্য<select name="product"></select></label>
        </div>
        <div class="option-checks">
          <label class="row"><input type="checkbox" name="verified" value="1">শুধু যাচাইকৃত ${icon('shield',17)}</label>
          <label class="row"><input type="checkbox" name="phone" value="1">ফোন নম্বর আছে</label>
        </div>
        ${viewedSection(true)}<div id="recent-searches"></div>
      </aside>
      <section id="matches" aria-label="খোঁজের ফলাফল"></section>
    </div>
  </form>`;
}

function recentSearches() {
  const history = recent.map(route => directory.find(r => r.route === route)).filter(Boolean);
  $('#recent-searches').innerHTML = history.length ? `<details><summary>সাম্প্রতিক খোঁজ (${bn(history.length)})</summary>
    ${renderList(history,r => `<div class="recent row"><a href="#${r.route}" class="row">${icon('clock',16)}${escapeHTML(r.name)}</a>
      <button type="button" class="square" data-remove="${r.route}" aria-label="মুছে ফেলুন">${icon('close',18)}</button></div>`)}
      <button type="button" class="link" data-remove="all">ইতিহাস মুছুন</button>
    </details>` : '';
}

function searchResult(item) {
  if (item.kind === 'shop') return listingLink(shopsById.get(item.id),hubs.find(h => h.id === item.marketId));
  const product = item.kind === 'product';
  const link = `<a class="card hover listing-link shortcut" href="#${item.route}">
    <span class="eyebrow row">${icon(product ? 'grid' : 'warehouse',16)}${product ? 'পণ্য' : 'মার্কেট হাব'}</span>
    <h3>${listingThumb(item)}${escapeHTML(item.name)}</h3><p>${escapeHTML(item.subtitle)}</p>
    <div class="listing-bottom"><span class="link">সব ঠিকানা দেখুন ${arrow}</span></div></a>`;
  return product ? saveableCard(item.route,link) : link;
}

const searchStep = 12;
function updateMatches(limit = searchStep) {
  const form = $('#directory-search');
  const params = new URLSearchParams();
  for (const [key,value] of new FormData(form)) if (value.trim()) params.set(key,value.trim());
  const filters = Object.fromEntries(params);
  const results = getMatches(filters.query || '',filters);
  const visible = results.slice(0,limit);
  if (limit > searchStep) params.set('limit',String(limit));
  const hash = '#search' + (params.size ? '?' + params : '');
  if (hash !== location.hash) history.replaceState(history.state,'',hash);
  $('#matches').innerHTML = `<div class="between matches-top">
      <h2 role="status">${bn(results.length)}টি ফলাফল</h2>
      <a class="link map-view" href="${escapeHTML(hash.replace('#search','#map'))}">${icon('map',17)}ম্যাপ ভিউ</a>
      <button type="button" data-panel="catalog" class="link">${icon('grid',16)}সব ক্যাটাগরি</button>
    </div>
    ${results.length ? `<div class="two">${renderList(visible,searchResult)}</div>` :
      `<div class="card no-results">${tile(filters.verified ? 'shield' : 'search',24)}
        <h3>${filters.verified ? 'কোনো যাচাইকৃত সরবরাহকারী পাওয়া যায়নি' : 'কিছু পাওয়া যায়নি'}</h3>
        <p>অন্য নামে খুঁজুন অথবা ফিল্টার পরিবর্তন করুন।</p>
        <button type="button" class="btn outline" data-clear-search>আবার শুরু করুন</button></div>`}
    ${results.length > limit ? `<button type="button" class="btn outline more-results" data-limit="${limit+searchStep}">
      আরও দেখুন (${bn(limit)}/${bn(results.length)}) ${icon('down',18)}</button>` : ''}`;
  return results;
}

function initSearch(params) {
  if (params.has('area') && !params.has('market')) params.set('market',params.get('area'));
  const fields = $('#directory-search').elements;
  fields.query.value = (params.get('query') || '').slice(0,80);
  const restore = key => {
    fields[key].value = params.get(key) || '';
    if (fields[key].selectedIndex < 0) fields[key].selectedIndex = 0;
  };
  restore('district');
  restore('category');
  fields.market.innerHTML = marketOptions(fields.district.value);
  fields.product.innerHTML = productOptions(fields.category.value);
  restore('market');
  restore('product');
  for (const key of ['verified','phone']) fields[key].checked = params.get(key) === '1';
  recentSearches();
  const limit = Math.max(searchStep,Math.min(parseInt(params.get('limit'),10) || 0,directory.length));
  updateMatches(limit);
}
