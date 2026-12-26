'use strict';

Object.assign(paths,{
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  product:'<path d="M3 7l9-5 9 5v10l-9 5-9-5V7zm0 0l9 5 9-5m-9 5v10M7 5l9 5"/>',
  chart:'<path d="M4 20V10m8 10V4m8 16v-7"/>',
  shop:'<path d="M4 11v9h16v-9M5 4h14l3 6a3.3 3.3 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 10l3-6zM9 20v-5h6v5"/>',
  settings:'<path d="M3 6h5m4 0h9M3 18h9m4 0h5"/><circle cx="10" cy="6" r="2.5"/><circle cx="14" cy="18" r="2.5"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  external:'<path d="M14 4h6v6M11 13l9-9M10 5H4v15h15v-6"/>',
  edit:'<path d="M4 16 16 4l4 4L8 20H4v-4zM14 6l4 4"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  refresh:'<path d="M21 5v6h-6M3 19v-6h6M20 10a8 8 0 0 0-14-3M4 14a8 8 0 0 0 14 3"/>',
  exit:'<path d="M10 4H4v16h6m0-8h11m-5-5 5 5-5 5"/>',
  inbox:'<path d="M3 12 6 4h12l3 8v8H3v-8zm0 0h5l2 3h4l2-3h5"/>'
});

initLanguage();
const root = $('#admin');
const editor = $('#editor');
const sections = {
  overview:['ড্যাশবোর্ড','grid'],
  categories:['ক্যাটাগরি','grid','ক্যাটাগরি'],
  products:['পণ্য','product','পণ্য'],
  markets:['মার্কেট','pin','মার্কেট'],
  shops:['দোকান ও উৎস','shop','দোকান'],
  quality:['তথ্যের মান','chart'],
  duplicates:['ডুপ্লিকেট যাচাই','copy'],
  users:['ব্যবহারকারী','people'],
  suppliers:['সরবরাহকারীরা','warehouse'],
  community:['কমিউনিটির আবেদন','inbox'],
  contact:['যোগাযোগের বার্তা','mail'],
  settings:['সাইট সেটিংস','settings']
};
const roles = ['ছোট ও মাঝারি উদ্যোক্তা','প্রোডাক্ট ইমপোর্টার','ম্যানুফ্যাকচারিং কারখানা'];
const topics = ['সাধারণ প্রশ্ন','ভুল তথ্য জানান','নতুন ঠিকানা পাঠান','অন্য কিছু'];
const statusText = {new:'নতুন',approved:'অনুমোদিত',rejected:'প্রত্যাখ্যাত',read:'পঠিত',resolved:'সমাধান হয়েছে',
  published:'প্রকাশিত',hidden:'অপ্রকাশিত',active:'সক্রিয়',inactive:'স্থগিত',admin:'অ্যাডমিন',member:'সদস্য'};
const workflows = {suppliers:['new','active','inactive','rejected'],community:['new','approved','rejected'],contact:['new','read','resolved']};
const e = escapeHTML;
let state,section,query='',filter='',page=1,timeout;
const perPage = 10;
const isInbox = key => Object.hasOwn(workflows,key);
const rowsFor = key => isInbox(key) && key!=='suppliers' ? state.submissions.filter(r => r.kind === key) : state[key];
const record = (key,id) => rowsFor(key).find(row => row.id === id);
const lookup = (key,id) => record(key,id)?.name || '—';
const linked = ids => ids.map(id => lookup('products',id)).join(', ');
const pending = kind => rowsFor(kind).filter(r => r.status === 'new').length;
const admin = () => record('users',state.adminId);
const badge = status => `<span class="badge-status ${status}">${statusText[status]}</span>`;
function statusOf(row) {
  if (row.status) return row.status;
  if ('active' in row) return row.active ? 'active' : 'inactive';
  if (!row.published) return 'hidden';
  if ('categoryId' in row && !record('categories',row.categoryId)?.published) return 'hidden';
  if ('marketId' in row) {
    if (!record('markets',row.marketId)?.published) return 'hidden';
    if (!row.productIds.some(id => statusOf(record('products',id)) === 'published')) return 'hidden';
  }
  return 'published';
}
const date = value => new Intl.DateTimeFormat('bn-BD',{day:'numeric',month:'short',year:'numeric'}).format(value ? new Date(value.replace(' ','T')+'Z') : new Date());
const actionBtn = (path,label,attributes) => `<button class="tool" title="${label}" aria-label="${label}" ${attributes}>${icon(path,18)}</button>`;
const addBtn = key => `<button class="btn" data-add="${key}">${icon('plus',18)}নতুন ${sections[key][2]}</button>`;
const publicLink = `<a class="public-link row" href="/" target="_blank" rel="noopener" aria-label="ওয়েবসাইট দেখুন"><span>ওয়েবসাইট দেখুন</span> ${icon('external',16)}</a>`;

