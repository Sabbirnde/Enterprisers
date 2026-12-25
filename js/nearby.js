'use strict';

let activeMap = null;

function closeMap() {
  activeMap?.destroy();
  activeMap = null;
}

function mapRows(entries) {
  const byMarket = new Map(hubs.map(h=>[h.id,h]));
  return entries.filter(r=>r.kind==='shop').map(r=>{
    const shop = shopsById.get(r.id);
    const hub = byMarket.get(r.marketId);
    return {shop,hub,...supplierGeo.locate(shop,hub)};
  });
}

function mapFrame() {
  return `<div class="map-frame">
    <div class="live-map" role="region" aria-label="সরবরাহকারীর ম্যাপ"></div>
    <div class="map-failure" role="status" hidden>ম্যাপ লোড হয়নি। তালিকা থেকে গুগল ম্যাপ খুলুন।</div>
  </div>`;
}

function mapLegend() {
  return `<div class="map-legend row">
    <span class="row"><i></i>তালিকার পিন</span>
    <span class="row"><i class="approx"></i>আনুমানিক এলাকা</span>
    <a href="https://www.geonames.org/" target="_blank" rel="noopener" lang="en">GeoNames</a>
  </div>`;
}

function miniMap() {
  return `<section id="map" class="card inline-map">${mapFrame()}${mapLegend()}
    <div class="between inline-links"><span></span><a class="link" href="#map">${icon('map',17)}বড় ম্যাপ দেখুন ${arrow}</a></div>
  </section>`;
}

function mapPage() {
  const districts = [...new Set(hubs.map(h => h.rawCity))].sort(compareLabels);
  return `<div class="wrap explorer">
    <div class="between explorer-top">
      <div><h1>কাছের পাইকারি দোকান</h1>
        <p>পিনে চাপ দিয়ে গুগল ম্যাপে খুলুন। সংখ্যা দেখালে একসাথে থাকা দোকানগুলো দেখুন।</p></div>
      <button type="button" class="btn" id="locate">${icon('locate',19)}আমার অবস্থান</button>
    </div>
    <form id="map-filters" class="map-filters">
      <label class="map-query row">${icon('search',19)}<input name="query" type="search" maxlength="80" placeholder="দোকান, পণ্য বা এলাকা" aria-label="খুঁজুন"></label>
      <select name="district" aria-label="জেলা"><option value="">সব জেলা</option>
        ${renderList(districts,d=>`<option value="${escapeHTML(d)}">${escapeHTML(d)}</option>`)}</select>
      <select name="market" aria-label="এলাকা / মার্কেট"></select>
      <select name="product" aria-label="পণ্য"></select>
      <button class="link" type="reset">${icon('refreshMap',16)}সব মুছুন</button>
    </form>
    <div class="map-tools between">
      <div class="row">
        <label class="row"><input type="checkbox" form="map-filters" name="suppliers" value="1">শুধু সরবরাহকারী</label>
        <label class="row"><input type="checkbox" form="map-filters" name="pin" value="1">শুধু তালিকার পিন</label>
        <label class="row"><input type="checkbox" form="map-filters" name="phone" value="1">ফোন নম্বরসহ</label>
        <label class="row"><input type="checkbox" form="map-filters" name="verified" value="1">শুধু যাচাইকৃত</label>
      </div>
      <div class="row">
        <label class="row">দূরত্ব<select id="radius">${renderList([1,3,5,10,25,50],km=>`<option value="${km}" ${km===5?'selected':''}>${bn(km)} কিমি</option>`)}</select></label>
        <button id="use-centre" class="link" type="button">${icon('pin',17)}ম্যাপের মাঝ থেকে খুঁজুন</button>
      </div>
    </div>
    <div id="location-status" role="status"></div>
    <section class="explorer-body card">
      <div class="explorer-canvas">${mapFrame()}${mapLegend()}</div>
      <div class="map-list">
        <div class="between map-count"><h2 role="status"></h2>
          <button type="button" class="link" id="fit-map">${icon('expandMap',16)}সব পিন দেখুন</button></div>
        <div class="map-results" tabindex="0" aria-label="খোঁজের ফলাফল"></div>
      </div>
    </section>
    <div class="map-notes between"><p>দূরত্ব সরলরেখায় মাপা হয়। নীল পিনগুলো এলাকার আনুমানিক অবস্থান দেখায়।</p>
      <a class="link" id="list-search" href="#search">তালিকায় দেখুন ${arrow}</a></div>
  </div>`;
}

