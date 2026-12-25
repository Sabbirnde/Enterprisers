'use strict';

initLanguage();
const app = $('#app');
const overlay = $('#overlay');
const smallScreen = matchMedia('(max-width:960px)');
const hasServer = location.protocol === 'http:' || location.protocol === 'https:';
let currentPage = '';
let noticeTimer;

function readList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
function storeList(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing */ }
}
let checkedItems = checklist.map((_,i) => i).filter(i => readList('checks').includes(i));
let viewed = readList('viewed-products');
let recent = readList('recent').filter(route => directory.some(r => r.route === route)).slice(0,5);

function notify(text) {
  clearTimeout(noticeTimer);
  $('#notice').textContent = text;
  noticeTimer = setTimeout(() => $('#notice').textContent = '',3200);
}

function openPanel(type, arg) {
  if (type === 'search') {
    const query = $('#home-search input')?.value.trim();
    if (currentPage === 'search') {
      if (overlay.open) overlay.close();
      $('#directory-search input').focus();
      return;
    }
    visit(query ? 'search?query=' + encodeURIComponent(query) : 'search');
    return;
  }
  const views = {
    menu, catalog:() => catalog(arg),
    photo:() => `<header class="between"><h2 id="overlay-title">${escapeHTML($('img',arg).alt)}</h2>
      <button class="square" data-close aria-label="বন্ধ করুন">${icon('close')}</button></header>
      <img class="photo-full" alt="" src="/api/images/${Number(arg.dataset.photo)}">`,
    filters:() => `<header class="between"><h2 id="overlay-title">ফিল্টার</h2>
      <button class="square" data-close aria-label="বন্ধ করুন">${icon('close')}</button></header>
      <div class="wrap">${areaFilters()}<div class="catalog-list"></div></div>`
  };
  overlay.classList.toggle('photo-viewer',type==='photo');
  overlay.innerHTML = views[type]();
  if (!overlay.open) overlay.showModal();
  overlay.scrollTop = 0;
  if (type === 'filters') {
    const region = $('.list-controls [aria-pressed=true]');
    if (region) selectRegion(+region.dataset.region);
    else $('.filters',overlay).hidden = true;
    const group = groups.find(g => g.items.includes(products[+location.hash.split('/')[1]]));
    if (group) $('.catalog-list',overlay).innerHTML = `<h3>${group.name}</h3>${renderList(group.items,productLink)}`;
  }
}

function goTo(id) {
  const target = document.getElementById(id);
  if (target) target.scrollIntoView({block:'start'});
}

function setActiveTab(active) {
  document.querySelectorAll('[data-tab]').forEach(tab => {
    if (tab.dataset.tab === active) tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  });
}

