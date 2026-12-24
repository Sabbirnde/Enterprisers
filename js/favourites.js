'use strict';

// Guest IDs belong to this browser. Account favourites only live in memory
// here and are read from the current server session on each visit.
const guestKey = 'guest-favourites';
const favouriteSignal = 'favourites-changed';
let savedRoutes = new Set();
let guestRoutes = [];
let favouriteOwner = null;
let savingFavourite = false;
let pendingFavourites = Promise.resolve();
let favouriteRevision = 0;

function visibleFavourites(routes) {
  const available = new Set(directory.filter(item => item.kind==='shop' || item.kind==='product').map(item=>item.route));
  return [...new Set(routes)].filter(route => available.has(route));
}

function readGuestRoutes() {
  return [...new Set(readList(guestKey))].filter(route =>
    typeof route === 'string' && /^(shop|product)\/(0|[1-9]\d*)$/.test(route));
}

function writeGuestRoutes(routes) {
  guestRoutes = routes;
  try {
    localStorage.setItem(guestKey,JSON.stringify(routes));
    return true;
  } catch { return false; }
}

function signalFavourites() {
  try { localStorage.setItem(favouriteSignal,String(Date.now())); } catch { /* Private browsing */ }
}

function useFavourites(account,data) {
  user = account;
  favouriteOwner = data?.owner ?? null;
  savedRoutes = new Set(visibleFavourites(account ? data.routes : guestRoutes));
}

async function loadFavourites(account) {
  const revision = ++favouriteRevision;
  let data;
  if (account) {
    try { data = await api('favourites'); }
    catch (error) {
      if (error.status !== 401) throw error;
      account = null;
    }
  }
  if (revision === favouriteRevision) useFavourites(account,data);
}

function favouriteLink() {
  return `<a class="favourite-nav square" href="#favourites" aria-label="পছন্দের তালিকা" title="পছন্দের তালিকা">
    ${icon('heart',21)}<span data-saved-count ${savedRoutes.size ? '' : 'hidden'}>${bn(savedRoutes.size)}</span></a>`;
}

function favouriteLabel(route,saved) {
  if (saved) return 'পছন্দের তালিকা থেকে সরান';
  return route.startsWith('shop/') ? 'দোকানটি পছন্দের তালিকায় রাখুন' : 'পণ্যটি পছন্দের তালিকায় রাখুন';
}

function favouriteButton(route,withLabel = false) {
  const saved = savedRoutes.has(route);
  const label = favouriteLabel(route,saved);
  return `<button type="button" class="favourite-toggle ${withLabel ? 'save-label' : ''}" data-favourite="${route}"
      aria-pressed="${saved}" title="${label}" aria-label="${label}">
      ${icon('heart',20)}${withLabel ? `<span>${saved ? 'রাখা হয়েছে' : 'তালিকায় রাখুন'}</span>` : ''}
    </button>`;
}

function saveableCard(route,link) {
  return `<div class="saveable-card">${link}${favouriteButton(route)}</div>`;
}

function favouritesPage(filter) {
  const entries = new Map(directory.map(entry=>[entry.route,entry]));
  const all = [...savedRoutes].map(route=>entries.get(route)).filter(Boolean);
  const tabs = [['','সব',all],['shops','দোকান ও ঠিকানা',all.filter(r=>r.kind==='shop')],
    ['products','পণ্য',all.filter(r=>r.kind==='product')]];
  const [selected,,rows] = tabs.find(([key])=>key===filter) || tabs[0];
  const guestCount = user && visibleFavourites(guestRoutes).length;
  return `<section class="saved-head"><div class="wrap">
    ${crumbs(titleFor.favourites)}
    <div class="between">
      <div><h1>${titleFor.favourites}</h1>
        <p>${user ? 'লগইন করলেই আপনার পছন্দের দোকান ও পণ্য এখানে পাবেন।' :
          'এই তালিকা শুধু এই ব্রাউজারে থাকে। অন্য ডিভাইসে দেখতে লগইন করে তালিকাটি একাউন্টে নিন।'}</p>
      </div>
      ${user ? '<a class="btn outline" href="#search">আরও খুঁজুন</a>' : '<a class="btn" href="#login/signin/favourites">লগইন করুন</a>'}
    </div>
    </div></section>
    <div class="wrap saved-body">
      ${guestCount ? `<section class="saved-import card between">
        <div><b>এই ব্রাউজারের পছন্দ</b>
        <p>লগইনের আগে রাখা দোকান ও পণ্য এই একাউন্টে নিতে পারেন। এরপর সেগুলো ব্রাউজারের তালিকা থেকে সরে যাবে।</p></div>
        <button type="button" data-import-favourites class="btn">একাউন্টে নিন <span>(${bn(guestCount)})</span></button>
      </section>` : ''}
      <nav class="saved-tabs" aria-label="পছন্দের তালিকা">
        ${renderList(tabs,([key,label,items]) => `<a href="#favourites${key ? '/'+key : ''}" ${selected===key ? 'aria-current="page"' : ''}>
          <span>${label}</span><b>${bn(items.length)}</b></a>`)}
      </nav>
      ${rows.length ? `<div class="three saved-grid">${renderList(rows,searchResult)}</div>` :
        `<div class="card saved-empty">
          ${tile('heart',30)}
          <h2>${all.length ? 'এই বিভাগে এখনও কিছু রাখেননি' : 'আপনার পছন্দের তালিকা খালি'}</h2>
          <p>দোকান বা পণ্যের পাশে হৃদয় চিহ্নে চাপ দিয়ে এখানে রাখুন।</p>
          <a class="btn" href="#search">ঠিকানা খুঁজুন ${arrow}</a>
          <a class="btn outline" href="#categories">সব ক্যাটাগরি দেখুন</a>
        </div>`}
    </div>`;
}

