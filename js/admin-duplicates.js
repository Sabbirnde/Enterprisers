'use strict';

const matchLabels = {
  likely:'জোরালো মিল',possible:'সম্ভাব্য মিল',location:'একই ভবন',distinct:'আলাদা তালিকা',
  name:'একই নাম',similar:'কাছাকাছি নাম',phone:'একই ফোন নম্বর',address:'একই ঠিকানা',
  area:'একই এলাকা',map:'একই ম্যাপ লিংক',product:'একই পণ্য'
};
const requiresReview = pair => !pair.distinct && pair.level !== 'location';
const involvesShop = (pair,id) => pair.left === id || pair.right === id;
const pairCount = () => state.duplicates.filter(requiresReview).length;
const flaggedShop = id => state.duplicates.some(pair => requiresReview(pair) && involvesShop(pair,id));

function duplicateNotice() {
  const count = pairCount();
  return `<a class="card duplicate-notice between" href="#duplicates">
    <div class="row">${icon('copy',20)}<b>ডুপ্লিকেট যাচাই</b><span class="pair-total">${bn(count)}</span>
      <span class="desktop">জোড়া পর্যালোচনা বাকি</span></div>
    <span class="link">তুলনা করুন ${arrow}</span></a>`;
}

function duplicatesPage() {
  return `${heading('ডুপ্লিকেট যাচাই','নাম, ফোন, ঠিকানা, এলাকা, পণ্য ও ম্যাপ লিংকের মিল দেখুন।')}
    <div class="duplicate-totals">
      ${renderList(['likely','possible','location','distinct'],key => `<button class="card between" data-level="${key}">
        <span>${matchLabels[key]}</span><strong>${bn(state.duplicates.filter(pair => pair.distinct ? key==='distinct' : pair.level===key).length)}</strong>
      </button>`)}
    </div>
    <section class="box card duplicate-box">
      <div class="toolbar between">
        <label class="search-field">${icon('search',19)}<input type="search" id="find" aria-label="খুঁজুন" placeholder="নাম, ফোন বা আইডি দিয়ে খুঁজুন"></label>
        <select id="filter" aria-label="ফিল্টার"><option value="">পর্যালোচনা বাকি</option>
          ${renderList(['likely','possible','location','distinct'],key => `<option value="${key}">${matchLabels[key]}</option>`)}
        </select>
      </div>
      <div id="result"></div>
    </section>`;
}

function reasonTags(pair) {
  return `<div class="match-tags">${renderList(pair.reasons,key => `<span>${matchLabels[key]}</span>`)}</div>`;
}

function compareListing(id) {
  const s = record('shops',id);
  const market = record('markets',s.marketId);
  const phone = [...new Set([s.phone,s.guide?.alt].filter(Boolean))].map(e).join(' · ');
  return `<div class="compare-listing">
    <div class="between"><span class="row"><small>#${bn(id)}</small>${badge(statusOf(s))}</span>
      <button class="link" type="button" data-edit="shops" data-id="${id}">${icon('edit',15)}সম্পাদনা</button>
    </div>
    <h3>${e(s.name || market.name)}</h3>
    <div class="row">${icon('pin',16)}<span>${e(market.name)} · ${e(market.city)}</span></div>
    ${s.address ? `<p translate="no">${e(s.address)}</p>` : ''}
    ${phone ? `<div class="row">${icon('phone',16)}<span>${phone}</span></div>` : ''}
    <div class="row">${icon('product',16)}<span>${renderList(s.productIds.map(pid=>lookup('products',pid)),name=>`<span>${e(name)}</span> `)}</span></div>
    <div class="compare-links row">
      ${s.mapUrl && !listingQuality.destination(s.mapUrl).problem ? `<a class="link" href="${e(s.mapUrl)}" target="_blank" rel="noopener">ম্যাপে দেখুন ${icon('external',14)}</a>` : ''}
      ${statusOf(s)==='published' ? `<a class="link" href="/#shop/${id}" target="_blank" rel="noopener">বিস্তারিত দেখুন ${icon('external',14)}</a>` : ''}
    </div>
  </div>`;
}

function duplicateCard(pair) {
  return `<article class="duplicate-card">
    <div class="between match-heading">
      <span class="match-level ${pair.level}">${matchLabels[pair.level]}</span>
      ${reasonTags(pair)}
      <button type="button" class="btn outline" data-review="${pair.left}" data-right="${pair.right}" data-distinct="${!pair.distinct}">
        ${icon(pair.distinct ? 'refresh' : 'check',16)}${pair.distinct ? 'আবার যাচাই করুন' : 'আলাদা হিসেবে রাখুন'}
      </button>
    </div>
    <div class="compare-grid">${compareListing(pair.left)}${compareListing(pair.right)}</div>
  </article>`;
}