function mapRecord(row) {
  const {shop,hub,area,point,distance} = row;
  const name = shop.name || hub.name;
  return `<article class="map-record" data-result="${shop.id}">
    <div class="between"><div class="row pin-caption ${!point?'unplaced':area?'approx':''}">
      ${icon('pin',15)}<span>${!point?'স্থানাঙ্ক নেই':area?'আনুমানিক এলাকা':'তালিকার পিন'}</span>
      ${distance==null?'':`<b>${bn(distance.toFixed(1))} কিমি</b>`}</div>
      ${favouriteButton('shop/'+shop.id)}</div>
    <h3><a href="#shop/${shop.id}">${listingThumb(shop)}${name}</a></h3>
    <p>${locationLabel([shop.address,shop.name && hub.name,hub.city])}</p>
    <p>${shop.productIds.map(p=>`<span>${products[p]}</span>`).join(' · ')}</p>
    <div class="row map-actions">
      ${point?`<button type="button" class="link" data-centre="${shop.id}">${icon('locate',16)}পিন দেখুন</button>`:''}
      <a class="link" href="${escapeHTML(supplierGeo.google(shop,hub))}" target="_blank" rel="noopener noreferrer">গুগল ম্যাপ ${icon('externalMap',14)}</a>
      <a class="link" href="#shop/${shop.id}">বিস্তারিত ${arrow}</a>
    </div>
  </article>`;
}