function displayFavourites() {
  document.querySelectorAll('[data-saved-count]').forEach(node => {
    node.hidden = !savedRoutes.size;
    node.textContent = bn(savedRoutes.size);
  });
  if (currentPage === 'favourites') {
    const focused = document.activeElement;
    const index = [...document.querySelectorAll('.saved-grid [data-favourite]')].indexOf(focused);
    $('main.favourites').innerHTML = favouritesPage(location.hash.split('/')[1]);
    if (index >= 0) {
      const buttons = document.querySelectorAll('.saved-grid [data-favourite]');
      (buttons[Math.min(index,buttons.length-1)] || $('.saved-tabs [aria-current]')).focus({preventScroll:true});
    }
  }
  document.querySelectorAll('[data-favourite]').forEach(button => {
    const route = button.dataset.favourite;
    const saved = savedRoutes.has(route);
    if (button.getAttribute('aria-pressed') === String(saved)) return;
    const label = favouriteLabel(route,saved);
    button.setAttribute('aria-pressed',saved);
    button.setAttribute('aria-label',label);
    button.title = label;
    if ($('span',button)) $('span',button).textContent = saved ? 'রাখা হয়েছে' : 'তালিকায় রাখুন';
  });
}

async function refreshPersonalList() {
  if (savingFavourite || !currentPage || !hasServer) return;
  const owner = favouriteOwner;
  const previous = [...savedRoutes];
  const revision = favouriteRevision;
  const {user:account} = await api('session');
  if (revision !== favouriteRevision || savingFavourite) return;
  await loadFavourites(account);
  if (owner === favouriteOwner && previous.join() === [...savedRoutes].join()) return;
  if (owner !== favouriteOwner) {
    if (currentPage === 'login' || currentPage === 'supplier') return render();
    const title = currentPage === 'product' ? products[Number(location.hash.split('/')[1])] : titleFor[currentPage];
    $('.topbar').outerHTML = header(currentPage,title || '');
  }
  displayFavourites();
}

// Serialize quick taps so each update sees the result of the previous one.
// Never carry queued edits across a change of account.
function saveFavourite(route) {
  const owner = favouriteOwner;
  pendingFavourites = pendingFavourites.then(() => {
    if (owner === favouriteOwner) return changeFavourite(route);
  }).catch(() => notify('তালিকা হালনাগাদ করা যায়নি।'));
  return pendingFavourites;
}

async function changeFavourite(route) {
  const importing = !route;
  const routes = visibleFavourites(importing ? guestRoutes : [route]);
  if (!routes.length || (importing && !user)) return;
  const saved = importing || !savedRoutes.has(route);
  let persistent = true;
  savingFavourite = true;
  const revision = ++favouriteRevision;
  try {
    if (user) {
      const data = await api('favourites',{owner:favouriteOwner,routes,saved});
      if (revision !== favouriteRevision) return;
      savedRoutes = new Set(visibleFavourites(data.routes));
      if (importing) persistent = writeGuestRoutes(guestRoutes.filter(r=>!routes.includes(r)));
      signalFavourites();
    } else {
      const next = guestRoutes.filter(value=>value!==route);
      if (saved) next.unshift(route);
      persistent = writeGuestRoutes(next);
      savedRoutes = new Set(visibleFavourites(next));
    }
    displayFavourites();
    notify(!persistent ? 'ব্রাউজারের তালিকা সংরক্ষণ করা যায়নি।' : importing ? 'পছন্দের তালিকা একাউন্টে নেওয়া হয়েছে।' :
      saved ? 'পছন্দের তালিকায় রাখা হয়েছে।' : 'পছন্দের তালিকা থেকে সরানো হয়েছে।');
  } catch (error) {
    notify(error.message);
    if (error.status===401 || error.status===409) {
      savingFavourite = false;
      await refreshPersonalList().catch(()=>notify('তালিকা হালনাগাদ করা যায়নি।'));
    }
  } finally { savingFavourite = false; }
}

function initFavourites() {
  guestRoutes = readGuestRoutes();
  const refresh = () => refreshPersonalList().catch(()=>notify('তালিকা হালনাগাদ করা যায়নি।'));
  document.addEventListener('visibilitychange',() => {
    if (!document.hidden) refresh();
  });
  window.addEventListener('storage',event => {
    if (event.key===guestKey || event.key===null) {
      guestRoutes = readGuestRoutes();
      if (!user) useFavourites(null);
      displayFavourites();
    }
    if (event.key===favouriteSignal) refresh();
  });
}
