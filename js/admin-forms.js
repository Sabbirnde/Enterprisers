'use strict';

function input(row,key,label,options={}) {
  const {max=120,required=false,type='text',placeholder=''} = options;
  const attrs = `name="${key}" maxlength="${max}" ${required ? 'required' : ''} placeholder="${e(placeholder)}"`;
  const value = e(row[key] ?? '');
  return `<label>${label}${required ? ' *' : ''}
    ${type==='textarea' ? `<textarea rows="3" ${attrs}>${value}</textarea>` :
      `<input type="${type}" ${attrs} value="${value}">`}</label>`;
}

function select(name,label,value,options) {
  return `<label>${label} *<select name="${name}" required>
    <option value="" disabled ${value == null ? 'selected' : ''}>বেছে নিন</option>
    ${renderList(options,([id,text]) => `<option value="${id}" ${value === id ? 'selected' : ''}>${e(text)}</option>`)}
  </select></label>`;
}

function check(name,label,checked) {
  return `<label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}>${label}</label>`;
}

function productChooser(row,required) {
  return `<fieldset class="chooser"><legend>${required ? 'দোকানের পণ্য *' : 'সম্পর্কিত পণ্য'}</legend>
    <input class="chooser-search" type="search" aria-label="পণ্য খুঁজুন" placeholder="পণ্য খুঁজুন">
    <div class="options">${renderList(state.products,p => `<label class="check">
      <input name="productIds" type="checkbox" value="${p.id}" ${row.productIds?.includes(p.id) ? 'checked' : ''}>
      ${e(p.name)}${statusOf(p)==='published' ? '' : ' (অপ্রকাশিত)'}</label>`)}
      <small hidden>মিল পাওয়া যায়নি।</small>
    </div></fieldset>`;
}

function directoryFields(key,row) {
  const name = input(row,'name',({categories:'ক্যাটাগরির নাম',products:'পণ্যের নাম',markets:'মার্কেটের নাম',shops:'দোকানের নাম'})[key],{required:!(key==='shops' && row.name==='')});
  const aliases = input(row,'aliases','খোঁজার বিকল্প নাম',{max:300,placeholder:'ইংরেজি নাম বা অন্য বানান'});
  const publication = check('published','ওয়েবসাইটে প্রকাশ করুন',row.published ?? true);
  const address = input(row,'address','ঠিকানা',{max:300});
  const coordinates = `<fieldset class="pin-coordinates"><legend>ম্যাপের অবস্থান</legend>
    <p class="hint">সঠিক স্থানাঙ্ক জানা থাকলে লিখুন। গুগল ম্যাপের লিংক অপরিবর্তিত থাকবে।</p>
    <div class="row">${input(row,'latitude','অক্ষাংশ',{max:22,placeholder:'23.71031'})}
      ${input(row,'longitude','দ্রাঘিমাংশ',{max:22,placeholder:'90.40647'})}</div>
  </fieldset>`;
  const description = input(row,'description','বিবরণ',{max:800,type:'textarea'});
  switch (key) {
    case 'categories': return name + publication;
    case 'products': return name + photoField(key) + select('categoryId','ক্যাটাগরি',row.categoryId,state.categories.map(c => [c.id,c.name + (c.published ? '' : ' (অপ্রকাশিত)')])) +
      aliases + description + check('featured','জনপ্রিয় খোঁজে দেখান',row.featured) + publication;
    case 'markets': return name + input(row,'city','শহর বা জেলা',{required:true}) + address + coordinates + description + aliases +
      input(row,'tags','ট্যাগ',{max:300,placeholder:'কমা দিয়ে আলাদা করুন'}) + productChooser(row,false) + publication;
    case 'shops': return (row.guide ? `<div class="info">${[row.guide.kind,row.guide.days,row.guide.alt,row.guide.channel,row.guide.email,row.guide.web].filter(Boolean).map(e).join(' · ')}</div>` : '') + name + photoField(key) + select('marketId','মার্কেট',row.marketId,state.markets.map(m => [m.id,m.name+' · '+m.city + (m.published ? '' : ' (অপ্রকাশিত)')])) +
      address + input(row,'phone','ফোন নম্বর',{type:'tel',max:30}) + input(row,'mapUrl','গুগল ম্যাপের লিংক',{type:'url',max:1500}) +
      `<div id="map-warning" role="status" hidden></div>${coordinates}<section id="listing-warning" role="status" hidden></section><div class="verify-option">
        ${check('confirmSupplier','যাচাইকৃত সরবরাহকারীর ব্যাজ দেখান',isVerified(row))}
        <small>নাম, ঠিকানা ও যোগাযোগের তথ্য নিশ্চিত করার পর ব্যাজ দিন। টিক তুলে সংরক্ষণ করলে ব্যাজ ও তারিখ মুছে যাবে।</small>
        <label>সর্বশেষ যাচাইয়ের তারিখ<input type="date" name="verified" max="${dhakaDate()}" value="${e(row.verified || '')}" ${isVerified(row) ? 'required' : 'disabled'}></label>
      </div>` + input(row,'note','বিবরণ',{type:'textarea',max:800}) +
      productChooser(row,true) + publication;
  }
}

