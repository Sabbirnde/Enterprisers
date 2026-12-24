'use strict';

const supplierPerks = [
  {title:'দোকানের পরিচিতি',text:'নাম, ঠিকানা, পণ্য ও ছবি দিয়ে আপনার দোকান পরিচিত করুন।'},
  {title:'আগে থেকেই তালিকায় আছে?',text:'দোকানের পেজ থেকে পরিচালনার আবেদন করুন।'},
  {title:'অ্যাডমিনের পর্যালোচনা',text:'অনুমোদনের পর আপনার তথ্য ডিরেক্টরিতে দেখা যাবে।'}
];

function supplierPage(mode) {
  if (!user) return accountPage(mode!=='login',true);
  return `<div class="wrap supplier-wrap">
    ${crumbs('সরবরাহকারী প্রোফাইল','<a href="#login">প্রোফাইল</a> › ')}
    <div id="supplier-workspace">${user.admin ? `<section class="panel">
      <h1>সরবরাহকারী প্রোফাইল</h1><p>সরবরাহকারী হিসেবে ব্যক্তিগত একাউন্ট ব্যবহার করুন।</p>
      <a href="/admin#suppliers" class="btn">সরবরাহকারীর আবেদন ${arrow}</a></section>` :
      '<p role="status">তথ্য আনা হচ্ছে…</p>'}</div></div>`;
}

function supplierDetails(row) {
  const value = key => escapeHTML(row[key] ?? '');
  const products = [...items].sort((a,b)=>Number(!!row.productIds?.includes(b.id))-Number(!!row.productIds?.includes(a.id)));
  return `<label class="field">দোকানের নাম *<input name="name" autocomplete="organization" required maxlength="120" value="${value('name')}"></label>
    <div class="two">
      <label class="field">দোকানের ফোন *<input type="tel" name="phone" required maxlength="30" value="${value('phone')}"></label>
      <label class="field">মার্কেট বা এলাকা *<select name="marketId" required>
        <option value="">বেছে নিন</option>
        ${renderList(hubs,m=>`<option value="${m.id}" ${row.marketId===m.id?'selected':''}>${m.name} · ${m.city}</option>`)}
      </select></label>
    </div>
    <label class="field">ঠিকানা *<input name="address" required maxlength="300" value="${value('address')}"></label>
    <label class="field">গুগল ম্যাপের লিংক<input type="url" name="mapUrl" placeholder="https://" maxlength="1500" value="${value('mapUrl')}"></label>
    <fieldset class="supplier-products">
      <legend>দোকানের পণ্য *</legend>
      <div class="supplier-filter row">${icon('search',18)}<input type="search" placeholder="পণ্য খুঁজুন" aria-label="পণ্য খুঁজুন">
        <span class="row">${icon('check',15)}<b data-selection></b></span></div>
      <div class="supplier-options">${renderList(products,p=>`<label>
        <input type="checkbox" name="productIds" value="${p.id}" ${row.productIds?.includes(p.id)?'checked':''}>
        <span>${p.name}</span></label>`)}
        <p hidden>মিল পাওয়া যায়নি।</p>
      </div>
    </fieldset>
    <label class="field">দোকানের বিবরণ<textarea name="note" rows="3" maxlength="800">${value('note')}</textarea></label>
    ${photoField('shops')}`;
}

function supplierClaim(id,draft) {
  const shop = shopsById.get(id);
  const market = hubs.find(m=>m.id===shop?.marketId);
  return `<div class="supplier-target">
    <h3>${shop?.name || escapeHTML(draft?.name || '')}</h3>
    ${shop ? `<p>${locationLabel([shop.address,market.name,market.city])}</p>
      <a class="link" href="#shop/${id}" target="_blank" rel="noopener">দোকান দেখুন ${arrow}</a>` : '<p>এই ঠিকানাটি পাওয়া যায়নি</p>'}
    </div>
    <label class="field">দোকানের সঙ্গে আপনার সম্পর্ক *
      <textarea required name="reason" maxlength="800" rows="4" placeholder="আপনার ভূমিকা ও মালিকানা যাচাইয়ের উপায় লিখুন।">${escapeHTML(draft?.reason || '')}</textarea>
    </label>
    <p class="supplier-note">শুধু অ্যাডমিন দেখবেন। পাসওয়ার্ড বা পরিচয়পত্রের নম্বর দেবেন না।</p>`;
}

