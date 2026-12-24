'use strict';

const photoChanges = new WeakMap();

function photoField(key) {
  return `<fieldset class="photo-field">
    <legend>${key==='shops' ? 'দোকানের ছবি' : 'পণ্যের ছবি'}</legend>
    <div class="photo-picker">
      <div class="photo-preview"></div>
      <div>
        <input type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="ছবি বেছে নিন">
        <div class="row">
          <button class="btn outline" type="button" data-pick-photo>${icon('upload',17)}<span></span></button>
          <button class="link" type="button" data-remove-photo>ছবি সরান</button>
          <button class="link" type="button" data-reset-photo>আগের অবস্থায় ফিরুন</button>
        </div>
        <p class="hint">JPG, PNG বা WebP · সর্বোচ্চ ৮ এমবি</p>
        <p class="photo-status" role="status"></p>
      </div>
    </div>
  </fieldset>`;
}

async function preparePhoto(file) {
  if (file.size > 8*1024*1024) throw new Error('৮ এমবির মধ্যে একটি ছবি বেছে নিন।');
  const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer());
  const signature = String.fromCharCode(...bytes);
  const valid = (file.type==='image/jpeg' && signature.startsWith('\xff\xd8\xff')) ||
    (file.type==='image/png' && signature.startsWith('\x89PNG\r\n\x1a\n')) ||
    (file.type==='image/webp' && signature.startsWith('RIFF') && signature.slice(8)==='WEBP');
  if (!valid) throw new Error('JPG, PNG বা WebP ছবি বেছে নিন।');

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d',{alpha:false});
  const source = await createImageBitmap(file);
  try {
    if (source.width * source.height > 32000000)
      throw new Error('ছবির রেজোলিউশন খুব বেশি। ছোট ছবি বেছে নিন।');
    const scale = Math.min(1,960/Math.max(source.width,source.height));
    canvas.width = Math.max(1,Math.round(source.width*scale));
    canvas.height = Math.max(1,Math.round(source.height*scale));
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
  } finally { source.close(); }

  const {width,height} = canvas;
  const rgba = ctx.getImageData(0,0,width,height).data;
  const rgb = new Uint8Array(width*height*3);
  for (let i=0,j=0; i<rgba.length; i+=4) {
    rgb[j++] = rgba[i];
    rgb[j++] = rgba[i+1];
    rgb[j++] = rgba[i+2];
  }
  let binary = '';
  for (let i=0; i<rgb.length; i+=24576)
    binary += String.fromCharCode(...rgb.subarray(i,i+24576));
  return {preview:canvas,photo:{width,height,pixels:btoa(binary)}};
}

function initPhotoField(form,row,previewImage=listingThumb(row)) {
  const field = $('.photo-field',form);
  if (!field) return;
  const file = $('input',field);
  const pick = $('[data-pick-photo]',field);
  const remove = $('[data-remove-photo]',field);
  const reset = $('[data-reset-photo]',field);
  const preview = $('.photo-preview',field);
  const status = $('.photo-status',field);
  const submit = $('[type=submit]',form);

  function renderPhoto(change) {
    if (change===undefined) photoChanges.delete(form);
    else photoChanges.set(form,change?.photo ?? null);
    const saved = change===undefined && previewImage;
    if (change) preview.replaceChildren(change.preview);
    else preview.innerHTML = saved || icon('photo',30);
    const present = !!(saved || change);
    $('span',pick).textContent = present ? 'ছবি বদলান' : 'ছবি বেছে নিন';
    remove.hidden = !present;
    reset.hidden = !previewImage || change===undefined;
    status.textContent = change===null ? 'সংরক্ষণ করলে ছবিটি সরানো হবে।' : '';
  }

  pick.onclick = () => file.click();
  remove.onclick = () => renderPhoto(previewImage ? null : undefined);
  reset.onclick = () => renderPhoto();
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected || field.disabled) return;
    file.value = '';
    field.disabled = submit.disabled = true;
    status.textContent = 'ছবি প্রস্তুত হচ্ছে…';
    try {
      renderPhoto(await preparePhoto(selected));
    } catch (error) {
      status.textContent = error.name==='Error' ? error.message : 'ছবিটি সঠিক নয়। অন্য ছবি বেছে নিন।';
    } finally {
      field.disabled = submit.disabled = false;
    }
  };
  renderPhoto();
}
