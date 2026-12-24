'use strict';

const qualityFields = {
  phone:['ফোন নম্বর নেই','phone'],
  address:['ঠিকানা নেই','pin'],
  missingMap:['ম্যাপ লিংক নেই','map'],
  reviewMap:['ম্যাপ যাচাই বাকি','warning']
};
const mapReasons = {
  invalid:'লিংকটি নির্দিষ্ট গুগল ম্যাপ দেখায় না',
  coordinates:'স্থানাঙ্কের মান সঠিক নয়',
  outside:'স্থানাঙ্ক বাংলাদেশের বাইরে হতে পারে',
  districts:'ভিন্ন জেলার জন্য একই ম্যাপ',
  markets:'ভিন্ন মার্কেটের জন্য একই ম্যাপ',
  reported:'ভিন্ন স্থানের জন্য একই ম্যাপ'
};
const qualityCount = () => state.quality.filter(row=>row.flags.length).length;
let qualityScope = '';
function qualityNotice() {
  return `<a class="card duplicate-notice between quality-notice" href="#quality">
    <div class="row">${icon('chart',20)}<b>তথ্যের মান</b><span class="pair-total">${bn(qualityCount())}</span>
      <span class="desktop">তালিকায় তথ্য যাচাই বাকি</span></div>
    <span class="link">তালিকা দেখুন ${arrow}</span></a>`;
}

function qualityPage() {
  const options = [['','সব সমস্যা'],...Object.entries(qualityFields).map(([key,[title]])=>[key,title]),
    ['shared','একই ম্যাপের একাধিক ব্যবহার'],['invalid','লিংক বা স্থানাঙ্কে সমস্যা'],['clear','সমস্যা ধরা পড়েনি'],['all','সব তথ্য']];
  return `${heading('তথ্যের মান','ফোন, ঠিকানা ও ম্যাপের তথ্য দেখুন। একই তালিকায় একাধিক সমস্যা থাকতে পারে।',
    `<button class="btn outline" id="quality-export">${icon('download',17)}সিএসভি ডাউনলোড</button>`)}
    <div class="quality-totals">
      ${renderList(Object.entries(qualityFields),([key,[title,path]])=>`<button class="card" data-quality="${key}">
        <span class="between"><span>${title}</span><span class="tile">${icon(path,19)}</span></span>
        <span class="row"><strong></strong><small></small></span>
        <progress aria-label="${title}"></progress>
      </button>`)}
    </div>
    <section class="box card quality-box">
      <div class="toolbar">
        <label class="search-field">${icon('search',18)}<input type="search" id="find" aria-label="খুঁজুন" placeholder="নাম, জেলা, ফোন বা আইডি দিয়ে খুঁজুন"></label>
        <select id="quality-scope" aria-label="তালিকার ধরন">
          <option value="">সব দোকান ও উৎস</option><option value="suppliers">শুধু দোকান ও সরবরাহকারী</option>
          <option value="published">প্রকাশিত</option><option value="hidden">অপ্রকাশিত</option>
        </select>
        <select id="filter" aria-label="সমস্যার ধরন">${renderList(options,([key,title])=>`<option value="${key}">${title}</option>`)}</select>
      </div>
      <div class="quality-info between"><div id="quality-summary" role="status"></div>
        <details><summary>যেভাবে যাচাই করা হয়</summary>
          <p>একটি ফোন নম্বর থাকলেই চলে। মার্কেটের নাম বা জেলা দোকানের নিজস্ব ঠিকানা হিসেবে গণ্য হয় না।</p>
          <p>ম্যাপের লিংক, স্থানাঙ্ক ও একই লিংকের একাধিক ব্যবহার পরীক্ষা করা হয়। সঠিক অবস্থান নিশ্চিত করতে ম্যাপ খুলে ঠিকানা মিলিয়ে নিন।</p>
        </details>
      </div>
      <div id="result"></div>
    </section>`;
}