async function request(action,method='GET',body) {
  const options = {method,cache:'no-store'};
  if (body) {
    options.headers = {'Content-Type':'application/json'};
    options.body = JSON.stringify(body);
  }
  let response;
  try { response = await fetch('/api/'+action,options); }
  catch { throw new Error('সার্ভারের সাথে সংযোগ হয়নি। আবার চেষ্টা করুন।'); }
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 403 && (action === 'admin' || action.startsWith('admin/')) && state) showLogin(false);
    throw new Error(data.error || 'অনুরোধ সফল হয়নি।');
  }
  return data;
}

function toast(message) {
  clearTimeout(timeout);
  $('#notice').textContent = message;
  timeout = setTimeout(() => $('#notice').textContent = '',3500);
}

function showLogin(setup) {
  state = null;
  document.title = 'Enterprisers — অ্যাডমিন';
  editor.close();
  editor.innerHTML = '';
  root.innerHTML = `<main class="access">
    <div class="access-art">
      <a class="brand" href="/"><img src="/assets/logo-light.svg" alt="">Enterprisers</a>
      <div><div class="access-tag">${icon('shield',17)} অ্যাডমিন প্যানেল</div>
        <h1>পাইকারি বাজারের তথ্য<br><span class="mint">এক জায়গায় রাখুন।</span></h1>
        <p>পণ্য ও দোকানের তথ্য হালনাগাদ করুন, নতুন আবেদন দেখুন এবং উদ্যোক্তাদের বার্তা পড়ুন।</p>
      </div>
      <div class="city-art" aria-hidden="true"></div>
    </div>
    <div class="access-form"><form id="access" method="post" data-auth="${setup ? 'setup' : 'admin-login'}">
      ${languageSwitch()}
      <span class="tile">${icon(setup ? 'shield' : 'profile',26)}</span>
      <h2>${setup ? 'প্রথম অ্যাডমিন তৈরি করুন' : 'আবার স্বাগতম'}</h2>
      ${setup ? `<p>প্রকল্পের <code>.data/admin-setup.txt</code> ফাইল থেকে ব্যক্তিগত কোডটি এখানে দিন।</p>
        <label>সেটআপ কোড<input name="code" required type="password" autocomplete="off" placeholder="একবার ব্যবহারযোগ্য কোড"></label>
        <label>আপনার নাম<input name="name" required maxlength="150" autocomplete="name" placeholder="পূর্ণ নাম"></label>` :
        '<p>ড্যাশবোর্ড দেখতে আপনার অ্যাডমিন একাউন্টে লগইন করুন।</p>'}
      <label>মোবাইল নম্বর বা ইমেইল<input required type="text" name="contact" autocomplete="username" placeholder="নম্বর বা ইমেইল দিন"></label>
      <label>পাসওয়ার্ড<input name="password" type="password" minlength="8" maxlength="128" autocomplete="${setup ? 'new-password' : 'current-password'}" placeholder="কমপক্ষে ৮টি অক্ষর" required></label>
      <div role="alert" class="problem"></div>
      <button class="btn" type="submit">${setup ? 'অ্যাডমিন তৈরি করুন' : 'লগইন করুন'} ${arrow}</button>
      ${setup ? '' : '<a class="link" href="/#login/reset">পাসওয়ার্ড ভুলে গেছেন?</a>'}
      <a class="link" href="/">${icon('back',17)} হোমে ফিরুন</a>
    </form></div></main>`;
}

function nav(keys) {
  return renderList(keys,key => {
    const [label,path] = sections[key];
    const count = key==='quality' ? qualityCount() : key==='duplicates' ? pairCount() : isInbox(key) && pending(key);
    return `<a href="#${key}" ${section === key ? 'aria-current="page"' : ''}>${icon(path,20)}${label}
      ${count ? `<small>${bn(count)}</small>` : ''}</a>`;
  });
}

