import { crc32, deflateSync } from 'node:zlib';

const maxSide = 960;
export const imageBodyLimit = maxSide * maxSide * 4 + 20000;

function chunk(name, data) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(name,4,'ascii');
  data.copy(bytes,8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4,-4)),bytes.length-4);
  return bytes;
}

// Only RGB pixels from the editor enter the encoder. No uploaded file, name,
// metadata or externally supplied markup is stored or sent to visitors.
function png(rgb,width,height) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height,4);
  header[8] = 8;
  header[9] = 2;
  const stride = width * 3;
  const rows = Buffer.alloc((stride+1)*height);
  for (let y=0; y<height; y++) {
    const start = y*(stride+1);
    rows[start] = 1; // PNG Sub filter
    for (let x=0; x<stride; x++) {
      const i = y*stride+x;
      rows[start+1+x] = rgb[i] - (x<3 ? 0 : rgb[i-3]);
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(rows,{level:3})),chunk('IEND',Buffer.alloc(0))
  ]);
}

function thumbnail(rgb,width,height) {
  const scale = 192 / Math.max(width,height);
  const w = Math.max(1,Math.round(width*scale));
  const h = Math.max(1,Math.round(height*scale));
  const small = Buffer.alloc(w*h*3);
  // Average the pixels of each source rectangle to keep text and edges smooth.
  for (let y=0; y<h; y++) {
    const bottom = Math.floor((y+1)*height/h);
    for (let x=0; x<w; x++) {
      const right = Math.floor((x+1)*width/w);
      let r=0, g=0, b=0, count=0;
      for (let v=Math.floor(y*height/h); v<bottom; v++) {
        for (let u=Math.floor(x*width/w); u<right; u++) {
          const i = (v*width+u)*3;
          r+=rgb[i]; g+=rgb[i+1]; b+=rgb[i+2]; count++;
        }
      }
      const offset = (y*w+x)*3;
      small[offset] = Math.round(r/count);
      small[offset+1] = Math.round(g/count);
      small[offset+2] = Math.round(b/count);
    }
  }
  return png(small,w,h);
}

export function encodePhoto(photo) {
  const {width,height,pixels} = photo || {};
  if (![width,height].every(v => Number.isInteger(v) && v>0 && v<=maxSide) ||
      typeof pixels !== 'string' || pixels.length !== width*height*4) return null;
  const rgb = Buffer.from(pixels,'base64');
  if (rgb.length !== width*height*3 || rgb.toString('base64') !== pixels) return null;
  const full = png(rgb,width,height);
  return {full,thumb:Math.max(width,height)>192 ? thumbnail(rgb,width,height) : full};
}