function createMap(container,full) {
  const canvas = $('.live-map',container);
  const failure = $('.map-failure',container);
  if (!window.L) { failure.hidden=false; return null; }
  const tiles = tileConfig;
  const maxZoom = tiles.maxZoom || 19;
  const map = L.map(canvas,{minZoom:2,maxZoom,scrollWheelZoom:full,zoomControl:false,
    attributionControl:false,worldCopyJump:true}).setView([23.75,90.38],7);
  L.control.zoom({zoomInTitle:'Zoom in',zoomOutTitle:'Zoom out'}).addTo(map);
  L.control.attribution({prefix:false,position:'topright'}).addTo(map)
    .addAttribution(tiles.attribution);
  let layer;
  function startTiles() {
    if (layer || !canvas.isConnected) return;
    if (!hasServer || !navigator.onLine) { failure.hidden=false; return; }
    const options = {
      maxZoom,referrerPolicy:'strict-origin-when-cross-origin',updateWhenIdle:true,keepBuffer:1
    };
    if (tiles.subdomains) options.subdomains = tiles.subdomains;
    layer = L.tileLayer(tiles.url,options);
    layer.on('tileload',()=>{ failure.hidden=true; });
    layer.on('load',()=>{
      const tiles = [...canvas.querySelectorAll('.leaflet-tile')];
      failure.hidden = !tiles.length || tiles.some(tile=>tile.naturalWidth>0);
    });
    layer.addTo(map);
  }
  // No requests for off-screen hub previews.
  const observer = new IntersectionObserver(entries=>{
    if (entries.some(entry=>entry.isIntersecting)) { startTiles();observer.disconnect(); }
  });
  observer.observe(canvas);
  const onOnline = () => { if (layer) layer.redraw(); else startTiles(); };
  window.addEventListener('online',onOnline);
  const resize = new ResizeObserver(()=>{
    if (canvas.clientWidth===map.getSize().x && canvas.clientHeight===map.getSize().y) return;
    map.invalidateSize({pan:false});
    fit();
  });
  resize.observe(canvas);
  const icons = L.layerGroup().addTo(map);
  const reference = L.layerGroup().addTo(map);
  let rows=[], origin=null, radius=0;
  const destination = url=>window.open(url,'_blank','noopener,noreferrer');
  const label = row=>row.shop.name || row.hub.name;
  const popup = group => `<div class="map-popup">${renderList(group,row=>`<div>
    <a href="${escapeHTML(supplierGeo.google(row.shop,row.hub))}" target="_blank" rel="noopener noreferrer">
      <b>${label(row)}</b><span class="row">গুগল ম্যাপ ${icon('externalMap',13)}</span></a>
    <a class="link" href="#shop/${row.shop.id}">বিস্তারিত ${arrow}</a></div>`)}</div>`;
  function showGroup(group,point) {
    L.popup({maxWidth:270,minWidth:175,maxHeight:Math.min(200,canvas.clientHeight-95),offset:[0,-14]}).setLatLng(point).setContent(popup(group)).openOn(map);
  }
  function markers() {
    icons.clearLayers();
    const clusters = [];
    for (const row of rows) {
      const xy = map.project(row.point);
      let group = clusters.find(c=>c.xy.distanceTo(xy)<40);
      if (!group) { group={xy,point:row.point,members:[]};clusters.push(group); }
      group.members.push(row);
    }
    for (const {point,members} of clusters) {
      const single = members.length===1;
      const title = single ? label(members[0]) : bn(members.length)+'টি ফলাফল';
      const approximate = members.every(row=>row.area);
      const mixed = !approximate && members.some(row=>row.area);
      const marker = L.marker(point,{icon:L.divIcon({
        className:'supplier-marker'+(approximate?' approx':mixed?' mixed':'')+(single?'':' grouped'),
        html:single?icon('pin',20):`<b>${bn(members.length)}</b>`,iconSize:[36,36],iconAnchor:[18,18]
      }),keyboard:true,riseOnHover:true}).addTo(icons);
      marker.getElement().setAttribute('aria-label',single ? (members[0].shop.rawName || members[0].hub.rawName) : title);
      marker.bindTooltip(title,{direction:'top',offset:[0,-17]});
      marker.on('click',()=>{
        if (single) return destination(supplierGeo.google(members[0].shop,members[0].hub));
        const bounds = L.latLngBounds(members.map(row=>row.point));
        if (!bounds.getNorthEast().equals(bounds.getSouthWest()) && map.getZoom()<19) {
          map.fitBounds(bounds,{padding:[45,45],maxZoom:19});
        } else showGroup(members,point);
      });
    }
  }
  map.on('zoomend',markers);
  map.on('click',event=>{
    if (rows.length===1) return destination(supplierGeo.google(rows[0].shop,rows[0].hub));
    const point = event.latlng.wrap();
    destination(supplierGeo.googlePoint([point.lat.toFixed(6),point.lng.toFixed(6)]));
  });
  function fit() {
    if (origin) map.fitBounds(L.latLng(origin).toBounds(radius*2000),{padding:[15,15],maxZoom:16,animate:false});
    else if (rows.length) map.fitBounds(rows.map(row=>row.point),{padding:[36,36],maxZoom:16,animate:false});
    else map.setView([23.75,90.38],7,{animate:false});
  }
  return {
    update(matches,centre,km) {
      map.closePopup();
      rows=matches.filter(row=>row.point);
      origin=centre;
      radius=km;
      reference.clearLayers();
      if (origin) {
        L.circle(origin,{radius:km*1000,color:'#1768a1',weight:2,fillOpacity:.06,interactive:false}).addTo(reference);
        L.circleMarker(origin,{radius:7,color:'white',fillColor:'#1768d1',fillOpacity:1,interactive:false}).addTo(reference);
      }
      fit();
      markers();
    },
    centre:()=>{const p=map.getCenter().wrap();return [p.lat,p.lng];},
    focus(row) {
      map.setView(row.point,Math.max(16,map.getZoom()),{animate:false});
      showGroup([row],row.point);
    },
    fit,
    destroy() {
      observer.disconnect();resize.disconnect();
      window.removeEventListener('online',onOnline);
      map.remove();
    }
  };
}