function shell() {
  const name = e(admin().name);
  return `<button id="scrim" aria-label="মেনু বন্ধ করুন" data-toggle></button>
    <aside id="sidebar">
      <a class="brand" href="#overview"><img src="/assets/logo-light.svg" alt="">Enterprisers</a>
      <nav aria-label="অ্যাডমিন মেনু">${nav(['overview'])}
        <h3>ডিরেক্টরি</h3>${nav(['categories','products','markets','shops','quality','duplicates'])}
        <h3>পরিচালনা</h3>${nav(['users','suppliers','community','contact','settings'])}
      </nav>
      <div class="side-account">
        <span class="avatar">${e(admin().name.slice(0,1).toUpperCase())}</span>
        <div><strong translate="no">${name}</strong><small>অ্যাডমিন</small></div>
        ${actionBtn('exit','লগআউট','id="signout"')}
      </div>
    </aside>
    <div class="workspace">
      <header class="admin-bar between"><div class="row">
        ${actionBtn('menu','মেনু খুলুন','data-toggle aria-controls="sidebar"')}
        <span>অ্যাডমিন প্যানেল</span>${next}<b>${sections[section][0]}</b></div>
        <div class="row">${languageSwitch()}${actionBtn('refresh','তথ্য হালনাগাদ করুন','data-refresh')}${publicLink}</div>
      </header>
      <main class="content" id="content"></main>
    </div>`;
}

