'use strict';

const navItems = [
  ['categories','ক্যাটাগরি','grid'], ['hubs','মার্কেট হাব','pin'], ['how','কীভাবে কাজ করে','search'],
  ['caution','সতর্কতা','warning'], ['community','কমিউনিটি','people'], ['contact','যোগাযোগ','mail']
];
const titleFor = Object.fromEntries(navItems.map(([key, label]) => [key, label]));
titleFor.favourites = 'পছন্দের তালিকা';
titleFor.supplier = 'সরবরাহকারী প্রোফাইল';
titleFor.map = 'সরবরাহকারীর ম্যাপ';
titleFor.search = 'বিস্তারিত খোঁজ';
titleFor.shop = 'ঠিকানার বিস্তারিত';
const brand = (light = false) => `<a class="brand" href="#home" aria-label="${settings.siteName} হোম">
  <img src="assets/logo${light ? '-light' : ''}.svg" alt="">${settings.siteName}</a>`;

let user = null;

function header(page, title) {
  const home = page === 'home';
  return `<header class="topbar ${home ? '' : 'inside'}">
    <div class="wrap between">
      ${brand()}
      ${home ? '' : `<a class="mobile square" href="#home" data-back aria-label="পেছনে যান">${icon(page === 'product' ? 'back' : 'chevron', 24)}</a>
      ${page === 'product' ? `<h1 class="mobile page-name">${title}</h1>` : `<div class="mobile page-name">${title}</div>`}`}
      <nav class="primary desktop" aria-label="প্রধান মেনু">
        <a class="nav-map row" href="#map" ${page==='map' ? 'aria-current="page"' : ''}>${icon('map',16)}ম্যাপ</a>
        ${renderList(navItems.slice(0,5), ([key,label]) => `<a href="#${key}" ${key === page ? 'aria-current="page"' : ''}>${label}</a>`)}
      </nav>
      <div class="row desktop">
        ${languageSwitch()}
        ${favouriteLink()}
        <a class="btn ghost" href="#login">${user ? 'প্রোফাইল' : 'লগইন'}</a>
        <a class="btn" href="#search" data-panel="search">ঠিকানা খুঁজুন</a>
      </div>
      <div class="row mobile">
        ${languageSwitch()}
        ${favouriteLink()}
        <a class="square" href="#search" data-panel="search" aria-label="খুঁজুন">${icon('search',24)}</a>
        ${page === 'product' ? `<button class="square" data-panel="filters" aria-label="ফিল্টার">${icon('filter',24)}</button>`
          : `<a class="square" href="#menu" data-panel="menu" aria-label="মেনু খুলুন">${icon('menu',26)}</a>`}
      </div>
    </div>
  </header>`;
}

function footer(page) {
  const home = page === 'home';
  const items = [['home','হোম','home'],['categories','ক্যাটাগরি','grid'],['map','ম্যাপ','pin'],
    ['community','কমিউনিটি','people'],['login','প্রোফাইল','profile']];
  const disclaimer = 'এখানে উল্লিখিত মার্কেট ও দোকানের সাথে আমাদের ব্যবসায়িক সম্পর্ক নেই।';
  const copyright = '© ২০২৬ ' + settings.siteName;
  return `<footer>
    ${home ? `<div class="wrap desktop">
      <div class="foot-grid">
        <div>${brand(true)}<p>দেশের পাইকারি বাজারের ঠিকানা, ম্যাপ ও যোগাযোগ—নতুন উদ্যোক্তার জন্য এক জায়গায়।</p></div>
        <div><b>ঘুরে দেখুন</b><a href="#categories">ক্যাটাগরি</a><a href="#hubs">মার্কেট হাব</a><a href="#how">কীভাবে কাজ করে</a></div>
        <div><b>আরও</b><a href="#supplier">সরবরাহকারী প্রোফাইল</a><a href="#caution">সতর্কতা</a><a href="#community">কমিউনিটি</a>${supportNumber ? '<a href="#support">কফি কিনে দিন</a>' : ''}</div>
        <div><b>যোগাযোগ</b><span>${helpline}</span><span>${email}</span><a class="mint" href="#contact">যোগাযোগ করুন →</a></div>
      </div>
      <div class="foot-note between"><span>${copyright} <span>সর্বস্বত্ব সংরক্ষিত।</span></span><span>${disclaimer}</span></div>
    </div>` : `<div class="wrap desktop foot-short between"><a href="#home">${settings.siteName}</a><span>${disclaimer} লেনদেন নিজ দায়িত্বে করুন। ${copyright}</span></div>`}
    ${page === 'product' ? '' : `<div class="wrap mobile foot-mobile"><a href="#home">${settings.siteName}</a>
      <div>${helpline} · ${email}</div><a class="mint" href="#contact">যোগাযোগ করুন →</a>
      <div class="foot-note"><span>${disclaimer}</span> ${copyright}</div></div>`}
  </footer>
  <nav class="bottom mobile" aria-label="দ্রুত নেভিগেশন">
    ${renderList(items, ([key,label,path]) => `<a href="#${key}" data-tab="${key}"><span>${icon(path)}</span>${label}</a>`)}
  </nav>`;
}

function crumbs(label, parent = '') {
  return `<nav class="crumbs" aria-label="অবস্থান"><a href="#home">হোম</a> › ${parent}<b>${label}</b></nav>`;
}

function intro(page, title, description, extra = '') {
  return `<section class="intro"><div class="wrap">
    ${crumbs(titleFor[page])}
    <div class="eyebrow">${titleFor[page]}</div><h1>${title}</h1><p>${description}</p>${extra}
  </div></section>`;
}

const bullets = lines => `<ul class="bullets">${renderList(lines, line => `<li>${icon('check',20)}<span>${line}</span></li>`)}</ul>`;

function menu() {
  return `<div class="menu">
    <header class="between">${brand()}<button id="overlay-title" aria-label="মেনু বন্ধ করুন" class="square" data-close>${icon('close',24)}</button></header>
    <nav><a class="between" href="#supplier">সরবরাহকারী প্রোফাইল ${icon('warehouse',18)}</a><a class="between" href="#map">সরবরাহকারীর ম্যাপ ${icon('map',18)}</a><a href="#favourites" class="between">পছন্দের তালিকা ${icon('heart',18)}</a>${renderList(navItems, ([key,label]) => `<a href="#${key}" class="between">${label}${next}</a>`)}</nav>
    <div class="language"><strong>ভাষা</strong>
      <div class="segments"><button data-language="bn" lang="bn">বাংলা</button><button data-language="en" lang="en">English</button></div>
    </div>
    <div class="menu-actions"><button class="btn" data-panel="search">${icon('search')}ঠিকানা খুঁজুন</button>
      <a class="btn outline" href="#login">${user ? 'প্রোফাইল' : 'লগইন / একাউন্ট খুলুন'}</a>
      <small>${helpline} · ${email}</small></div>
  </div>`;
}