function userFields(row) {
  const self = row.id === state.adminId;
  return `<p class="info">${e(row.contact)}</p>${input(row,'name','নাম',{required:true,max:150})}
    <fieldset ${self ? 'disabled' : ''}>
      ${select('role','ভূমিকা',row.role,[['member','সদস্য'],['admin','অ্যাডমিন']])}
      ${check('active','সক্রিয় একাউন্ট',row.active)}
    </fieldset><p class="hint">${self ? 'নিজের ভূমিকা বা সক্রিয় অবস্থা পরিবর্তন করা যায় না।' :
    'অ্যাডমিনরা ব্যবহারকারীসহ সব তথ্য পরিচালনা করতে পারবেন। পরিবর্তনের পর এই ব্যবহারকারীকে আবার লগইন করতে হবে।'}</p>
    ${row.active ? `<section class="reset-box">
      <button type="button" class="btn outline" data-reset-code="${row.id}">রিসেট কোড তৈরি করুন</button>
      <div id="reset-output" hidden>
        <p class="hint">একবার ব্যবহারযোগ্য কোড (১ ঘণ্টা কার্যকর, বন্ধ করলে আর দেখা যাবে না):</p>
        <div class="row"><code id="reset-code" translate="no"></code>
          <button type="button" class="btn outline" data-copy-reset>কপি করুন</button></div>
      </div>
    </section>` : '<p class="hint">রিসেট কোড তৈরি করতে আগে একাউন্টটি সক্রিয় করুন।</p>'}`;
}

function reviewFields(row) {
  const isApplication = row.kind === 'community';
  const details = [
    ['নাম',row.name],['যোগাযোগ',row.contact],
    [isApplication ? 'পরিচয়' : 'বিষয়',(isApplication ? roles : topics)[row.subject]],
    [isApplication ? 'পণ্য' : 'মার্কেট',row.detail],['বার্তা',row.message],['তারিখ',date(row.created)]
  ];
  return `<dl>${renderList(details.filter(([,v]) => v),([label,value]) => `<dt>${label}</dt><dd ${['নাম','যোগাযোগ','বার্তা','পণ্য','মার্কেট'].includes(label) ? 'translate="no"' : ''}>${e(value)}</dd>`)}</dl>
    ${select('status','অবস্থা',row.status,workflows[row.kind].map(s => [s,statusText[s]]))}
    ${input(row,'notes','ব্যক্তিগত নোট',{type:'textarea',max:2000})}
    <p class="hint">নোট শুধু অ্যাডমিনরা দেখতে পাবেন। কোনো বার্তা স্বয়ংক্রিয়ভাবে পাঠানো হবে না।</p>`;
}

const problem = '<div class="problem" role="alert"></div>';
function settingsForm() {
  const s = state.settings;
  const required = {required:true,max:110};
  return `${heading('সাইট সেটিংস','পরিবর্তন সংরক্ষণ করলে তা ওয়েবসাইটে দেখা যাবে।')}
    <form id="settings" data-key="settings" method="post">
      <div class="settings-grid">
        <section class="card"><h2>পরিচিতি ও হোমপেজ</h2><a class="link" href="/api/admin/source" download>মূল ডিরেক্টরি ডাউনলোড করুন</a>
          ${input(s,'siteName','ওয়েবসাইটের নাম',{...required,max:40})}
          ${input(s,'headline','শিরোনাম',required)}
          ${input(s,'accent','শিরোনামের রঙিন অংশ',required)}
          ${input(s,'description','হোমপেজের বিবরণ',{...required,max:600,type:'textarea'})}
          ${input(s,'summary','মোবাইলে সংক্ষিপ্ত বিবরণ',{...required,max:200,type:'textarea'})}
        </section>
        <section class="card"><h2>যোগাযোগ ও সহায়তা</h2>
          ${input(s,'helpline','হেল্পলাইন',{type:'tel',max:30})}
          ${input(s,'email','ইমেইল',{type:'email',max:150})}
          ${input(s,'hours','অফিস সময়',{max:100})}
          ${input(s,'address','অফিসের ঠিকানা',{type:'textarea',max:240})}
          ${input(s,'supportNumber','অনুদান গ্রহণের নম্বর',{type:'tel',max:30})}
          <p class="hint">অনুদানের অংশটি লুকাতে নম্বর খালি রাখুন।</p>
        </section>
      </div>
      ${problem}<button type="submit" class="btn">${icon('check',18)} পরিবর্তন সংরক্ষণ করুন</button>
    </form>`;
}

