'use strict';

const dhakaDate = () => new Date(Date.now() + 6 * 3600000).toISOString().slice(0,10);
function isVerified(shop) {
  const date = shop.verified;
  return !!shop.name && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= dhakaDate() &&
    !isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
}

const $ = (selector, root = document) => root.querySelector(selector);
const bn = value => String(value).replace(/[0-9]/g, digit => '০১২৩৪৫৬৭৮৯'[digit]);
const escapeHTML = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const renderList = (items, view) => items.map(view).join('');
const icon = (name, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24"
  fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
  aria-hidden="true">${paths[name]}</svg>`;
const tile = (name, size) => `<span class="tile ${name}">${icon(name, size)}</span>`;
// Thumbnails accompany a visible listing name. Only our numeric image IDs
// can be used here, including in admin tables and autocomplete suggestions.
function listingThumb(row) {
  const id = row?.imageId;
  return Number.isSafeInteger(id) && id>0
    ? `<img class="listing-thumb" src="/api/images/${id}/thumb" alt="" loading="lazy" decoding="async">` : '';
}
const arrow = icon('arrow', 18);
const next = icon('next', 16);
