'use strict';

const roles = [
  ['person', 'ছোট ও মাঝারি উদ্যোক্তা', 'সোর্সিং নিয়ে প্রশ্ন করুন, অন্যদের অভিজ্ঞতা থেকে শিখুন, নিজের ব্যবসার কথা জানান।'],
  ['warehouse', 'প্রোডাক্ট ইমপোর্টার', 'নিজের আনা পণ্য ও সরবরাহের কথা তুলে ধরুন এবং নতুন ক্রেতার সাথে যুক্ত হোন।'],
  ['factory', 'ম্যানুফ্যাকচারিং কারখানা', 'উদ্যোক্তাদের চাহিদা বুঝুন এবং সরাসরি তাদের সাথে কথা বলার সুযোগ নিন।']
];

function numberedSteps(items) {
  return `<div class="three">${renderList(items, item => `<div><span class="tile number">${item.n}</span>
    <div><h3>${item.title}</h3><p>${item.text}</p></div></div>`)}</div>`;
}

function cautionPage() {
  return `${intro('caution','কেনার আগে চারটি কথা<span class="desktop"> মনে রাখুন</span>',
    'এই সাইটে উল্লেখ করা মার্কেট ও দোকানের সাথে আমাদের কোনো ব্যবসায়িক সম্পর্ক নেই। যেকোনো লেনদেন আপনার নিজের দায়িত্বে।')}
    <div class="wrap two caution-grid">
      ${renderList(cautions, c => `<article class="card"><div class="row">${tile('warning',24)}<h2>${c.title}</h2></div>
        <p>${c.text}</p><div class="eyebrow desktop">কী করবেন</div>${bullets(c.dos)}</article>`)}
    </div>
    <section class="wrap split check-section">
      <div><div class="eyebrow">নিজে যাচাই করুন</div><h2>টাকা দেওয়ার আগে মিলিয়ে নিন</h2>
        <p class="desktop">প্রতিটি ঘর টিক দিন। সবগুলো মিললে তবেই লেনদেনের দিকে এগোন।</p>
        <div class="progress"><div class="between" aria-live="polite"><b id="progress-label"></b><strong id="progress-value"></strong></div>
          <progress aria-label="যাচাইয়ের অগ্রগতি" value="0" max="${checklist.length}"></progress></div>
      </div>
      <div class="checklist">${renderList(checklist, (label,i) => `<label class="row">
        <input type="checkbox" data-check="${i}" ${checkedItems.includes(i) ? 'checked' : ''}>
        <span>${icon('check',20)}</span>${label}</label>`)}</div>
    </section>
    <section class="wrap disclaimer"><div class="rose row">
      <div class="desktop">${tile('shield',24)}</div>
      <div><h2>দায়-অস্বীকার</h2><p><span class="desktop">এখানে উল্লিখিত মার্কেট ও দোকানের সাথে আমাদের কোনো ব্যবসায়িক সম্পর্ক নেই। </span>তথ্য ঠিক রাখার চেষ্টা করা হলেও কেনাকাটার আগে নিজে যাচাই করুন। কোনো তথ্য ভুল মনে হলে আমাদের জানান।</p></div>
      <a class="btn" href="#contact/form">ভুল তথ্য জানান</a>
    </div></section>`;
}

function updateProgress() {
  const count = checkedItems.length;
  $('#progress-value').textContent = bn(count) + '/' + bn(checklist.length);
  $('#progress-label').textContent = count === checklist.length ? 'সবগুলো মিলেছে' :
    count ? 'আরও কিছু যাচাই বাকি' : 'এখনও কিছু মেলানো হয়নি';
  $('progress').value = count;
}

