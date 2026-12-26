'use strict';

function supplierKind(row) {
  return row.draft?.claimId!=null ? 'মালিকানার আবেদন' : 'দোকান পরিচালনা';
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
  if (claim && row.status==='new') {
    if (row.active) options.push(['approved','পরিচালনার অনুমতি দিন']);
    options.push(['rejected','সংশোধনের জন্য ফেরত দিন']);
  }
  if (shopId!=null) options.push(['revoke','পরিচালনার অনুমতি বাতিল করুন']);
  return `<input type="hidden" name="revision" value="${revision}">
    <div class="between"><b>${supplierKind(row)}</b>${badge(row.status)}</div>
    <div class="info" translate="no">${e(row.name)} · ${e(row.contact)}</div>
    ${current ? `<h3 class="review-heading">বর্তমান তথ্য</h3>${details(current,listingThumb(current))}` : ''}
    ${claim ? `<h3 class="review-heading">দোকানের সঙ্গে সম্পর্ক</h3><p translate="no">${e(draft.reason)}</p>
      <p class="hint">তালিকায় থাকা নম্বরে যোগাযোগ করে মালিকানা নিশ্চিত করুন।</p>` : ''}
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