function updateDots() {
  const track = $('#how .swipe');
  const last = track.scrollWidth - track.clientWidth;
  const index = last > 0 ? Math.round(track.scrollLeft / last * (steps.length - 1)) : 0;
  document.querySelectorAll('[data-slide]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.slide === index));
}

function render() {
  closeMap();
  if (overlay.open) overlay.close();
  const [path,query] = location.hash.slice(1).split('?');
  const [key,arg,sub,shop] = path.split('/');
  const id = /^\d+$/.test(arg) ? Number(arg) : null;
  const marketIndex = hubs.findIndex(h => h.id === id);
  const pages = {
    home,map:mapPage,search:searchPage,shop:() => shopPage(id),favourites:() => favouritesPage(arg),
    product:() => productPage(id),
    hubs:() => hubPage(marketIndex >= 0 ? marketIndex : null),
    supplier:() => supplierPage(arg),
    community:communityPage,
    caution:cautionPage,
    contact:() => contactPage(arg),
    login:() => accountPage(['reset','signup','password'].includes(arg) ? arg : '')
  };
  const page = Object.hasOwn(pages,key) && (key !== 'product' || products[id]) ? key : 'home';
  const title = page === 'product' ? products[id] : titleFor[page] ||
    (page === 'login' ? (user ? 'প্রোফাইল' : 'লগইন') : 'পাইকারি সোর্সিং গাইড');
  const listing = page === 'shop' && shopsById.get(id);
  const pageName = listing ? listing.rawName || hubs.find(h => h.id === listing.marketId).rawName :
    page === 'product' ? items.find(item => item.id === id).rawName : title;
  document.title = pageName + ' — ' + siteName;
  const keepHome = currentPage === 'home' && page === 'home';
  if (page === 'product') rememberProduct(id);
  if (!keepHome) {
    app.innerHTML = header(page,title) + `<main class="${page === 'shop' ? 'shop-page' : page}">${pages[page]()}</main>` + footer(page);
  }
  currentPage = page;
  setActiveTab(page === 'product' || key === 'categories' ? 'categories' : page);
  if (page === 'home' && !keepHome) $('#how .swipe').addEventListener('scroll',updateDots);
  if (page === 'supplier' && user && !user.admin) loadSupplier(new URLSearchParams(query));
  if (page === 'caution') updateProgress();
  if (page === 'map') initMapPage(new URLSearchParams(query));
  if (page === 'shop' && listing) inlineMap({near:id});
  if (page === 'hubs' && hubs.length) inlineMap({market:hubs[marketIndex>=0?marketIndex:0].id});
  if (page === 'search') initSearch(new URLSearchParams(query));
  if (page === 'contact') {
    updateTopic();
    const reported = arg === 'report' && shopsById.get(Number(sub));
    if (reported) {
      const market = hubs.find(h => h.id === reported.marketId);
      $('#place-field input').value = ('#'+reported.id+' · '+[reported.rawName,market.rawName,market.rawCity].filter(Boolean).join(', ')).slice(0,150);
    }
  }
  if (page === 'product') {
    $('aside a[href="#product/' + id + '"]').setAttribute('aria-current','page');
    if (areas.length) selectRegion(0);
  }
  let anchor;
  if (['categories','how','support'].includes(key)) anchor = key;
  if (page === 'community' && ['join','who'].includes(arg)) anchor = arg;
  if (page === 'hubs' && marketIndex >= 0) anchor = 'detail';
  if (page === 'contact' && arg) anchor = 'form';
  if (page === 'product' && /^\d+$/.test(sub) && areas.some(a => a.id === Number(sub))) anchor = 'area-' + sub;
  if (page === 'product' && /^\d+$/.test(shop) && areas.some(a => a.shops.some(s => s.id === Number(shop)))) anchor = 'shop-' + shop;
  if (anchor) goTo(anchor);
  else window.scrollTo(0,0);
  if (key === 'menu') openPanel(key);
  if (page === 'search' && history.state?.resultsScroll) window.scrollTo(0,history.state.resultsScroll);
  if (page === 'hubs' && history.state?.district) {
    const i = cities.indexOf(history.state.district);
    if (i > 0) {
      $('#hub-district').value = i;
      selectCity(i);
    }
  }
}

function visit(route) {
  if (overlay.open) overlay.close();
  if ('#' + route === location.hash) render();
  else location.hash = route;
}

function chooseResult(route) {
  history.replaceState({...history.state,resultsScroll:window.scrollY},'');
  recent = [route,...recent.filter(r => r !== route)].slice(0,5);
  storeList('recent',recent);
  visit(route);
}

async function copySupportNumber() {
  const label = $('#copy span');
  try {
    await navigator.clipboard.writeText(supportNumber);
    label.textContent = 'কপি হয়েছে ✓';
    setTimeout(() => label.textContent = 'নম্বর কপি করুন',2500);
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('.payment strong'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    notify('নম্বরটি নির্বাচন করা হয়েছে। কপি করুন।');
  }
}

document.addEventListener('click',event => {
  const el = event.target.closest('button,a');
  if (!el || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const data = el.dataset;
  if (data.favourite) {
    saveFavourite(data.favourite);
  } else if ('importFavourites' in data) {
    saveFavourite();
  } else if ('clearViewed' in data) {
    viewed = [];
    storeList('viewed-products',viewed);
    el.closest('.viewed-products').remove();
  } else if (data.photo) {
    openPanel('photo',el);
  } else if (data.panel) {
    event.preventDefault();
    openPanel(data.panel);
  } else if ('close' in data) {
    overlay.close();
  } else if ('back' in data && history.state?.internal) {
    event.preventDefault();
    history.back();
  } else if (el.matches('a[href^="#"]')) {
    event.preventDefault();
    const route = el.hash.slice(1);
    if (el.matches('[role=option]') || el.closest('#matches,#recent-searches')) chooseResult(route);
    else visit(route);
  } else if ('remove' in data) {
    recent = data.remove === 'all' ? [] : recent.filter(r => r !== data.remove);
    storeList('recent',recent);
    recentSearches();
    if ($('#recent-searches details')) $('#recent-searches details').open = true;
  } else if ('clearSearch' in data) {
    initSearch(new URLSearchParams());
    $('#directory-search input').focus();
    window.scrollTo(0,0);
  } else if (data.limit) {
    updateMatches(+data.limit);
    document.querySelectorAll('#matches .listing-link')[+data.limit - searchStep]?.focus({preventScroll:true});
  } else if (el.id === 'copy-shop') {
    copyShop();
  } else if ('group' in data) {
    if (!smallScreen.matches) return openPanel('catalog', +data.group);
    const expanding = el.getAttribute('aria-expanded') === 'false';
    document.querySelectorAll('[data-group]').forEach(btn => btn.setAttribute('aria-expanded',btn === el && expanding));
    if (el.getBoundingClientRect().top < 60) el.scrollIntoView();
  } else if ('catalog' in data) {
    openPanel('catalog', +data.catalog);
  } else if ('slide' in data) {
    const track = $('#how .swipe');
    track.scrollLeft = data.slide * (track.scrollWidth - track.clientWidth) / (steps.length - 1);
  } else if ('region' in data) {
    const inPanel = overlay.open;
    if (inPanel) overlay.close();
    selectRegion(+data.region);
    if (inPanel) goTo('map');
  } else if (data.scroll) {
    goTo(data.scroll);
  } else if (data.mode) {
    if (currentPage==='supplier') {
      const query = location.hash.split('?')[1];
      return visit('supplier/'+data.mode+(query ? '?'+query : ''));
    }
    const redirect = location.hash.endsWith('/favourites');
    visit(redirect ? 'login/'+data.mode+'/favourites' : data.mode==='signup' ? 'login/signup' : 'login');
  } else if (el.id === 'copy') {
    copySupportNumber();
  } else if (el.id === 'show-password') {
    const input = $('[name=newPassword]') || $('[name=password]');
    input.type = input.type === 'password' ? 'text' : 'password';
    el.textContent = input.type === 'password' ? 'দেখান' : 'লুকান';
  } else if (el.id === 'logout') {
    api('logout',{}).then(async () => {
      await loadFavourites(null);
      signalFavourites();
      visit('login');
    }).catch(error => notify(error.message));
  }
});

document.addEventListener('input',event => {
  const field = event.target;
  if (field.form?.id === 'home-search' && field.name === 'query') {
    return showSuggestions(field,field.value.trim() ? getMatches(field.value) : []);
  }
  if (field.form?.id !== 'directory-search') return;
  if (field.name === 'district') field.form.elements.market.innerHTML = marketOptions(field.value);
  if (field.name === 'category') field.form.elements.product.innerHTML = productOptions(field.value);
  const results = updateMatches();
  if (field.name === 'query') showSuggestions(field,results);
  else closeSuggestions(field.form.elements.query);
});

document.addEventListener('change',event => {
  if (event.target.id === 'hub-district') {
    const index = +event.target.value;
    selectCity(index);
    history.replaceState({...history.state,district:cities[index]},'');
  }
  if (event.target.name === 'topic') updateTopic();
  if (event.target.hasAttribute('data-check')) {
    checkedItems = Array.from(document.querySelectorAll('[data-check]:checked'),box => +box.dataset.check);
    storeList('checks',checkedItems);
    updateProgress();
  }
});
overlay.addEventListener('click',event => {
  if (event.target !== overlay) return;
  const rect = overlay.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) overlay.close();
});

async function api(action,body) {
  const offline = 'স্থানীয় সার্ভার চালু নেই। ফর্ম ব্যবহার করতে প্রকল্প ফোল্ডারে node server.mjs চালান।';
  if (!hasServer) throw new Error(offline);
  const options = body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {};
  const response = await fetch('/api/' + action,options);
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error(offline);
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'আবার চেষ্টা করুন।'),{status:response.status});
  return data;
}