function summaryCard(key,number,note) {
  const [title,path] = sections[key];
  return `<a href="#${key}" class="metric card ${key}"><div class="between">
    <span class="tile">${icon(path,22)}</span>${icon('external',16)}</div>
    <div class="row"><strong>${bn(number)}</strong>${title}</div>
    <p>${note}</p></a>`;
}
function heading(title,subtitle,action='') {
  return `<div class="page-heading between"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
}
const more = key => `<a class="link" href="#${key}">সব দেখুন ${icon('arrow',16)}</a>`;

function overview() {
  const counts = state.categories.map(c => ({name:c.name,n:state.products.filter(p => p.categoryId === c.id).length}))
    .sort((a,b) => b.n-a.n).slice(0,6);
  const visible = key => bn(state[key].filter(r => r.published).length);
  const awaiting = pending('suppliers') + pending('community') + pending('contact');
  const latest = [...state.submissions,...state.suppliers.filter(r=>r.draft?.claimId!=null).map(r=>({...r,kind:'suppliers'}))].sort((a,b)=>b.created.localeCompare(a.created));
  return `${heading('ড্যাশবোর্ড',date()+' · ডিরেক্টরির বর্তমান অবস্থা',addBtn('products'))}
    <div class="metrics">
      ${summaryCard('products',state.products.length,bn(state.categories.length)+'টি ক্যাটাগরিতে')}
      ${summaryCard('markets',state.markets.length,visible('markets')+'টি প্রকাশিত')}
      ${summaryCard('shops',state.shops.length,bn(state.shops.filter(s => !isVerified(s)).length)+'টি যাচাই বাকি')}
      ${summaryCard('users',state.users.length,bn(state.users.filter(u => u.active).length)+'টি সক্রিয় একাউন্ট')}
    </div>
    <div class="review-links">${qualityNotice()}${duplicateNotice()}</div>
    <div class="overview-grid">
      <section class="box card"><header class="between"><h2>ক্যাটাগরি অনুযায়ী পণ্য</h2>${more('categories')}</header>
        <div class="chart">${counts.length ? renderList(counts,r => `<div><span>${e(r.name)}</span>
          <progress value="${r.n}" max="${counts[0].n || 1}" aria-label="${e(r.name)}"></progress><b>${bn(r.n)}</b></div>`) : 'ক্যাটাগরি যোগ করুন।'}
        </div>
      </section>
      <section class="box card inbox-box"><header class="between"><h2>ইনবক্স</h2><span class="total-new">${bn(awaiting)}টি নতুন</span></header>
        ${renderList(['suppliers','community','contact'],key => `<a class="between inbox-link" href="#${key}">
          <span class="row">${icon(sections[key][1],19)}${key==='suppliers' ? 'মালিকানার আবেদন' : sections[key][0]}</span><b>${bn(pending(key))} ${next}</b></a>`)}
        ${latest.length ? renderList(latest.slice(0,2),r => `<button class="between compact" data-edit="${r.kind}" data-id="${r.id}"><strong translate="no">${e(r.name)}</strong>${badge(r.status)}</button>`)
          : `<div class="empty-inbox">${icon('inbox',30)}<b>ইনবক্স খালি</b><small>নতুন আবেদন ও বার্তা এখানে দেখাবে।</small></div>`}
      </section>
    </div>
    <section class="box card"><header class="between"><h2>সম্প্রতি যুক্ত দোকান</h2>${more('shops')}</header>
      ${table('shops',state.shops.slice(-5).reverse())}</section>`;
}

const columns = {
  categories:['ক্যাটাগরি','পণ্যের সংখ্যা','অবস্থা'],
  products:['পণ্যের নাম','ক্যাটাগরি','দোকান','অবস্থা'],
  markets:['মার্কেট','শহর','দোকান','অবস্থা'],
  shops:['দোকান','মার্কেট','পণ্য','যাচাই','অবস্থা'],
  users:['নাম','মোবাইল বা ইমেইল','ভূমিকা','অবস্থা'],
  suppliers:['আবেদনকারী','দোকান','ধরন','তারিখ','অবস্থা'],
  community:['আবেদনকারী','পরিচয়','পণ্য','তারিখ','অবস্থা'],
  contact:['প্রেরক','বিষয়','বার্তা','তারিখ','অবস্থা']
};

function cells(key,r) {
  const primary = (name,sub='') => `<button class="record-name" data-edit="${key}" data-id="${r.id}">${listingThumb(r)}${e(name)}</button>${sub ? `<small>${e(sub)}</small>` : ''}`;
  const name = primary(r.name);
  const status = badge(statusOf(r)) + (r.published && statusOf(r)==='hidden' ? '<small>সংযুক্ত তথ্য অপ্রকাশিত</small>' : '');
  const related = (field,id) => bn(state.shops.filter(row => field === 'products' ? row.productIds.includes(id) : row.marketId === id).length);
  switch(key) {
    case 'categories': return [name,bn(state.products.filter(p => p.categoryId === r.id).length),status];
    case 'products': return [primary(r.name,r.featured ? 'জনপ্রিয়' : ''),e(lookup('categories',r.categoryId)),related(key,r.id),status];
    case 'markets': return [primary(r.name,r.address),e(r.city),related(key,r.id),status];
    case 'shops': return [primary(r.name || lookup('markets',r.marketId),r.phone || r.note) +
      (flaggedShop(r.id) ? '<small class="match-label">সম্ভাব্য ডুপ্লিকেট</small>' : ''),
      e(lookup('markets',r.marketId)),e(linked(r.productIds)),isVerified(r) ? `<span class="badge-status verified">${icon('shield',15)} যাচাইকৃত</span><br><small>${bn(r.verified)}</small>` : 'যাচাই বাকি',status];
    case 'suppliers': return [primary(r.name,r.contact),e(r.draft?.name || lookup('shops',r.shopId)),supplierKind(r),date(r.created),status];
    case 'users': return [primary(r.name,r.id === state.adminId ? 'আপনি' : state.suppliers.some(s=>s.userId===r.id && s.shopId!=null) ? 'সরবরাহকারী' : ''),e(r.contact),statusText[r.role],status];
    default: return [primary(r.name,r.contact),key==='contact' ? topics[r.subject] : roles[r.subject],
      e(key==='contact' ? r.message : r.detail),date(r.created),status];
  }
}

function table(key,rows) {
  if (!rows.length) return `<div class="empty-inbox">${icon('inbox',32)}এই তালিকায় কোনো তথ্য নেই।</div>`;
  return `<div class="table-scroll"><table><thead><tr>${renderList(columns[key],title => `<th>${title}</th>`)}<th>কাজ</th></tr></thead>
    <tbody>${renderList(rows,r => `<tr>${renderList(cells(key,r),(value,i) => `<td data-label="${columns[key][i]}"><div ${(isInbox(key) && (!i || (i===2 && key!=='suppliers'))) || (key === 'users' && !i) ? 'translate="no"' : ''}>${value}</div></td>`)}
      <td><div class="actions">${actionBtn(isInbox(key) ? 'next' : 'edit',isInbox(key) ? 'বিস্তারিত দেখুন' : 'সম্পাদনা',`data-edit="${key}" data-id="${r.id}"`)}
        ${sections[key][2] ? actionBtn('trash','মুছুন',`data-delete="${key}" data-id="${r.id}"`) : ''}</div></td></tr>`)}
    </tbody></table></div>`;
}

function filters(key) {
  const states = isInbox(key) ? workflows[key] : key==='users' ? ['active','inactive','admin','member'] : ['published','hidden'];
  const related = key==='products' ? state.categories : key==='shops' ? state.markets : [];
  return `<option value="">সব দেখুন</option>${renderList(states,s => `<option value="${s}">${statusText[s]}</option>`)}
    ${key==='shops' ? '<option value="duplicates">সম্ভাব্য ডুপ্লিকেট</option><option value="verified">যাচাইকৃত</option><option value="pending">যাচাই বাকি</option>' : ''}
    ${renderList(related,r => `<option value="id-${r.id}">${e(r.name)}</option>`)}`;
}

function listPage() {
  const [title,,item] = sections[section];
  const description = 'মোট '+bn(rowsFor(section).length)+'টি' + (isInbox(section) ? ' · '+bn(pending(section))+'টি নতুন' : '');
  return `${heading(title,description,item ? addBtn(section) : '')}${section==='shops' ? duplicateNotice() : ''}<section class="box card">
    <div class="toolbar between"><label class="search-field">${icon('search',19)}<input type="search" aria-label="খুঁজুন" placeholder="নাম বা তথ্য দিয়ে খুঁজুন" id="find"></label>
      <select id="filter" aria-label="ফিল্টার">${filters(section)}</select></div>
    <div id="result"></div></section>`;
}

function result() {
  if (section==='quality') return qualityResults();
  if (section==='duplicates') return duplicateResults();
  const key = section;
  const list = rowsFor(key).filter(r => {
    const verification = key === 'shops' && (isVerified(r) ? 'verified' : 'pending');
    if (key==='shops' && filter==='duplicates') {
      if (!flaggedShop(r.id)) return false;
    } else if (filter && ![statusOf(r),r.role,verification,'id-'+(r.categoryId ?? r.marketId)].includes(filter)) return false;
    const extras = key==='shops' ? [lookup('markets',r.marketId),linked(r.productIds)] :
      key==='products' ? [lookup('categories',r.categoryId)] : key==='suppliers' ? [r.draft?.name,lookup('shops',r.shopId)] : isInbox(key) ? [(key==='community' ? roles : topics)[r.subject]] : [];
    const fields = [...Object.values(r),...extras];
    return fields.some(value => [String(value),catalogEnglish[value] || ''].some(label =>
      String(label).toLowerCase().normalize().includes(query)));
  });
  if (sections[key][2]) list.reverse();
  page = Math.max(1,Math.min(page,Math.ceil(list.length/perPage)));
  const offset = (page-1)*perPage;
  $('#result').innerHTML = table(key,list.slice(offset,offset+perPage)) + (!list.length ? '' : `<div class="between pages">
    <span>${bn(offset+1)}–${bn(Math.min(offset+perPage,list.length))} / ${bn(list.length)}</span>
    <div class="row"><button data-page="-1" ${page===1 ? 'disabled' : ''}>আগের</button>
      <button data-page="1" ${offset+perPage>=list.length ? 'disabled' : ''}>পরবর্তী</button></div></div>`);
}

function draw(reset = false) {
  if (reset) { query=''; filter=''; qualityScope=''; page=1; }
  state.quality ??= listingQuality.scan(state.shops,state.markets);
  state.duplicates ??= listingDuplicates.scan(state.shops);
  const route = location.hash.slice(1);
  section = Object.hasOwn(sections,route) ? route : 'overview';
  document.title = sections[section][0]+' — '+state.settings.siteName;
  root.classList.remove('expanded');
  root.innerHTML = shell();
  $('#content').innerHTML = section === 'overview' ? overview() : section === 'settings' ? settingsForm() :
    section === 'quality' ? qualityPage() : section === 'duplicates' ? duplicatesPage() : listPage();
  if ($('#result')) {
    $('#find').value = query;
    $('#filter').value = filter;
    result();
  }
}

async function connect() {
  try {
    const user = (await request('session')).user;
    if (!user?.admin) return showLogin((await request('setup')).available);
    state = await request('admin');
    draw(true);
  } catch (err) {
    root.innerHTML = `<p class="loading">${e(err.message)} <button class="link" data-retry>আবার চেষ্টা করুন</button></p>`;
  }
}

document.addEventListener('input',event => {
  if (event.target.id !== 'find') return;
  query = event.target.value.trim().normalize().toLowerCase();
  page=1;
  result();
});
document.addEventListener('change',event => {
  if (event.target.id === 'quality-scope') qualityScope = event.target.value;
  else if (event.target.id === 'filter') filter = event.target.value;
  else return;
  page=1;
  result();
});
window.addEventListener('hashchange',() => {
  editor.close();
  if (state) { draw(true); window.scrollTo(0,0); }
});
window.addEventListener('pageshow',event => { if (event.persisted) connect(); });
window.addEventListener('focus',async () => {
  if (!state) return;
  try {
    const {user} = await request('session');
    if (!user?.admin) showLogin(false);
  } catch { toast('সার্ভার সংযোগ পরীক্ষা করুন।'); }
});
document.addEventListener('DOMContentLoaded',connect);