function qualityMatches(row,term) {
  if (!term) return true;
  const {shop,market,phones} = row;
  if (term.startsWith('#')) return String(shop.id)===listingQuality.normal(term);
  const match = listingQuality.normal(term);
  return [String(shop.id),shop.name,shop.address,market.name,market.city,...phones,
    ...shop.productIds.map(id=>lookup('products',id))].some(value=>
    listingQuality.normal(value).includes(match) ||
    (Object.hasOwn(catalogEnglish,value) && listingQuality.normal(catalogEnglish[value]).includes(match)));
}

function qualitySelection() {
  const scope = state.quality.filter(row => (!qualityScope || (qualityScope==='suppliers' ? row.supplier :
    statusOf(row.shop)===qualityScope)) && qualityMatches(row,query));
  const rows = scope.filter(({flags,map}) => {
    switch (filter) {
      case '': return flags.length>0;
      case 'clear': return !flags.length;
      case 'all': return true;
      case 'shared': return map.peers.length>1;
      case 'invalid': return flags.includes('reviewMap') && !map.peers.length;
      default: return flags.includes(filter);
    }
  });
  return {scope,rows};
}

function mapPeers({shop,map}) {
  if (!map.peers.length) return '';
  const peers = map.peers.filter(id=>id!==shop.id);
  return `<details class="quality-peers"><summary>একই লিংকের অন্য তালিকা <span>(${bn(peers.length)})</span></summary>
    ${renderList(peers,id=>{
      const row = record('shops',id);
      const area = record('markets',row.marketId);
      return `<button class="link" data-edit="shops" data-id="${id}" data-focus="mapUrl">
        <span>#${bn(id)}</span><span>${e(row.name || area.name)}</span> · <span>${e(area.city)}</span>${icon('edit',14)}
      </button>`;
    })}
  </details>`;
}

function qualityItem({shop,market,phones,flags,map}) {
  const status = statusOf(shop);
  const editField = filter==='phone' || filter==='address' ? filter :
    map.problem ? 'mapUrl' : flags[0] || 'name';
  const search = [shop.name,shop.address,market.name,market.city,'বাংলাদেশ'].filter(Boolean).join(', ');
  const tag = key => key==='reviewMap' ? mapReasons[map.problem] : qualityFields[key][0];
  const canOpen = shop.mapUrl && !['missing','invalid','coordinates'].includes(map.problem);
  return `<article class="quality-item" data-listing="${shop.id}">
    <div class="quality-details">
      <div class="row"><small>#${bn(shop.id)}</small>${badge(status)}</div>
      <h3>${e(shop.name || market.name)}</h3>
      <p>${shop.name ? `<span>${e(market.name)}</span> · ` : ''}<span>${e(market.city)}</span></p>
      ${flags.includes('address') ? '' : `<p class="row">${icon('pin',15)}<span translate="no">${e(shop.address)}</span></p>`}
      ${phones.length ? `<p class="row">${icon('phone',15)}<span translate="no">${phones.map(e).join(' · ')}</span></p>` : ''}
    </div>
    <div>
      <div class="quality-tags">${flags.length ? renderList(flags,key=>`<span class="${key}">${tag(key)}</span>`) :
        '<span class="clear">সমস্যা ধরা পড়েনি</span>'}</div>
      <div class="quality-links row">
        ${canOpen ? `<a class="link" href="${e(shop.mapUrl)}" target="_blank" rel="noopener noreferrer">ম্যাপে দেখুন ${icon('external',14)}</a>` : ''}
        <a class="link" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(search)}" target="_blank" rel="noopener noreferrer">ঠিকানা দিয়ে খুঁজুন ${icon('search',14)}</a>
      </div>
      ${mapPeers({shop,map})}
    </div>
    <div class="quality-actions">
      <button class="btn outline" data-edit="shops" data-id="${shop.id}" data-focus="${editField}">${icon('edit',16)}সম্পাদনা</button>
      ${status==='published' ? `<a class="link" href="/#shop/${shop.id}" target="_blank" rel="noopener">বিস্তারিত দেখুন ${icon('external',14)}</a>` : ''}
    </div>
  </article>`;
}