function communityBanner(compact) {
  const tag = compact ? 'h2' : 'h1';
  return `<div class="banner ${compact ? '' : 'wrap'}">
    <div>
      ${compact ? '' : crumbs('কমিউনিটি')}
      <div class="eyebrow">কমিউনিটি</div>
      <${tag}>একা নয়, কমিউনিটির সাথে শুরু করুন</${tag}>
      <p class="desktop">সোর্সিং নিয়ে প্রশ্ন করুন, নিজের ব্যবসার কথা জানান, আর যুক্ত হোন পণ্য ইমপোর্টার ও ম্যানুফ্যাকচারিং কারখানার সাথে।</p>
      <p class="mobile">সোর্সিং নিয়ে প্রশ্ন করুন, নিজের ব্যবসার কথা জানান, আর যুক্ত হোন ইমপোর্টার ও কারখানার সাথে।</p>
      <div class="row">
        <a class="btn white" href="#community/join">কমিউনিটিতে যোগ দিন</a>
        <a class="btn desktop" href="#community${compact ? '' : '/who'}">${compact ? 'আরও জানুন' : 'কারা আছেন'}</a>
      </div>
    </div>
    <div class="connections desktop">
      ${renderList(roles, ([path,title]) => `<div class="row">${icon(path)}${title}</div>`)}
    </div>
  </div>`;
}

function field(name, label, placeholder, type = 'text', autocomplete = 'off') {
  return `<label class="field">${label}
    <input name="${name}" type="${type}" placeholder="${placeholder}" autocomplete="${autocomplete}" maxlength="150" required>
  </label>`;
}

function choices(name,question,options,initial) {
  return `<fieldset><legend>${question}</legend><div class="${name === 'role' ? 'role-list' : 'chips'}">
    ${renderList(options, (option,i) => `<label class="choice">
      <input type="radio" name="${name}" value="${i}" ${i === initial ? 'checked' : ''}><span>${option}</span>
    </label>`)}
  </div></fieldset>`;
}

const fullName = field('name','আপনার নাম','পূর্ণ নাম','text','name');
const identifier = field('contact','মোবাইল নম্বর বা ইমেইল','[ফোন নম্বর] বা [ইমেইল ঠিকানা]','text','username');
const submit = label => `<button type="submit" class="btn">${label}</button><div class="response" role="status"></div>`;

function communityPage() {
  return `<section class="community-hero">${communityBanner(false)}</section>
    <section id="who" class="wrap">
      <div class="eyebrow">কারা আছেন</div><h2>তিন ধরনের মানুষ, এক জায়গায়</h2>
      <div class="three">${renderList(roles, ([path,title,text]) => `<article class="card">
        ${tile(path,26)}<div><h3>${title}</h3><p>${text}</p></div></article>`)}</div>
    </section>
    <section class="wrap"><div class="step-box"><h2>যুক্ত হবেন যেভাবে</h2>${numberedSteps(joinSteps)}</div></section>
    <section id="join" class="wrap split">
      <div class="join-intro"><div class="eyebrow">যোগ দিন</div><h2>নিজের পরিচয় দিয়ে শুরু করুন</h2>
        <p class="desktop">ফর্মটি পূরণ করলে আমরা আপনার সাথে যোগাযোগ করব। কোনো ফি নেই।</p></div>
      <form class="panel" data-action="community" method="post">
        ${choices('role','আপনি কে?',roles.map(role => role[1]),0)}
        <div class="two">${fullName}${field('contact','মোবাইল নম্বর','[ফোন নম্বর]','tel','tel')}</div>
        ${field('product','কোন পণ্য নিয়ে কাজ করেন বা করতে চান?', 'যেমন: পাঞ্জাবি, মোবাইল এক্সেসরিজ')}
        <label class="field">আপনার প্রশ্ন বা বার্তা <span>(ঐচ্ছিক)</span>
          <textarea name="message" rows="3" maxlength="3000" placeholder="সংক্ষেপে লিখুন"></textarea></label>
        ${submit('কমিউনিটিতে যোগ দিন')}
        <p>আপনার তথ্য শুধু যোগাযোগের জন্য ব্যবহার করা হবে।</p>
      </form>
      <div class="rules"><h3>কমিউনিটির নিয়ম</h3>${bullets(rules)}</div>
    </section>`;
}