function supplierView(profile,claimId) {
  const {shop,shopId,status,draft,visible,feedback} = profile;
  const claim = claimId!=null;
  const heading = draft ? 'আবেদন সম্পাদনা' : claim ? 'দোকান পরিচালনার আবেদন' : shop ? 'দোকানের তথ্য সম্পাদনা' : 'নতুন দোকান যোগ করুন';
  const labels = {start:'নিবন্ধন',new:'পর্যালোচনাধীন',rejected:'সংশোধন প্রয়োজন',approved:'অনুমোদিত'};
  const help = shop ? 'অনুমোদনের আগে বর্তমান তথ্য অপরিবর্তিত থাকবে।' :
    claim ? 'মালিকানা নিশ্চিত হলে দোকানের তথ্য সম্পাদনা করতে পারবেন।' :
    'অনুমোদনের পর আপনার তথ্য ডিরেক্টরিতে দেখা যাবে।';
  return `<div class="supplier-layout">
    <aside>
      <span class="eyebrow">সরবরাহকারী প্রোফাইল</span>
      <h1>${escapeHTML(shop?.name || draft?.name || user.name)}</h1>
      <div class="supplier-state ${status}">${icon(status==='approved'?'check':status==='rejected'?'warning':'clock',16)}${labels[status]}</div>
      ${feedback ? `<div class="supplier-feedback"><b>অ্যাডমিনের মন্তব্য</b><p translate="no">${escapeHTML(feedback)}</p></div>` : ''}
      <p>${help}</p>
      ${profile.otherShop ? '<p class="supplier-feedback">একটি একাউন্ট থেকে একটি দোকান পরিচালনা করা যায়।</p>' : ''}
      ${shop ? visible ? `<a class="link" href="#shop/${shopId}">দোকান দেখুন ${arrow}</a>` : '<p>বর্তমানে অপ্রকাশিত</p>' : ''}
      ${draft ? `<div class="supplier-actions">
        <button class="link" type="button" data-refresh-supplier>${icon('clock',16)}অবস্থা দেখুন</button>
        <button class="link" type="button" data-discard-supplier>আবেদন প্রত্যাহার করুন</button>
      </div>` : ''}
      ${status==='start' ? `<div class="supplier-tip">
        <h3>${claim ? 'নতুন দোকান?' : 'আগে থেকেই তালিকায় আছে?'}</h3>
        ${claim ? `<a href="#supplier" class="link">নতুন দোকান যোগ করুন ${arrow}</a>` :
          `<p>দোকানের পেজ থেকে পরিচালনার আবেদন করুন।</p><a href="#search" class="link">দোকান খুঁজুন ${arrow}</a>`}
      </div>` : ''}
      <a class="link supplier-back" href="#login">${icon('back',16)}প্রোফাইল</a>
    </aside>
    <form class="panel" id="supplier-form" data-action="supplier" method="post">
      <h2>${heading}</h2>
      ${claim ? supplierClaim(claimId,draft) : supplierDetails(draft || shop || {})}
      <label class="consent"><input type="checkbox" name="authorised" required>আমি এই দোকানের পক্ষে তথ্য দেওয়ার অনুমতি পেয়েছি।</label>
      ${submit(draft ? 'আবেদন হালনাগাদ করুন' : 'পর্যালোচনার জন্য পাঠান')}
    </form></div>`;
}

function supplierChoices(form) {
  const options = [...form.querySelectorAll('.supplier-options label')];
  const field = $('[type=search]',form);
  const count = () => { $('[data-selection]',form).textContent = bn(form.querySelectorAll('[name=productIds]:checked').length); };
  count();
  form.addEventListener('change',count);
  field.oninput = () => {
    const query = searchText(field.value);
    for (const label of options) {
      const p = productsById.get(Number($('input',label).value));
      label.hidden = !searchText([p.rawName,p.aliases,catalogEnglish[p.rawName]].join(' ')).includes(query);
    }
    $('.supplier-options p',form).hidden = options.some(label=>!label.hidden);
  };
  field.onkeydown = event => { if (event.key==='Enter') event.preventDefault(); };
}

async function loadSupplier(params) {
  const root = $('#supplier-workspace');
  try {
    const profile = await api('supplier');
    if (!root.isConnected) return;
    if (profile.owner!==favouriteOwner) return loadSite();
    const target = params.get('shop');
    const claimId = profile.status==='start' && /^\d+$/.test(target) ?
      Number(target) : profile.draft?.claimId;
    profile.otherShop = profile.status!=='start' && /^\d+$/.test(target) &&
      Number(target)!==profile.shopId && Number(target)!==claimId;
    root.innerHTML = supplierView(profile,claimId);
    const form = $('#supplier-form',root);
    const submitButton = $('[type=submit]',form);
    const response = $('.response',form);
    const discard = $('[data-discard-supplier]',root);
    if (claimId==null) {
      supplierChoices(form);
      const preview = profile.hasPhoto ? `<img src="/api/supplier-photo/${profile.id}/${profile.revision}/thumb" alt="">` : '';
      initPhotoField(form,profile,preview);
    }
    async function save(discarding) {
      if (submitButton.disabled) return;
      const body = {owner:profile.owner,revision:profile.revision};
      const data = new FormData(form);
      if (discarding) body.discard = true;
      else if (claimId!=null) Object.assign(body,{claimId,reason:data.get('reason')});
      else {
        Object.assign(body,Object.fromEntries(data),{marketId:Number(data.get('marketId')),productIds:data.getAll('productIds').map(Number)});
        if (photoChanges.has(form)) body.photo = photoChanges.get(form);
      }
      body.authorised = data.has('authorised');
      submitButton.disabled = true;
      if (discard) discard.disabled = true;
      const photo = $('.photo-field',form);
      if (photo) photo.disabled = true;
      response.textContent = 'অপেক্ষা করুন…';
      try {
        await api('supplier',body);
        if (!root.isConnected) return;
        history.replaceState(history.state,'','#supplier');
        render();
        notify(discarding ? 'আবেদন প্রত্যাহার করা হয়েছে।' : 'পর্যালোচনার জন্য পাঠানো হয়েছে।');
      } catch (err) {
        response.classList.add('error');
        response.textContent = err.message;
        if (discarding) notify(err.message);
        if (err.status===401) await loadSite();
      } finally {
        submitButton.disabled = false;
        if (discard) discard.disabled = false;
        if (photo) photo.disabled = false;
      }
    }
    form.onsubmit = event => { event.preventDefault(); save(false); };
    if (discard) {
      discard.onclick = () => { if (confirm(uiText('আবেদন ও প্রস্তাবিত পরিবর্তন প্রত্যাহার করবেন?'))) save(true); };
      $('[data-refresh-supplier]',root).onclick = () => loadSite().catch(err=>notify(err.message));
    }
  } catch (err) {
    if (err.status===401 && root.isConnected) return loadSite();
    root.innerHTML = `<p role="alert">${escapeHTML(err.message)}</p><a class="link" href="#login">প্রোফাইল</a>`;
  }
}