document.addEventListener('submit',async event => {
  event.preventDefault();
  const form = event.target;
  if (form.id==='map-filters' || form.id==='supplier-form') return;
  const values = Object.fromEntries(new FormData(form));
  if (form.getAttribute('role') === 'search') closeSuggestions(form.elements.query);
  if (form.id === 'home-search') return openPanel('search');
  if (form.id === 'directory-search') {
    updateMatches();
    goTo('matches');
    return;
  }
  const action = form.dataset.action;
  const response = $('.response',form);
  const button = $('button[type=submit]',form);
  button.disabled = true;
  response.textContent = 'অপেক্ষা করুন…';
  response.classList.remove('error');
  try {
    const result = await api(action,values);
    if (result.changed) {
      form.reset();
      response.textContent = 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।';
    } else if (result.user) {
      await loadFavourites(result.user);
      signalFavourites();
      if (currentPage==='supplier') return render();
      visit(location.hash.endsWith('/favourites') || guestRoutes.length ? 'favourites' : 'login');
    } else if (action === 'reset-password') {
      form.reset();
      response.textContent = 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।';
    } else {
      form.reset();
      if (action === 'contact') updateTopic();
      response.textContent = action === 'contact' ? 'আপনার বার্তা সংরক্ষিত হয়েছে।' : 'আপনার আবেদন সংরক্ষিত হয়েছে।';
    }
  } catch (error) {
    response.classList.add('error');
    response.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

let siteName = 'Enterprisers';
async function loadSite() {
  if (hasServer) {
    const data = await api('directory');
    setDirectory(data);
    siteName = data.settings.siteName;
    $('meta[name=description]').content = data.settings.summary;
    await loadFavourites((await api('session')).user);
  } else useFavourites(null);
  viewed = validViewed(viewed);
  storeList('viewed-products',viewed);
  recent = readList('recent').filter(route => directory.some(entry => entry.route === route)).slice(0,5);
  currentPage = '';
  render();
}

initFavourites();
initAutocomplete();
history.scrollRestoration = 'manual';
window.addEventListener('hashchange', () => {
  if (history.state == null) history.replaceState({internal:true},'');
  render();
});
window.addEventListener('resize',() => { if (currentPage === 'home') updateDots(); });
window.addEventListener('storage',event => {
  if (event.key === 'viewed-products') {
    viewed = validViewed(readList(event.key));
    const current = $('.viewed-products');
    if (current) current.outerHTML = viewedSection(currentPage === 'search');
    else if (currentPage === 'home') $('#how').insertAdjacentHTML('beforebegin',viewedSection());
    else if (currentPage === 'search') $('#recent-searches').insertAdjacentHTML('beforebegin',viewedSection(true));
    return;
  }
  if (event.key !== 'enterprisers-updated') return;
  if (['contact','community','login','supplier'].includes(currentPage) || overlay.open) {
    notify('নতুন তথ্য দেখতে পেজটি রিফ্রেশ করুন।');
  } else loadSite().catch(() => notify('তথ্য আনতে সমস্যা হয়েছে।'));
});
loadSite().catch(() => {
  app.innerHTML = '<div class="wrap site-error">তথ্য আনা যায়নি। সার্ভার চালু আছে কি না দেখে আবার চেষ্টা করুন। <button class="btn">আবার চেষ্টা করুন</button></div>';
  $('button',app).onclick = () => location.reload();
});
