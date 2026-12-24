'use strict';

// Inspect stored destinations locally. A valid URL alone cannot verify a shop's pin.
const listingQuality = (() => {
  const text = value => String(value ?? '').trim();
  const digits = value => text(value).replace(/[০-৯]/g,d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
  const normal = value => digits(value).normalize('NFKC').toLowerCase().replace(/[\s#-]+/g,'');
  const missing = value => !text(value) || /^(?:[-–—.]+|n\/?a|none|null|unknown|নেই|অজানা)$/i.test(text(value));
  const invalid = {problem:'invalid'};
  function destination(value) {
    if (missing(value)) return {problem:'missing'};
    let url,path;
    try {
      url = new URL(value);
      path = decodeURIComponent(url.pathname).replace(/\/+$/,'');
    } catch { return invalid; }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return invalid;
    const host = url.hostname;
    const short = {'maps.app.goo.gl':/^\/[\w-]+$/, 'goo.gl':/^\/maps\/[\w-]+$/, 'g.co':/^\/(?:kgs|maps)\/[\w-]+$/};
    if (Object.hasOwn(short,host)) return short[host].test(path) ? {key:host+path} : invalid;
    if (!['maps.google.com','google.com','www.google.com'].includes(host)) return invalid;
    if (!(host==='maps.google.com' && !path) && !/^\/maps(?:\/|$)/.test(path)) return invalid;
    const params = url.searchParams;
    const cid = params.get('cid');
    if (cid) return /^[1-9]\d*$/.test(cid) ? {key:'cid:'+cid} : invalid;
    const placeId = params.get('query_place_id') || params.get('ftid');
    if (text(placeId)) return {key:'place:'+placeId};
    const named = path.match(/^\/maps\/(?:place|search)\/([^/]+)/)?.[1]?.replace(/\+/g,' ');
    const route = path.match(/^\/maps\/dir\/(?:[^/]*\/)?([^/]+)/)?.[1];
    const query = text(params.get('destination') || params.get('query') || params.get('q') || params.get('daddr') || named || route);
    // The @ coordinates on a named place URL can be the camera position.
    const target = digits(query || params.get('ll') || params.get('center') || path.match(/\/@([^/]+)/)?.[1]);
    if (!target) return invalid;
    const point = target.match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)(?:,.*)?$/);
    if (point) {
      const lat = Number(point[1]), lon = Number(point[2]);
      if (Math.abs(lat)>90 || Math.abs(lon)>180) return {problem:'coordinates'};
      // Generous bounds for review only. This is not a country boundary test.
      if (lat<20 || lat>27 || lon<87 || lon>93) return {problem:'outside'};
      return {key:'point:'+lat+','+lon};
    }
    if (!query || !/\p{L}/u.test(target)) return invalid;
    // Keep full place paths with IDs distinct even when two businesses share a name.
    if (path.includes('/data=')) return {key:'path:'+path};
    return {key:'query:'+target.toLowerCase().normalize().replace(/\s+/g,' ')};
  }

  function maps(shops,markets) {
    const cities = new Map(markets.map(m=>[m.id,normal(m.city)]));
    const results = new Map();
    const groups = new Map();
    for (const shop of shops) {
      const {key,problem} = destination(shop.mapUrl);
      results.set(shop.id,{problem:problem || '',peers:[]});
      if (!key) continue;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(shop);
    }
    for (const group of groups.values()) {
      if (group.length<2) continue;
      const districts = new Set(group.map(s=>cities.get(s.marketId)).filter(Boolean));
      const areas = new Set(group.map(s=>s.marketId));
      // A shared building or area pin is common. Imported conflicts still
      // matter while the flagged listings actually share that destination.
      const reported = group.filter(s=>/^Same URL for (different places|two shops)$/i.test(s.guide?.issue || ''));
      const problem = districts.size>1 ? 'districts' : areas.size>1 ? 'markets' : reported.length>1 ? 'reported' : '';
      if (!problem) continue;
      const affected = problem==='reported' ? reported : group;
      const peers = affected.map(s=>s.id);
      for (const row of affected) results.set(row.id,{problem,peers});
    }
    return results;
  }

  function isSupplier(shop) {
    return shop.guide?.kind === 'Shop / supplier' || (!shop.guide?.kind && !!text(shop.name));
  }

  function scan(shops,markets) {
    const reports = maps(shops,markets);
    const byId = new Map(markets.map(m=>[m.id,m]));
    const rows = shops.map(shop => {
      const flags = [];
      const map = reports.get(shop.id);
      const phones = [...new Set([shop.phone,shop.guide?.alt].filter(v=>!missing(v)))];
      if (!phones.length) flags.push('phone');
      if (missing(shop.address)) flags.push('address');
      if (map.problem) flags.push(map.problem==='missing' ? 'missingMap' : 'reviewMap');
      const supplier = isSupplier(shop);
      return {shop,market:byId.get(shop.marketId),phones,flags,map,supplier};
    });
    return rows.sort((a,b)=>Number(b.flags.includes('reviewMap'))-Number(a.flags.includes('reviewMap')) ||
      b.flags.length-a.flags.length || a.shop.id-b.shop.id);
  }
  return {scan,maps,destination,normal,isSupplier};
})();

if (typeof module !== 'undefined') module.exports = listingQuality;
