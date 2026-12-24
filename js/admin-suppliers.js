'use strict';

function supplierKind(row) {
  if (row.draft?.claimId!=null) return 'মালিকানার আবেদন';
  if (row.shopId==null) return 'নতুন দোকান';
  return row.draft ? 'তথ্য পরিবর্তন' : 'দোকান পরিচালনা';
}

function supplierReview(row) {
  const {draft,shopId,revision} = row;
  const claim = draft?.claimId!=null;
  const current = record('shops',shopId ?? draft?.claimId);
  const details = (shop,photo) => `<section class="review-shop">
    ${photo}
    <h3>${e(shop.name)}</h3>
    <p>${e(lookup('markets',shop.marketId))} · ${e(shop.phone)}</p>
    <p>${e(shop.address)}</p>
    <p>${shop.productIds.map(id=>`<span>${e(lookup('products',id))}</span>`).join(' · ')}</p>
    ${shop.note ? `<p>${e(shop.note)}</p>` : ''}
    ${/^https:\/\//.test(shop.mapUrl) ? `<a href="${e(shop.mapUrl)}" class="link" target="_blank" rel="noopener">গুগল ম্যাপ ${icon('external',14)}</a>` : ''}
  </section>`;
  const options = [];
  if (row.status==='new') {
    if (row.active) options.push(['approved',claim ? 'পরিচালনার অনুমতি দিন' : shopId==null ? 'অনুমোদন ও প্রকাশ করুন' : 'পরিবর্তন অনুমোদন করুন']);
    options.push(['rejected','সংশোধনের জন্য ফেরত দিন']);
  }
  if (shopId!=null) options.push(['revoke','পরিচালনার অনুমতি বাতিল করুন']);
  const url = `/api/supplier-photo/${row.id}/${revision}`;
  const photo = row.photoMode==='replace' ? `<a href="${url}" target="_blank" rel="noopener"><img src="${url}/thumb" alt="দোকানের ছবি"></a>` :
    row.photoMode==='remove' ? '<p>ছবি সরানো হবে</p>' : '';
  const identity = draft && !claim && listingDuplicates.identity({...draft,id:shopId});
  const similar = !identity ? [] : state.shops.filter(shop => {
    if (shop.id===shopId) return false;
    const pair = listingDuplicates.compare(identity,listingDuplicates.identity(shop));
    return pair && pair.level!=='location';
  });
  return `<input type="hidden" name="revision" value="${revision}">
    <div class="between"><b>${supplierKind(row)}</b>${badge(row.status)}</div>
    <div class="info" translate="no">${e(row.name)} · ${e(row.contact)}</div>
    ${current ? `<h3 class="review-heading">বর্তমান তথ্য</h3>${details(current,listingThumb(current))}` : ''}
    ${claim ? `<h3 class="review-heading">দোকানের সঙ্গে সম্পর্ক</h3><p translate="no">${e(draft.reason)}</p>
      <p class="hint">তালিকায় থাকা নম্বরে যোগাযোগ করে মালিকানা নিশ্চিত করুন।</p>` :
      draft ? `<h3 class="review-heading">প্রস্তাবিত তথ্য</h3>${details(draft,photo)}` : ''}
    ${similar.length ? `<div class="info"><b>সম্ভাব্য ডুপ্লিকেট</b>
      ${renderList(similar.slice(0,6),s=>`<p>#${bn(s.id)} · ${e(s.name)} · ${e(s.phone)}</p>`)}</div>` : ''}
    ${row.feedback ? `<div class="info" translate="no">${e(row.feedback)}</div>` : ''}
    ${options.length ? select('status','সিদ্ধান্ত',null,options) : ''}
    ${claim ? `<div hidden data-confirm-owner>${check('confirmOwner','দোকানের মালিকানা নিশ্চিত করেছি',false)}</div>` : ''}
    <div hidden data-return>${input({},'feedback','আবেদনকারীকে জানান',{type:'textarea',max:800})}</div>
    <p hidden data-revoke class="hint">দোকানের তথ্য থাকবে। এই একাউন্ট আর দোকান পরিচালনা করতে পারবে না।</p>`;
}

function initSupplierReview(form) {
  const status = form.elements.status;
  if (!status) return;
  status.onchange = () => {
    const rejected = status.value==='rejected';
    $('[data-return]',form).hidden = !rejected;
    form.elements.feedback.required = rejected;
    $('[data-revoke]',form).hidden = status.value!=='revoke';
    if (form.elements.confirmOwner) {
      $('[data-confirm-owner]',form).hidden = status.value!=='approved';
      form.elements.confirmOwner.required = status.value==='approved';
    }
  };
}