function contactPage(mode) {
  const topic = mode === 'new' ? 2 : mode === 'question' ? 0 : 1;
  const cards = [
    ['phone','হেল্পলাইন',helpline,settings.hours || '[অফিস সময়]'],
    ['mail','ইমেইল',email,'সাধারণত কয়েক কর্মদিবসের মধ্যে উত্তর দেওয়া হয়'],
    ['pin','অফিসের ঠিকানা',settings.address || '[অফিসের ঠিকানা]','আসার আগে ফোনে জানিয়ে নিন']
  ];
  return `${intro('contact','আমাদের জানান','প্রশ্ন, পরামর্শ, নতুন ঠিকানা বা ভুল তথ্য—যা-ই হোক, এখানে লিখুন। আমরা দেখে যোগাযোগ করব।')}
    <section class="wrap split contact-grid">
      <div class="addresses">${renderList(cards, ([path,title,value,sub]) => `<div class="card row">
        ${tile(path)}<div><b>${title}</b><h3>${value}</h3><p>${sub}</p></div></div>`)}</div>
      <div id="form"><h2 class="mobile">বার্তা পাঠান</h2>
        <form class="panel" method="post" data-action="contact">
          ${choices('topic','কী বিষয়ে লিখছেন?',topics.map(t => t.label),topic)}
          <div class="two">${fullName}${field('contact','মোবাইল নম্বর বা ইমেইল','[ফোন নম্বর]')}</div>
          <label id="place-field" class="field"><b></b><input name="place" maxlength="150" required></label>
          <label class="field">আপনার বার্তা<textarea name="message" rows="5" maxlength="3000" required></textarea></label>
          ${submit('বার্তা পাঠান')}
          <p>আপনার তথ্য শুধু উত্তর দেওয়ার জন্য ব্যবহার করা হবে।</p>
        </form>
      </div>
      <div class="rose"><b>মনে রাখবেন:</b> ফোন বা মেসেজে কখনো পাসওয়ার্ড বা টাকা চাইব না। কোনো দোকানের হয়ে আমরা লেনদেন করি না।</div>
    </section>`;
}

function updateTopic() {
  const topic = topics[$('input[name=topic]:checked').value];
  const place = $('#place-field');
  place.hidden = !topic.place;
  $('input',place).disabled = !topic.place;
  $('input',place).placeholder = topic.placeHint || '';
  $('b',place).textContent = topic.placeLabel || '';
  $('textarea[name=message]').placeholder = topic.msg;
}

