'use strict';

function validViewed(ids) {
  return [...new Set(ids)].filter(id => Number.isInteger(id) && products[id]).slice(0,8);
}

function rememberProduct(id) {
  viewed = validViewed([id,...viewed]);
  storeList('viewed-products',viewed);
}

function viewedSection(compact = false) {
  const ids = validViewed(viewed);
  if (!ids.length) return '';
  const links = renderList(ids,id => `<a href="#product/${id}" class="row">${listingThumb(productsById.get(id)) || icon('clock',16)}${products[id]}</a>`);
  const clear = '<button class="link" type="button" data-clear-viewed>তালিকা মুছুন</button>';
  return compact ? `<details class="viewed-products"><summary>সম্প্রতি দেখা পণ্য</summary>
    ${links}${clear}</details>` :
    `<section class="wrap viewed-products">
      <div class="between"><h2>সম্প্রতি দেখা পণ্য</h2>${clear}</div>
      <div class="viewed-links scroller">${links}</div>
    </section>`;
}

function queryField(prefix) {
  return `<input name="query" type="search" role="combobox" autocomplete="off" maxlength="80"
    aria-label="পণ্য, দোকান, জেলা বা ফোন নম্বর" placeholder="পণ্য, দোকান বা জেলা"
    aria-autocomplete="list" aria-expanded="false" aria-controls="${prefix}-options" enterkeyhint="search">
    <div class="suggestions" role="listbox" id="${prefix}-options" aria-label="খোঁজের পরামর্শ" hidden></div>`;
}

function closeSuggestions(field) {
  const list = document.getElementById(field.getAttribute('aria-controls'));
  if (list) list.hidden = true;
  field.setAttribute('aria-expanded','false');
  field.removeAttribute('aria-activedescendant');
}

function showSuggestions(field,matches) {
  closeSuggestions(field);
  if (!searchText(field.value) || !matches.length) return;
  const list = document.getElementById(field.getAttribute('aria-controls'));
  const choices = matches.slice(0,6);
  list.innerHTML = renderList(choices,(item,i) => {
    const shop = item.kind === 'shop' && shopsById.get(item.id);
    const type = shop ? listingType(shop) : item.kind === 'product' ? 'পণ্য' : 'মার্কেট হাব';
    const context = shop ? [item.district,...shop.productIds.map(id => items.find(p => p.id === id).rawName)].join(' · ') : item.subtitle;
    return `<a id="${list.id}-${i}" href="#${item.route}" role="option" aria-selected="false" tabindex="-1">
      ${listingThumb(shop || item) || tile(item.kind === 'product' ? 'grid' : shop ? 'warehouse' : 'pin',18)}
      <span class="suggestion-label"><b>${escapeHTML(item.name)}</b><small>${escapeHTML(context)}</small></span>
      <small>${type}</small>${next}</a>`;
  });
  list.scrollTop = 0;
  list.hidden = false;
  field.setAttribute('aria-expanded','true');
}

function initAutocomplete() {
  const selector = 'input[role="combobox"]';
  document.addEventListener('keydown',event => {
    const field = event.target;
    if (!field.matches(selector) || event.isComposing) return;
    const list = document.getElementById(field.getAttribute('aria-controls'));
    if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      return closeSuggestions(field);
    }
    const active = list.hidden ? null : $('[aria-selected=true]',list);
    if (event.key === 'Enter' && active && !list.hidden) {
      event.preventDefault();
      active.click();
      return;
    }
    if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
    if (list.hidden) showSuggestions(field,getMatches(field.value,Object.fromEntries(new FormData(field.form))));
    if (list.hidden) return;
    event.preventDefault();
    const options = [...list.children];
    const index = options.indexOf(active);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = index < 0 ? (step === 1 ? 0 : options.length-1) : (index+step+options.length)%options.length;
    const selected = options[nextIndex];
    active?.setAttribute('aria-selected','false');
    selected.setAttribute('aria-selected','true');
    field.setAttribute('aria-activedescendant',selected.id);
    selected.scrollIntoView({block:'nearest'});
  });
  // Keep focus on the input until the option's click is dispatched.
  document.addEventListener('mousedown',event => {
    if (event.target.closest('.suggestions a')) event.preventDefault();
  });
  document.addEventListener('focusout',event => {
    if (event.target.matches(selector)) closeSuggestions(event.target);
  });
  document.addEventListener('pointerdown',event => {
    const open = $('input[role="combobox"][aria-expanded=true]');
    if (open && event.target !== open && !event.target.closest('.suggestions')) closeSuggestions(open);
  });
}
