'use strict';

// Keep the Google Maps destination independent of the display coordinates.
// A map camera (@lat,lon) is not necessarily the point selected by its owner.
const supplierGeo = (() => {
  function valid(lat,lng) {
    return Number.isFinite(lat) && Number.isFinite(lng) && lat>=20 && lat<=27 && lng>=87 && lng<=93;
  }
  const manual = row => valid(row.latitude,row.longitude) ? [row.latitude,row.longitude] : null;

  function fromURL(value) {
    if (!value) return null;
    let url,path;
    try {
      url = new URL(value);
      path = decodeURIComponent(url.pathname);
    } catch { return null; }
    if (url.protocol!=='https:' || !['google.com','www.google.com','maps.google.com'].includes(url.hostname)) return null;
    const place = path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
    if (place && valid(+place[1],+place[2])) return [+place[1],+place[2]];
    const query = url.searchParams.get('destination') || url.searchParams.get('query') ||
      url.searchParams.get('q') || path.match(/^\/maps\/(?:place|search)\/([^/]+)/)?.[1] || '';
    const point = query.replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)).match(/^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/);
    return point && valid(+point[1],+point[2]) ? [+point[1],+point[2]] : null;
  }

  function marketPoint(hub) {
    const explicit = manual(hub);
    if (explicit) return explicit;
    const match = marketLocations[hub.id];
    if (match && match[0]===hub.rawName && match[1]===hub.rawCity) return [match[2],match[3]];
    return null;
  }

  function locate(shop,hub) {
    const pin = manual(shop);
    if (pin) return {point:pin,area:false};
    const link = !shop.mapWarning && fromURL(shop.rawMap);
    if (link) return {point:link,area:shop.guide?.linktype==='Area / group' || !shop.name};
    return {point:marketPoint(hub),area:true};
  }

  function distance([lat,lng],[otherLat,otherLng]) {
    const rad = Math.PI/180;
    const hav = Math.sin((otherLat-lat)*rad/2)**2 +
      Math.cos(lat*rad)*Math.cos(otherLat*rad)*Math.sin((otherLng-lng)*rad/2)**2;
    return 12742*Math.asin(Math.min(1,Math.sqrt(hav)));
  }
  function googlePoint(point) {
    return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(point.join(','));
  }
  function google(shop,hub) {
    if (shop.rawMap) return shop.rawMap;
    const pin = manual(shop);
    if (pin) return googlePoint(pin);
    if (shop.guide?.search && !listingQuality.destination(shop.guide.search).problem) return shop.guide.search;
    return mapLink([shop.mapQuery,hub.rawName,hub.rawCity].filter(Boolean).join(', '));
  }
  return {distance,locate,marketPoint,fromURL,google,googlePoint};
})();
if (typeof module!=='undefined') module.exports = supplierGeo;
