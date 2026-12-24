'use strict';

function preview() {
  if (!previewItem) return '';
  const areas = productAreas(previewItem.id).slice(0,4);
  const group = groups.find(g => g.id === previewItem.categoryId);
  return `<a class="preview desktop" href="#product/${previewItem.id}">
    <div class="between preview-top"><span><span>${group.name}</span> › <b>${previewItem.name}</b></span><span class="sample">${'এক নজরে'}</span></div>
    <div class="between preview-title"><h3>${previewItem.name}</h3>${bn(areas.length)}টি এলাকা</div>
    <div class="preview-list">
      ${renderList(areas, a => `<div class="row">${tile('pin',20)}
        <div><b>${a.name}</b><span>${a.sub}</span></div><span class="badge">পাইকারি</span></div>`)}
    </div>
    <div class="between preview-bottom">সব এলাকা ও ম্যাপ দেখুন ${arrow}</div>
  </a>`;
}

function hero() {
  return `<section class="hero"><div class="wrap hero-grid">
    <div>
      <div class="guide mobile">পাইকারি সোর্সিং গাইড</div>
      <h1>${settings.headline} <span class="mint">${settings.accent}</span></h1>
      <p class="desktop">${settings.description}</p>
      <p class="mobile">${settings.summary}</p>
      <form class="hero-search" id="home-search" role="search" autocomplete="off">
        ${icon('search')}${queryField('home')}
        <button type="button" data-panel="search" class="square" aria-label="জেলা ও অন্যান্য ফিল্টার" title="জেলা ও অন্যান্য ফিল্টার">${icon('filter',21)}</button>
        <button type="submit" class="btn">খুঁজুন</button>
      </form>
      <div class="popular row scroller" ${popular.length ? '' : 'hidden'}><span class="desktop">জনপ্রিয় খোঁজ:</span>
        ${renderList(popular, ([id,label]) => `<a href="#product/${id}">${label}</a>`)}
      </div>
    </div>
    ${preview()}
  </div></section>
  <section class="quick mobile wrap">
    <div>${renderList([0,1,4,3], i => {
      const [key,label,path] = navItems[i];
      return `<a href="#${key}">${tile(path,24)}${label}</a>`;
    })}</div>
  </section>
  <section class="wrap stats" aria-label="এক নজরে"><div class="three">
    <div><strong>${bn(items.length)}</strong><span>পণ্য<span class="desktop"><br>এক সূচিপত্রে</span></span></div>
    <div><strong>${bn(hubs.length)}</strong><span>মার্কেট<span class="desktop"><br>সরাসরি লিংকসহ</span></span></div>
    <div class="desktop">${tile('pin',24)}<span>${bn(hubs.reduce((n,h)=>n+h.shops.length,0))}টি ঠিকানা<br>পাইকারি বাজারে</span></div>
  </div></section>`;
}

function howItWorks() {
  const descriptions = [
    'ক্যাটাগরির সূচিপত্র থেকে নাম লিখে অথবা গ্রুপ ধরে আপনার পণ্যটি খুঁজে নিন।',
    'কোন এলাকায়, কোন মার্কেটে—ম্যাপ লিংক ও যোগাযোগের তথ্যসহ এক নজরে দেখুন।',
    'পুরো মার্কেট কয়েকবার ঘুরে দেখুন, দাম ও মান মিলিয়ে তবেই সিদ্ধান্ত নিন।'
  ];
  return `<section id="how" class="wrap">
    <div class="eyebrow">কীভাবে কাজ করে</div>
    <h2>তিন ধাপে আপনার প্রথম সোর্সিং</h2>
    <p class="desktop">ঠিকানা খুঁজতে খুঁজতে সময় নষ্ট নয়—পণ্য বাছুন, মার্কেট চিনুন, তারপর নিজে গিয়ে যাচাই করুন।</p>
    <div class="three swipe scroller">
      ${renderList(steps, (step,i) => `<div>
        <div class="desktop">${tile(['search','pin','shield'][i],26)}<div class="eyebrow">ধাপ ${step.n}</div></div>
        <span class="tile mobile">${step.n}</span>
        <h3>${step.title}</h3><p class="desktop">${descriptions[i]}</p><p class="mobile">${step.text}</p>
      </div>`)}
    </div>
    <div class="dots mobile">${renderList(steps, (step,i) => `<button data-slide="${i}" aria-label="ধাপ ${step.n}" aria-pressed="${i === 0}"></button>`)}</div>
  </section>`;
}

