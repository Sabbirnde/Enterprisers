'use strict';

// Used by the admin editor and the SQLite-backed dashboard. No map requests
// leave the application. Short link IDs and destination parameters matter.
const listingDuplicates = (() => {
  const labels = typeof module !== 'undefined' ? require('./catalog-en.js') : catalogEnglish;
  const digits = value => String(value || '').replace(/[০-৯]/g,d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
  const clean = value => digits(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
  const english = new Map(Object.entries(labels).map(([name,label]) => [clean(name),clean(label)]));
  function phone(value) {
    const number = digits(value).replace(/\D/g,'').replace(/^(?:00)?8800?(?=\d{8,10}$)/,'0');
    return number.length >= 6 && !/^(\d)\1+$/.test(number) ? number : '';
  }

  function mapKey(value) {
    let url;
    try { url = new URL(value); } catch { return ''; }
    if (url.protocol !== 'https:') return '';
    const cid = url.searchParams.get('cid');
    if (cid && /^\d+$/.test(cid)) return 'cid:'+cid;
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:utm_.*|entry|g_st|g_ep|hl|source|share|authuser)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    const path = url.pathname.replace(/\/+$/,'');
    if (!url.search && ['', '/maps', '/maps/search'].includes(path)) return '';
    return url.hostname + path + url.search;
  }

  // A small spelling change only counts with corroborating location evidence.
  function nearName(a,b) {
    if (Math.min(a.length,b.length) < 7 || Math.abs(a.length-b.length)>1 ||
        a.replace(/\D/g,'') !== b.replace(/\D/g,'')) return false;
    if (a.length > b.length) return nearName(b,a);
    let i=0;
    while (i<a.length && a[i]===b[i]) i++;
    return a.slice(i + Number(a.length===b.length)) === b.slice(i+1);
  }

  function identity(row) {
    const name = clean(row.name);
    return {
      id:row.id,market:row.marketId,name:english.get(name) || name,
      phones:[...new Set([phone(row.phone),phone(row.guide?.alt)].filter(Boolean))].sort(),
      address:clean(row.address),map:mapKey(row.mapUrl),
      products:[...row.productIds].sort((a,b)=>a-b),
      building:row.guide?.kind === 'Market / building'
    };
  }

  function compare(a,b) {
    if (a.id === b.id) return null;
    const area = a.market != null && a.market === b.market;
    const name = !!a.name && a.name === b.name;
    const number = a.phones.find(n => b.phones.includes(n));
    const address = !!a.address && a.address === b.address;
    const map = !!a.map && a.map === b.map;
    const product = a.products.some(id => b.products.includes(id));
    const similar = !name && area && (address || map || number) && nearName(a.name,b.name);
    const unnamed = !a.name && !b.name && area && address && map && product;
    if (!(number || (name && (area || map)) || similar || unnamed)) return null;
    const reasons = {name,similar,phone:!!number,area,address,map,product};
    const sharedBuilding = a.building && b.building && !number && !product;
    const strong = (name && number) || (name && area && product && a.address === b.address) ||
      (number && area && address && map);
    return {left:a.id,right:b.id,level:sharedBuilding ? 'location' : strong ? 'likely' : 'possible',
      reasons:Object.keys(reasons).filter(key => reasons[key]),number:number || ''};
  }

  // Only compare rows sharing an area, a canonical name or a phone number.
  function scan(shops) {
    const index = new Map();
    const pairs = [];
    for (const shop of shops) {
      const current = identity(shop);
      const keys = ['area:'+current.market,...current.phones.map(n=>'phone:'+n)];
      if (current.name) keys.push('name:'+current.name);
      const candidates = new Set();
      for (const key of keys) {
        if (!index.has(key)) index.set(key,[]);
        const bucket = index.get(key);
        for (const other of bucket) candidates.add(other);
        bucket.push(current);
      }
      for (const other of candidates) {
        const pair = compare(other,current);
        if (pair) pairs.push(pair);
      }
    }
    const order = {likely:0,possible:1,location:2};
    return pairs.sort((a,b) => order[a.level]-order[b.level] || b.reasons.length-a.reasons.length || a.left-b.left || a.right-b.right);
  }
  return {scan,identity,compare};
})();

if (typeof module !== 'undefined') module.exports = listingDuplicates;