function duplicateResults() {
  const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[\s#-]/g,'');
  const term = normalize(query);
  const contains = id => {
    const row = record('shops',id);
    const market = record('markets',row.marketId);
    return [String(id),row.name,row.phone,row.guide?.alt,row.address,market.name,market.city,
      ...row.productIds.map(pid=>lookup('products',pid))].some(field => field &&
      (normalize(field).includes(term) || (Object.hasOwn(catalogEnglish,field) && normalize(catalogEnglish[field]).includes(term))));
  };
  const matches = state.duplicates.filter(pair =>
    (filter ? (pair.distinct ? 'distinct' : pair.level) === filter : requiresReview(pair)) &&
    (!term || contains(pair.left) || contains(pair.right)));
  document.querySelectorAll('[data-level]').forEach(button => button.setAttribute('aria-pressed',button.dataset.level===filter));
  const size = 6;
  page = Math.max(1,Math.min(page,Math.ceil(matches.length/size)));
  const start = (page-1)*size;
  const info = filter === 'location' ? 'একই ভবনে ভিন্ন পণ্যের তথ্য আলাদা হতে পারে।' :
    filter === 'distinct' ? 'আলাদা হিসেবে রাখা জোড়া এখানে দেখাবে।' : 'মিল পেলেও কোনো তথ্য স্বয়ংক্রিয়ভাবে মুছে ফেলা বা একত্র করা হয় না।';
  $('#result').innerHTML = `<div class="match-note row">${icon('shield',17)}${info}</div>
    ${matches.length ? renderList(matches.slice(start,start+size),duplicateCard) : '<p class="empty-inbox">এই তালিকায় কোনো তথ্য নেই।</p>'}
    ${matches.length > size ? `<div class="pages between"><span>${bn(start+1)}–${bn(Math.min(matches.length,start+size))} / ${bn(matches.length)}</span>
      <div class="row"><button data-page="-1" ${page===1?'disabled':''}>আগের</button>
      <button data-page="1" ${start+size>=matches.length?'disabled':''}>পরবর্তী</button></div></div>` : ''}`;
}

async function reviewDuplicate(button) {
  const {review,right,distinct} = button.dataset;
  button.disabled = true;
  try {
    await request('admin/duplicates','POST',{left:+review,right:+right,distinct:distinct==='true'});
    await refresh();
    toast(distinct==='true' ? 'আলাদা হিসেবে রাখা হয়েছে।' : 'পর্যালোচনার জন্য ফিরিয়ে আনা হয়েছে।');
  } finally { button.disabled = false; }
}

// The draft stays in the browser. Only a deliberate form submission saves it.
function draftMatches(form) {
  const warning = $('#listing-warning',form);
  if (!warning) return [];
  const id = form.dataset.id ? Number(form.dataset.id) : null;
  const draft = {...record('shops',id),...payload(form),id};
  const target = listingDuplicates.identity(draft);
  const unchanged = id !== null && JSON.stringify(target) === JSON.stringify(listingDuplicates.identity(record('shops',id)));
  const matches = [];
  for (const row of state.shops) {
    const pair = listingDuplicates.compare(target,listingDuplicates.identity(row));
    if (!pair || pair.level==='location') continue;
    if (unchanged && state.duplicates.some(p => p.distinct && involvesShop(p,id) && involvesShop(p,row.id))) continue;
    matches.push({row,pair});
  }
  const link = $('[data-show-matches]',form);
  link.hidden = warning.hidden = !matches.length;
  if (!matches.length) { warning.innerHTML = ''; return []; }
  $('b',link).textContent = bn(matches.length);
  warning.innerHTML = `<strong class="row">${icon('warning',17)}সম্ভাব্য ডুপ্লিকেট</strong>
    ${renderList(matches,({row,pair}) => `<div class="draft-match">
      <b>#${bn(row.id)} <span>${e(row.name || lookup('markets',row.marketId))}</span></b>
      <div>${e(lookup('markets',row.marketId))}${row.phone ? ' · '+e(row.phone) : ''}</div>
      ${reasonTags(pair)}
      ${statusOf(row)==='published' ? `<a class="link" href="/#shop/${row.id}" target="_blank" rel="noopener">বিস্তারিত দেখুন ${icon('external',13)}</a>` : badge('hidden')}
    </div>`)}`;
  return unchanged ? [] : matches;
}