function categories() {
  return `<section id="categories"><div class="wrap">
    <div class="between">
      <div><div class="eyebrow">সূচিপত্র</div><h2>${bn(groups.length)}টি গ্রুপে ${bn(items.length)}টি পণ্য</h2></div>
      <button class="desktop btn outline" data-panel="catalog">সব ক্যাটাগরি দেখুন ${arrow}</button>
    </div>
    <div class="three groups">${renderList(groups, (g,i) => `<div class="card hover group">
      <button class="group-heading" data-group="${i}" aria-controls="items-${i}" aria-expanded="${i === 0}">
        <span class="tile">${g.no}</span>${g.name}<span class="mobile">${icon('down',20)}</span>
      </button>
      <div id="items-${i}">
        ${renderList(g.items.slice(0,4), name => productLink(name))}
        <button class="link ${g.items.length > 4 ? 'group-more' : 'mobile'}" data-catalog="${i}">এই গ্রুপের সব পণ্য ${arrow}</button>
      </div>
    </div>`)}</div>
  </div></section>`;
}

function home() {
  return `${hero()}${viewedSection()}${howItWorks()}${categories()}
    <section class="wrap home-hubs">
      <div class="eyebrow">মার্কেট হাব</div>
      <h2><a href="#hubs">এক এলাকায় অনেক পণ্য<span class="desktop">—হাব ধরে খুঁজুন</span></a></h2>
      <p class="desktop">কিছু এলাকায় একই ধরনের অনেক দোকান থাকে। একবার গেলেই দাম ও মান তুলনা করা যায়।</p>
      <p class="mobile">একবার গেলেই দাম ও মান তুলনা করা যায়। সোয়াইপ করে দেখুন।</p>
      <a class="link mobile" href="#hubs">সব হাব দেখুন →</a>
      <div class="three swipe scroller">${renderList(hubs.slice(0,6), (hub,i) => hubCard(hub,i,true))}</div>
    </section>
    <section class="home-caution"><div class="split wrap">
      <div><div class="eyebrow">সতর্কতা</div><h2><a href="#caution">কেনার আগে চারটি কথা</a></h2>
        <p class="desktop">এই সাইটে উল্লেখ করা মার্কেট ও দোকানের সাথে আমাদের কোনো ব্যবসায়িক সম্পর্ক নেই। যেকোনো লেনদেন আপনার নিজের দায়িত্বে।</p>
      </div>
      <div class="warnings">${renderList(cautions, c => `<a class="row" href="#caution">
        ${tile('warning')}<div><h3>${c.title}</h3><p>${c.text}</p></div></a>`)}
      </div>
      <a href="#caution" class="link mobile">বিস্তারিত ও যাচাই তালিকা →</a>
    </div></section>
    <section class="wrap home-community">${communityBanner(true)}</section>
    <section class="wrap" id="support" ${supportNumber ? '' : 'hidden'}><div class="coffee-box">
      <div class="coffee-info">${tile('coffee',32)}<h2>কাজে লাগলে একটি কফি কিনে দিন</h2>
        <p>এই সাইটটি তৈরি ও হালনাগাদ রাখতে সময় ও পরিশ্রম লাগে। আপনার ছোট্ট একটি উপহার নতুন মার্কেট যোগ করতে এবং তথ্য ঠিক রাখতে আমাদের উৎসাহ দেয়।</p>
      </div>
      <div class="payment">
        <b>SEND MONEY</b><strong>${supportNumber}</strong>
        <div class="row"><span>bKash</span><span>Rocket</span><span>Nagad</span></div>
        <button class="btn" id="copy">${icon('copy',18)}<span aria-live="polite">নম্বর কপি করুন</span></button>
      </div>
    </div></section>`;
}