function inlineMap(params) {
  const host = $('.inline-map');
  if (!host) return;
  closeMap();
  const rows = mapRows('near' in params ? directory.filter(r=>r.route==='shop/'+params.near) : getMatches('',params));
  const mapped = rows.filter(row=>row.point);
  const link = $('.inline-links a',host);
  link.href='#map?'+new URLSearchParams(params);
  if ('near' in params && !mapped.length && rows[0]) link.href='#map?market='+rows[0].hub.id;
  $('.inline-links span',host).textContent = mapped.length ? bn(mapped.length)+'টি ঠিকানা ম্যাপে' : 'এই এলাকার পিন এখনও যোগ করা হয়নি।';
  if (!mapped.length) {
    $('.map-frame',host).hidden=true;
    $('.map-legend',host).hidden=true;
    return;
  }
  $('.map-frame',host).hidden=false;
  $('.map-legend',host).hidden=false;
  activeMap=createMap(host,false);
  activeMap?.update(mapped);
}

function initMapPage(params) {
  const form = $('#map-filters');
  const fields = form.elements;
  const list = $('.map-results');
  const count = $('.map-count h2');
  const status = $('#location-status');
  const radius = $('#radius');
  const locate = $('#locate');
  const surface = createMap($('.explorer-canvas'),true);
  let origin=null, originLabel='', request=0, matches=[], timer;
  activeMap = {destroy(){ request++; clearTimeout(timer); surface?.destroy(); }};
  const restore = key=>{
    fields[key].value=params.get(key) || '';
    if (fields[key].selectedIndex<0) fields[key].value='';
  };
  fields.query.value = (params.get('query') || '').slice(0,80);
  restore('district');
  fields.market.innerHTML=marketOptions(fields.district.value);
  restore('market');
  fields.product.innerHTML=productOptions('');
  restore('product');
  const toggles=['phone','verified','pin','suppliers'];
  for (const name of toggles) fields[name].checked=params.get(name)==='1';
  const category = params.get('category');
  if (category && groups.some(group=>String(group.id)===category)) {
    const field = document.createElement('select');
    field.name='category';
    field.setAttribute('aria-label','ক্যাটাগরি');
    field.innerHTML='<option value="">সব ক্যাটাগরি</option>'+renderList(groups,g=>`<option value="${g.id}">${g.name}</option>`);
    field.value=category;
    fields.product.before(field);
    fields.product.innerHTML=productOptions(category);
    restore('product');
  }
  function showRows(limit=15) {
    list.innerHTML = matches.length ? renderList(matches.slice(0,limit),mapRecord) +
      (matches.length>limit ? `<button class="btn outline" type="button" data-map-more="${limit+15}">আরও দেখুন ${icon('down',16)}</button>`:'') :
      `<div class="map-empty">${tile('pin',22)}<b>কিছু পাওয়া যায়নি</b><p>${origin?'দূরত্ব বাড়ান বা অন্য এলাকা বেছে নিন।':'অন্য নামে খুঁজুন অথবা ফিল্টার পরিবর্তন করুন।'}</p></div>`;
  }
  function update() {
    clearTimeout(timer);
    const data = new URLSearchParams();
    for (const [key,value] of new FormData(form)) if (value.trim()) data.set(key,value.trim());
    const filters=Object.fromEntries(data);
    const near = params.get('near');
    if (near && origin) data.set('near',near);
    history.replaceState(history.state,'','#map'+(data.size?'?'+data:''));
    data.delete('pin');
    data.delete('suppliers');
    data.delete('near');
    $('#list-search').href='#search'+(data.size?'?'+data:'');
    const rows = mapRows(getMatches(filters.query||'',filters));
    matches=rows.filter(row=>{
      if (filters.suppliers && !listingQuality.isSupplier(row.shop)) return false;
      if (filters.pin && (!row.point || row.area)) return false;
      if (!origin) return true;
      if (!row.point) return false;
      row.distance=supplierGeo.distance(origin,row.point);
      return row.distance<=+radius.value;
    });
    matches.sort((a,b)=>origin ? a.distance-b.distance : Number(!!b.point)-Number(!!a.point) || Number(a.area)-Number(b.area));
    const pinned = matches.filter(r=>r.point).length;
    count.innerHTML=`<span>${bn(matches.length)}টি ফলাফল</span> <small>${bn(pinned)}টি ঠিকানা ম্যাপে</small>`;
    $('#fit-map').disabled=!pinned && !origin;
    status.innerHTML = origin ? `<div class="row"><span>${originLabel}</span><b>${bn(radius.value)} কিমি</b>
      <button type="button" class="link" id="clear-origin">দূরত্ব সরান ${icon('close',15)}</button></div>` : '';
    showRows();
    list.scrollTop=0;
    surface?.update(matches,origin,+radius.value);
  }
  function setOrigin(point,label) {
    request++;
    locate.disabled=false;
    origin=point;
    originLabel=label;
    params.delete('near');
    update();
  }
  if (params.has('near')) {
    const item=directory.find(r=>r.route==='shop/'+params.get('near'));
    const [target]=item ? mapRows([item]) : [];
    if (target?.point) {
      origin=target.point;
      originLabel=(target.area ? target.hub.name : target.shop.name) || target.hub.name;
    }
  }
  form.addEventListener('submit',event=>{event.preventDefault();update();});
  function input(event) {
    const {name,value}=event.target;
    if (name==='district') fields.market.innerHTML=marketOptions(value);
    if (name==='category') fields.product.innerHTML=productOptions(value);
    if (name==='query') {clearTimeout(timer);timer=setTimeout(update,230);}
    else update();
  }
  form.addEventListener('input',input);
  document.querySelectorAll('[form=map-filters]').forEach(el=>el.addEventListener('input',input));
  form.addEventListener('reset',event=>{
    event.preventDefault();
    fields.query.value='';
    fields.district.value='';
    fields.market.innerHTML=marketOptions('');
    if (fields.category) fields.category.value='';
    fields.product.innerHTML=productOptions('');
    for (const name of toggles) fields[name].checked=false;
    radius.value='5';
    setOrigin(null,'');
  });
  $('#fit-map').onclick=()=>surface?.fit();
  $('#use-centre').disabled=!surface;
  $('#use-centre').onclick=()=>setOrigin(surface.centre(),'ম্যাপের মাঝ থেকে');
  radius.onchange=()=>{ if (origin) update(); else if (surface) setOrigin(surface.centre(),'ম্যাপের মাঝ থেকে'); };
  status.onclick=event=>{ if (event.target.closest('#clear-origin')) setOrigin(null,''); };
  locate.onclick=()=>{
    const current=++request;
    locate.disabled=true;
    status.textContent='অবস্থান খোঁজা হচ্ছে…';
    function unavailable() {
      if (request!==current) return;
      locate.disabled=false;
      update();
      status.insertAdjacentHTML('beforeend','<p>অবস্থান পাওয়া যায়নি। ম্যাপ সরিয়ে মাঝ থেকে খুঁজুন।</p>');
    }
    if (!navigator.geolocation) return unavailable();
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if (request===current) setOrigin([coords.latitude,coords.longitude],'আমার অবস্থান থেকে');
    },unavailable,{timeout:10000,maximumAge:60000});
  };
  list.onclick=event=>{
    const target=event.target.closest('button');
    if (!target) return;
    if (target.dataset.centre) {
      const row=matches.find(r=>r.shop.id===Number(target.dataset.centre));
      if (row && surface) {
        surface.focus(row);
        if (smallScreen.matches) $('.map-frame').scrollIntoView({block:'center'});
      }
    } else if (target.dataset.mapMore) {
      const limit=+target.dataset.mapMore;
      showRows(limit);
      list.children[limit-15]?.querySelector('h3 a')?.focus({preventScroll:true});
    }
  };
  update();
}