function edit(key,id,deleting=false,focusField='') {
  const creating = id == null;
  const row = creating ? {} : record(key,id);
  if (!row) return;
  const noun = sections[key][2] || sections[key][0];
  let title = isInbox(key) ? noun : creating ? 'নতুন '+noun : noun+' সম্পাদনা';
  let body;
  const reviewed = key==='suppliers' && row.status==='rejected' && row.shopId==null;
  const missing = key==='products' && !state.categories.length ? 'categories' :
    key==='shops' && !state.markets.length ? 'markets' :
    key==='shops' && !state.products.length ? 'products' : null;
  if (deleting) {
    title = noun+' মুছবেন?';
    body = `<p>“${e(row.name || row.note)}” স্থায়ীভাবে মুছে যাবে। পরে ফিরিয়ে আনা যাবে না।</p>`;
  } else if (missing) {
    body = `<p>আগে একটি ${sections[missing][2]} যোগ করুন।</p>${addBtn(missing)}`;
  } else if (key==='suppliers') body = supplierReview(row);
  else if (isInbox(key)) body = reviewFields(row);
  else if (key==='users') body = userFields(row);
  else body = directoryFields(key,row);
  editor.innerHTML = `<form method="post" data-key="${key}" data-id="${id ?? ''}" data-remove="${deleting}">
    <header class="between"><h2 id="editor-heading">${title}</h2>
      <button type="button" class="tool" data-close aria-label="বন্ধ করুন">${icon('close')}</button></header>
    <div class="edit-body">${body}</div>
    <div class="edit-footer">${problem}
      ${key==='shops' && !missing && !deleting ? `<button type="button" class="link" data-show-matches hidden>${icon('warning',16)}সম্ভাব্য ডুপ্লিকেট <b></b></button>` : ''}
      <div class="row">
      <button type="button" class="btn outline" data-close>বাতিল</button>
      ${(missing && !deleting) || reviewed ? '' : `<button type="submit" class="btn ${deleting ? 'danger' : ''}">${deleting ? 'মুছে ফেলুন' : 'সংরক্ষণ করুন'}</button>`}
    </div></div>
  </form>`;
  initPhotoField($('form',editor),row);
  if (key==='suppliers') initSupplierReview($('form',editor));
  const nestedButton = $('[data-add]',editor);
  if (nestedButton) nestedButton.type = 'button';
  editor.classList.toggle('confirm',deleting);
  if (key==='shops' && !deleting && !missing) {
    draftMatches($('form',editor));
    showMapWarning($('form',editor));
  }
  editor.showModal();
  editor.scrollTop = 0;
  const focus = $('form',editor).elements.namedItem(focusField);
  if (focus) {
    focus.focus();
    focus.scrollIntoView({block:'center'});
  } else $('input:not([disabled]),textarea',editor)?.focus();
}

function payload(form) {
  const data = new FormData(form);
  const body = Object.fromEntries(data);
  const {key,id,remove} = form.dataset;
  if (remove === 'true') return {};
  for (const name of ['published','featured','active']) {
    if (form.elements[name]) body[name] = form.elements[name].checked;
  }
  for (const name of ['categoryId','marketId']) {
    if (name in body) body[name] = Number(body[name]);
  }
  if (key==='shops' || key==='markets') body.productIds = data.getAll('productIds').map(Number);
  if (key==='shops') {
    body.verified = data.has('confirmSupplier') ? data.get('verified') : '';
    delete body.confirmSupplier;
  }
  if (key==='suppliers') body.confirmOwner = data.has('confirmOwner');
  if (key==='users' && +id === state.adminId) body.role='admin';
  return body;
}

async function refresh() {
  state = await request('admin');
  draw();
}