function qualityResults() {
  const {scope,rows} = qualitySelection();
  $('#quality-scope').value = qualityScope;
  $('#quality-export').disabled = !rows.length;
  document.querySelectorAll('.quality-totals [data-quality]').forEach(button=>{
    const key = button.dataset.quality;
    const count = scope.filter(row=>row.flags.includes(key)).length;
    button.setAttribute('aria-pressed',filter===key);
    $('strong',button).textContent = bn(count);
    $('small',button).textContent = bn(Math.round(100*count/(scope.length || 1)))+'%';
    $('progress',button).max = scope.length || 1;
    $('progress',button).value = count;
  });
  page = Math.max(1,Math.min(page,Math.ceil(rows.length/perPage)));
  const start = (page-1)*perPage;
  const affected = scope.filter(row=>row.flags.length).length;
  $('#quality-summary').innerHTML = `<span>মোট তালিকা</span> <b>${bn(scope.length)}</b> · <span>পর্যালোচনা বাকি</span> <b>${bn(affected)}</b> · <span>ফলাফল</span> <b>${bn(rows.length)}</b>`;
  $('#result').innerHTML = (rows.length ? renderList(rows.slice(start,start+perPage),qualityItem) :
    `<div class="empty-inbox">${icon('inbox',30)}<p>${scope.length && !affected && !filter ?
       'সমস্যা ধরা পড়েনি' : 'এই তালিকায় কোনো তথ্য নেই।'}</p>
       ${scope.length ? '<button class="link" data-quality="all">সব তথ্য দেখুন</button>' : ''}</div>`) +
    (rows.length>perPage ? `<div class="pages between"><span>${bn(start+1)}–${bn(Math.min(start+perPage,rows.length))} / ${bn(rows.length)}</span>
      <div class="row"><button data-page="-1" ${page===1?'disabled':''}>আগের</button>
      <button data-page="1" ${start+perPage>=rows.length?'disabled':''}>পরবর্তী</button></div></div>` : '');
}

function qualityCSV(rows) {
  const fields = [['ID','নাম','মার্কেট','শহর বা জেলা','ফোন নম্বর','ঠিকানা','গুগল ম্যাপের লিংক','অবস্থা','সমস্যার ধরন','একই লিংকের অন্য তালিকা'].map(uiText)];
  for (const {shop,market,phones,map,flags} of rows) {
    fields.push([shop.id,shop.name,market.name,market.city,phones.join(' / '),shop.address,shop.mapUrl,
      uiText(statusText[statusOf(shop)]),flags.map(key=>uiText(key==='reviewMap' ? mapReasons[map.problem] : qualityFields[key][0])).join(' / '),
      map.peers.filter(id=>id!==shop.id).join(' / ')]);
  }
  const cell = value => {
    let text = String(value ?? '');
    if (/^\s*[=+\-@]/.test(text)) text = "'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+fields.map(row=>row.map(cell).join(',')).join('\r\n');
}

function downloadQuality() {
  const {rows} = qualitySelection();
  if (!rows.length) return;
  const url = URL.createObjectURL(new Blob([qualityCSV(rows)],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'directory-quality-'+dhakaDate()+'.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// Preview the proposed map against existing listings without changing the saved report.
function showMapWarning(form) {
  const warning = $('#map-warning',form);
  const id = form.dataset.id ? Number(form.dataset.id) : null;
  const draft = {...record('shops',id),id,mapUrl:form.elements.mapUrl.value.trim(),marketId:Number(form.elements.marketId.value)};
  const rows = state.shops.filter(shop=>shop.id!==id);
  rows.push(draft);
  const {problem} = listingQuality.maps(rows,state.markets).get(id);
  warning.hidden = !mapReasons[problem];
  warning.innerHTML = warning.hidden ? '' : `<b>${mapReasons[problem]}</b>
    ${['invalid','coordinates'].includes(problem) ? '' :
      `<a class="link" href="${e(draft.mapUrl)}" target="_blank" rel="noopener noreferrer">ম্যাপ খুলে অবস্থান যাচাই করুন। ${icon('external',14)}</a>`}`;
}