function accountPage(mode,supplier = false) {
  const signup = mode === 'signup' || mode === true;
  const reset = mode === 'reset';
  const changing = !!user && mode === 'password';
  const greeting = user ? escapeHTML(user.name) : reset ? 'পাসওয়ার্ড রিসেট করুন' : signup ? 'একাউন্ট খুলে শুরু করুন' : 'আবার স্বাগতম';
  const subtitle = reset ? 'অ্যাডমিনের কাছ থেকে পাওয়া একবার ব্যবহারযোগ্য রিসেট কোড এবং নতুন পাসওয়ার্ড দিন।'
    : signup ? 'কয়েকটি তথ্য দিয়ে একাউন্ট খুলুন। কোনো ফি নেই।' : 'লগইন করে আপনার সেভ করা ঠিকানা ও কমিউনিটির আলোচনায় ফিরে যান।';
  return `<section class="account"><div class="wrap split">
    <div class="account-intro"><div class="eyebrow">${supplier ? 'সরবরাহকারী প্রোফাইল' : 'আপনার একাউন্ট'}</div><h1 ${user ? 'translate="no"' : ''}>${supplier ? 'আপনার দোকান পরিচালনা করুন' : changing ? 'পাসওয়ার্ড পরিবর্তন' : greeting}</h1>
      <p>${supplier ? 'নতুন দোকান যোগ করতে বা তালিকায় থাকা দোকানের দায়িত্ব নিতে একাউন্ট খুলুন অথবা লগইন করুন।' : changing ? 'নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড নিশ্চিত করে নতুন পাসওয়ার্ড দিন।' : user ? 'আপনি লগইন করেছেন।' : subtitle}</p>
      ${!supplier && !user ? `<a class="link supplier-register" href="#supplier">${icon('warehouse',18)}সরবরাহকারী হিসেবে নিবন্ধন করুন ${arrow}</a>` : ''}
    </div>
    <div class="panel auth">
      ${user ? changing ? `<form method="post" data-action="change-password">
          <label class="field">বর্তমান পাসওয়ার্ড<input name="currentPassword" type="password" required maxlength="128"
            autocomplete="current-password" placeholder="বর্তমান পাসওয়ার্ড লিখুন"></label>
          <div class="password">
            <label class="field">নতুন পাসওয়ার্ড<input name="newPassword" type="password" required maxlength="128"
              autocomplete="new-password" placeholder="কমপক্ষে ৮টি অক্ষর" minlength="8"></label>
            <button type="button" id="show-password">দেখান</button>
          </div>
          ${submit('পাসওয়ার্ড পরিবর্তন করুন')}
          <p class="switch"><a class="link" href="#login">প্রোফাইলে ফিরুন</a></p>
        </form>`
        : `<a class="btn" href="#favourites">${icon('heart',18)}পছন্দের তালিকা</a>
        <a class="btn outline" href="#supplier">${icon('warehouse',18)}সরবরাহকারী প্রোফাইল</a>
        <a class="btn outline" href="#login/password">${icon('shield',18)}পাসওয়ার্ড পরিবর্তন</a>
        <a class="btn outline" href="#categories">ক্যাটাগরি</a> <a class="btn outline" href="#community">কমিউনিটি</a>
        ${user.admin ? '<a class="btn" href="/admin">অ্যাডমিন প্যানেল</a>' : ''}
        <button id="logout" class="btn ghost">লগআউট</button>`
        : reset ? `<form method="post" data-action="reset-password">
          <p class="switch">রিসেট কোড না থাকলে <a class="link" href="#contact/question">যোগাযোগ করুন</a>।</p>
          ${identifier}
          <label class="field">রিসেট কোড<input name="code" type="password" required maxlength="64" autocomplete="one-time-code" placeholder="একবার ব্যবহারযোগ্য কোড"></label>
          <div class="password">
            <label class="field">নতুন পাসওয়ার্ড<input name="password" type="password" required maxlength="128"
              autocomplete="new-password" placeholder="কমপক্ষে ৮টি অক্ষর" minlength="8"></label>
            <button type="button" id="show-password">দেখান</button>
          </div>
          ${submit('পাসওয়ার্ড পরিবর্তন করুন')}
          <p class="switch"><button type="button" data-mode="login">লগইনে ফিরুন</button></p>
        </form>`
        : `<div class="segments">
          <button data-mode="login" aria-pressed="${!signup}">লগইন</button>
          <button data-mode="signup" aria-pressed="${signup}">একাউন্ট খুলুন</button>
        </div>
        <form method="post" data-action="${signup ? 'signup' : 'login'}">
          ${signup ? fullName : ''}${identifier}
          <div class="password">
            <label class="field">পাসওয়ার্ড<input name="password" type="password" required maxlength="128"
              autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'কমপক্ষে ৮টি অক্ষর' : 'পাসওয়ার্ড লিখুন'}" minlength="8"></label>
            <button type="button" id="show-password">দেখান</button>
          </div>
          ${signup ? `<label class="consent"><input type="checkbox" name="consent" required>আমি সাইটের শর্তাবলী ও গোপনীয়তা নীতি মেনে নিচ্ছি।</label>`
            : '<div class="forgot"><a class="link" href="#login/reset">পাসওয়ার্ড ভুলে গেছেন?</a></div>'}
          ${submit(signup ? 'একাউন্ট খুলুন' : 'লগইন করুন')}
          <p class="switch">${signup ? 'আগে থেকেই একাউন্ট আছে?' : 'নতুন এসেছেন?'}
            <button type="button" data-mode="${signup ? 'login' : 'signup'}">${signup ? 'লগইন করুন' : 'একাউন্ট খুলুন'}</button></p>
        </form>`}
    </div>
    ${user ? '' : `<div class="perks">${renderList(supplier ? supplierPerks : perks, p => `<div class="row">${tile('check',20)}
      <div><h3>${p.title}</h3><p>${p.text}</p></div></div>`)}</div>`}
  </div></section>`;
}