document.addEventListener('submit',async event => {
  event.preventDefault();
  const form = event.target;
  const {auth,key,id,remove} = form.dataset;
  const error = $('.problem',form);
  const button = $('[type=submit]',form);
  if (!button || button.disabled) return;
  error.textContent = '';
  const photoField = $('.photo-field',form);
  if (photoField) photoField.disabled = true;
  button.disabled = true;
  try {
    const body = payload(form);
    if (auth) {
      await request(auth,'POST',body);
      form.reset();
      await connect();
    } else {
      const method = remove === 'true' ? 'DELETE' : id || key==='settings' ? 'PUT' : 'POST';
      const action = 'admin/' + (isInbox(key) && key!=='suppliers' ? 'submissions' : key) + (id ? '/'+id : '');
      if (key==='suppliers' && body.status==='revoke' &&
        !confirm(uiText('পরিচালনার অনুমতি বাতিল করবেন?'))) return;
      if (key==='users' && body.role==='admin' && record(key,+id).role!=='admin' &&
        !confirm(uiText('এই ব্যবহারকারীকে অ্যাডমিন করতে চান?'))) return;
      if (key==='shops' && remove!=='true' && draftMatches(form).length &&
          !confirm(uiText('অন্য তালিকার সঙ্গে মিল রয়েছে। তবুও সংরক্ষণ করবেন?'))) {
        $('#listing-warning',form).scrollIntoView({block:'center'});
        return;
      }
      if (photoChanges.has(form)) body.photo = photoChanges.get(form);
      await request(action,method,body);
      if (method==='POST') { filter=''; query=''; page=1; }
      editor.close();
      try { localStorage.setItem('enterprisers-updated',String(Date.now())); } catch { /* Private browsing */ }
      try {
        await refresh();
        toast(remove === 'true' ? 'তথ্য মুছে ফেলা হয়েছে।' : 'তথ্য সংরক্ষণ করা হয়েছে।');
      } catch { toast('সংরক্ষিত হয়েছে। তালিকা দেখতে পেজটি রিফ্রেশ করুন।'); }
    }
  } catch (err) { error.textContent = err.message; }
  finally {
    if (photoField) photoField.disabled = false;
    button.disabled = false;
  }
});

document.addEventListener('click',async event => {
  const button = event.target.closest('button');
  if (!button) {
    if (event.target.closest('#sidebar a')) root.classList.remove('expanded');
    return;
  }
  const d = button.dataset;
  try {
    if ('toggle' in d) root.classList.toggle('expanded');
    if (button.id==='quality-export') downloadQuality();
    if ('level' in d || 'quality' in d) {
      const selected = d.quality || d.level;
      filter = filter===selected ? '' : selected;
      $('#filter').value = filter;
      page=1;
      result();
    }
    if ('review' in d) await reviewDuplicate(button);
    if ('showMatches' in d) $('#listing-warning',editor).scrollIntoView({block:'center'});
    if ('refresh' in d) { await refresh(); toast('সর্বশেষ তথ্য দেখানো হচ্ছে।'); }
    if ('retry' in d) await connect();
    if ('close' in d) editor.close();
    if (d.edit) edit(d.edit,+d.id,false,d.focus);
    if (d.add) edit(d.add);
    if (d.delete) edit(d.delete,+d.id,true);
    if (d.page) { page += Number(d.page); result(); $('#content').scrollIntoView(); }
    if (d.resetCode) {
      button.disabled = true;
      try {
        const result = await request(`admin/users/${d.resetCode}/reset-code`,'POST',{});
        $('#reset-code',editor).textContent = result.code;
        $('#reset-output',editor).hidden = false;
        toast('রিসেট কোড তৈরি হয়েছে।');
      } finally { button.disabled = false; }
    }
    if ('copyReset' in d) {
      const code = $('#reset-code',editor)?.textContent || '';
      if (code && navigator.clipboard) await navigator.clipboard.writeText(code);
      toast('রিসেট কোড কপি করা হয়েছে।');
    }
    if (button.id === 'signout') {
      await request('logout','POST',{});
      showLogin(false);
    }
  } catch (err) { toast(err.message); }
});

editor.addEventListener('change',event => {
  if (event.target.name !== 'confirmSupplier') return;
  const date = event.target.form.elements.verified;
  date.disabled = !event.target.checked;
  date.required = event.target.checked;
  if (date.required && !date.value) date.value = dhakaDate();
});

editor.addEventListener('input',event => {
  if (event.target.form?.dataset.key==='shops' && ['name','phone','address','mapUrl','marketId','productIds'].includes(event.target.name))
    draftMatches(event.target.form);
  if (event.target.form?.dataset.key==='shops' && ['mapUrl','marketId'].includes(event.target.name))
    showMapWarning(event.target.form);
  if (!event.target.matches('.chooser-search')) return;
  const q = event.target.value.trim().normalize().toLowerCase();
  const options = [...editor.querySelectorAll('.options label')];
  for (const label of options) label.hidden = !label.textContent.toLowerCase().normalize().includes(q);
  $('.options small',editor).hidden = options.some(el => !el.hidden);
});
document.addEventListener('keydown',event => {
  if (event.key==='Escape') root.classList.remove('expanded');
});
