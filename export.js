const stepDuration=800;
// 用首帧统计整圈共用的色表，保留透明索引 0，避免逐帧换色。
function gifColors(pixels) {
  const counts=new Uint32Array(32768);
  const key=(r,g,b)=>((r>>3)<<10)|((g>>3)<<5)|(b>>3);
  for (let i=0;i<pixels.length;i+=4) {
    if (pixels[i+3]>=128) counts[key(pixels[i],pixels[i+1],pixels[i+2])]++;
  }
  const colors=Array.from(counts.keys()).filter(i=>counts[i]).sort((a,b)=>counts[b]-counts[a]).slice(0,255);
  const table=new Uint8Array(768), lookup=new Uint8Array(32768);
  colors.forEach((v,i)=>{
    const rgb=[v>>10,(v>>5)&31,v&31].map(n=>Math.round(255*n/31));
    table.set(rgb,3*i+3);
    lookup[v]=i+1;
  });
  function index(r,g,b) {
    const id=key(r,g,b);
    if (!lookup[id]) {
      let distance=Infinity;
      for (let i=3;i<=colors.length*3;i+=3) {
        const delta=(r-table[i])**2+(g-table[i+1])**2+(b-table[i+2])**2;
        if (delta<distance) {distance=delta;lookup[id]=i/3;}
      }
    }
    return lookup[id];
  }
  return {table,index};
}

// GIF LZW：按低位在前写码，字典满 4096 项时重置。
function gifBlocks(indices) {
  const data=[];
  const dictionary=new Map();
  let bits=0, buffer=0, width=9, next=258;
  function write(code) {
    buffer|=code<<bits;
    bits+=width;
    while (bits>=8) {
      data.push(buffer&255);
      buffer>>>=8;
      bits-=8;
    }
  }
  write(256);
  let prefix=indices[0];
  for (let i=1;i<indices.length;i++) {
    const value=indices[i], key=prefix*256+value;
    const code=dictionary.get(key);
    if (code!==undefined) {prefix=code;continue;}
    write(prefix);
    if (next===4096) {
      write(256);
      dictionary.clear();
      width=9;
      next=258;
    } else {
      if (next===1<<width) width++;
      dictionary.set(key,next++);
    }
    prefix=value;
  }
  write(prefix);
  if (next===1<<width && width<12) width++;
  write(257);
  if (bits) data.push(buffer);
  const blocks=[8];
  for (let i=0;i<data.length;i+=255) {
    const part=data.slice(i,i+255);
    blocks.push(part.length,...part);
  }
  blocks.push(0);
  return new Uint8Array(blocks);
}

async function encodeGif(source,update,count=60,renderStep=null) {
  const frame=document.createElement('canvas');
  const side=512, delay=renderStep?stepDuration/10:5;
  frame.width=frame.height=side;
  const ctx=frame.getContext('2d',{willReadFrequently:true});
  const dimensions=[side&255,side>>8,side&255,side>>8];
  const parts=['GIF89a',new Uint8Array([...dimensions,247,0,0])];
  const indices=new Uint8Array(side*side);
  let palette;
  for (let n=0;n<count;n++) {
    await new Promise(resolve=>requestAnimationFrame(resolve));
    update(n/count);
    ctx.clearRect(0,0,side,side);
    ctx.save();
    ctx.translate(side/2,side/2);
    if (renderStep) renderStep(n);
    else ctx.rotate(n*2*Math.PI/count);
    ctx.drawImage(source,-side/2,-side/2,side,side);
    ctx.restore();
    const pixels=ctx.getImageData(0,0,side,side).data;
    // 新图层会引入新颜色，过程动画每帧使用自己的色表。
    if (!n || renderStep) palette=gifColors(pixels);
    if (!n) {
      parts.push(palette.table,new Uint8Array([33,255,11]),'NETSCAPE2.0',new Uint8Array([3,1,0,0,0]));
    }
    for (let i=0;i<indices.length;i++) {
      const p=i*4;
      indices[i]=pixels[p+3]<128?0:palette.index(pixels[p],pixels[p+1],pixels[p+2]);
    }
    const local=renderStep && n>0;
    parts.push(new Uint8Array([33,249,4,9,delay,0,0,0,44,0,0,0,0,...dimensions,local?135:0]));
    if (local) parts.push(palette.table);
    parts.push(gifBlocks(indices));
  }
  parts.push(new Uint8Array([59]));
  update(1);
  return new Blob(parts,{type:'image/gif'});
}

// ProRes 4444 渐进帧。以下为码流规定的扫描顺序和熵编码参数。
const scanOrder=[
  0,1,8,9,2,3,10,11,16,17,24,25,18,19,26,27,
  4,5,12,20,13,6,7,14,21,28,29,22,15,23,30,31,
  32,33,40,48,41,34,35,42,49,56,57,50,43,36,37,44,
  51,58,59,52,45,38,39,46,53,60,61,54,47,55,62,63
];
const dcCodes=[4,40,40,77,77,112,112];
const runCodes=[6,6,5,5,4,41,41,41,41,40,40,40,40,40,40,76];
const levelCodes=[4,10,5,6,4,40,40,40,40,76];

class SliceBits {
  constructor() {
    this.bytes=[];
    this.value=0;
    this.used=0;
  }
  put(n,value) {
    while (n>0) {
      const take=Math.min(n,8-this.used);
      n-=take;
      this.value=(this.value<<take)|((value>>>n)&((1<<take)-1));
      this.used+=take;
      if (this.used===8) {
        this.bytes.push(this.value);
        this.value=this.used=0;
      }
    }
  }
  code(book,value) {
    const rice=book>>5, exp=(book>>2)&7, prefix=(book&3)+1;
    const limit=prefix<<rice;
    if (value<limit) {
      this.put(1+(value>>rice),1);
      this.put(rice,value);
    } else {
      const word=value-limit+(1<<exp);
      this.put(2*Math.floor(Math.log2(word))+1-exp+prefix,word);
    }
  }
  finish() {
    if (this.used) this.put(8-this.used,0);
    return this.bytes;
  }
}

// 归一化 8×8 DCT，量化矩阵为常数 4，切片量化因子为 4。
const basis=Float64Array.from({length:64},(_,i)=>{
  const k=i>>3;
  return k===0?Math.SQRT1_2/2:Math.cos(Math.PI*k*((i%8)+.5)/8)/2;
});
function transformBlock(data,offset,stride,temp,coeff,start) {
  for (let pass=0;pass<2;pass++) {
    const input=pass?temp:data;
    for (let row=0;row<8;row++) {
      const src=pass?row*8:offset+row*stride;
      for (let k=0;k<8;k++) {
        let sum=0;
        for (let j=0;j<8;j++) sum+=input[src+j]*basis[k*8+j];
        if (pass) coeff[start+k*8+row]=Math.round(sum/4);
        else temp[k*8+row]=sum;
      }
    }
  }
}

function colorSlice(data,width,chroma) {
  const blocks=width/4;
  const coeff=new Int16Array(blocks*64), temp=new Float64Array(64);
  const bits=new SliceBits();
  let last=0, direction=1, book=184;
  for (let b=0;b<blocks;b++) {
    const x=(b>>2)*16+8*((chroma?b>>1:b)&1);
    const y=8*((chroma?b:b>>1)&1);
    transformBlock(data,y*width+x,width,temp,coeff,b*64);
    const value=coeff[b*64], diff=value-last;
    const signed=diff*direction;
    const code=signed<0?-2*signed-1:2*signed;
    bits.code(book,code);
    book=dcCodes[b===0?5:Math.min(6,code)];
    last=value;
    direction=b && diff<0?-1:1;
  }
  let zeros=0, runBook=4, levelBook=5;
  for (let i=1;i<64;i++) {
    for (let p=scanOrder[i];p<coeff.length;p+=64) {
      const v=coeff[p];
      if (!v) {zeros++;continue;}
      bits.code(runBook,zeros);
      bits.code(levelBook,Math.abs(v)-1);
      bits.put(1,v<0?1:0);
      runBook=runCodes[Math.min(zeros,15)];
      levelBook=levelCodes[Math.min(Math.abs(v),9)];
      zeros=0;
    }
  }
  return bits.finish();
}

function alphaSlice(data) {
  const bits=new SliceBits();
  let previous=65535;
  for (let pos=0;pos<data.length;) {
    const alpha=data[pos]*257;
    bits.put(1,1);
    bits.put(16,alpha-previous);
    previous=alpha;
    const start=++pos;
    while (pos<data.length && data[pos]===data[start-1]) pos++;
    const repeat=pos-start;
    if (repeat) bits.put(repeat<16?5:16,repeat);
    else bits.put(1,1);
  }
  return bits.finish();
}

const be16=n=>[n>>>8,n&255];
const be32=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255];
const ascii=s=>Array.from(s,c=>c.charCodeAt(0));

function proresFrame({width,height,data}) {
  const slices=[], sizes=[];
  // 画布边长为 16 的倍数，行末依次缩短至 4、2、1 个宏块。
  for (let y=0;y<height;y+=16) {
    for (let x=0;x<width;) {
      let w=128;
      while (w>width-x) w>>=1;
      const planes=Array.from({length:3},()=>new Float32Array(w*16));
      const alpha=new Uint8Array(w*16);
      for (let i=0;i<alpha.length;i++) {
        const p=((y+Math.floor(i/w))*width+x+i%w)*4;
        const r=data[p],g=data[p+1],b=data[p+2];
        const luma=.2126*r+.7152*g+.0722*b;
        planes[0][i]=64+876*luma/255-512;
        planes[1][i]=(b-luma)*448/(255*.9278);
        planes[2][i]=(r-luma)*448/(255*.7874);
        alpha[i]=data[p+3];
      }
      const [luma,u,v]=planes.map((plane,i)=>colorSlice(plane,w,i!==0));
      const slice=new Uint8Array([64,4,...be16(luma.length),...be16(u.length),...be16(v.length),
        ...luma,...u,...v,...alphaSlice(alpha)]);
      sizes.push(...be16(slice.length));
      slices.push(slice);
      x+=w;
    }
  }
  const length=8+sizes.length+slices.reduce((sum,s)=>sum+s.length,0);
  const head=new Uint8Array([...be32(length+156),...ascii('icpf'),0,148,0,1,...ascii('bft '),
    ...be16(width),...be16(height),192,0,1,1,1,2,0,3,...new Uint8Array(128).fill(4),
    64,...be32(length),...be16(slices.length),48,...sizes]);
  const frame=new Uint8Array(156+length);
  frame.set(head);
  let pos=head.length;
  for (const slice of slices) {frame.set(slice,pos);pos+=slice.length;}
  return new Blob([frame]);
}

// QuickTime 单轨单块。每个摆盘阶段只编码一次，重复使用相同的帧。
function quickTime(frames,width,height) {
  const fps=25, repeats=Math.round(stepDuration*fps/1000);
  const count=frames.length*repeats;
  const atom=(name,...parts)=>{
    const body=new Blob(parts.map(p=>Array.isArray(p)?new Uint8Array(p):p));
    return new Blob([new Uint8Array(be32(body.size+8)),name,body]);
  };
  const nums=(...values)=>values.flatMap(be32);
  const matrix=nums(65536,0,0,0,65536,0,0,0,1073741824);
  const ftyp=atom('ftyp','qt  ',be32(512),'qt  ');
  const mdat=atom('mdat',...frames.flatMap(frame=>Array(repeats).fill(frame)));
  const timing=nums(0,0,0,1000,count*40);
  const mvhd=atom('mvhd',timing,nums(65536,0x01000000,0,0),matrix,new Uint8Array(24),be32(2));
  const tkhd=atom('tkhd',nums(3,0,0,1,0,count*40,0,0,0,0),matrix,nums(width*65536,height*65536));
  const mdhd=atom('mdhd',timing,be32(0));
  const handler=(kind,type)=>atom('hdlr',be32(0),kind,type,new Uint8Array(13));
  const vmhd=atom('vmhd',nums(1,0,0));
  const dinf=atom('dinf',atom('dref',nums(0,1),atom('url ',be32(1))));
  const sample=atom('ap4h',nums(0,1,0),'bft ',nums(512,512),be16(width),be16(height),
    nums(72<<16,72<<16,0),be16(1),[11],'ProRes 4444',new Uint8Array(20),[0,32,255,255],
    atom('fiel',[1,0]),atom('colr','nclc',[0,1,0,1,0,1]));
  const table=atom('stbl',atom('stsd',nums(0,1),sample),atom('stts',nums(0,1,count,40)),
    atom('stsc',nums(0,1,1,count,1)),
    atom('stsz',nums(0,0,count),frames.flatMap(frame=>Array(repeats).fill(frame.size).flatMap(be32))),
    atom('stco',nums(0,1,ftyp.size+8)));
  const media=atom('mdia',mdhd,handler('mhlr','vide'),atom('minf',vmhd,handler('dhlr','url '),dinf,table));
  return new Blob([ftyp,mdat,atom('moov',mvhd,atom('trak',tkhd,media))],{type:'video/quicktime'});
}

async function transparentProcess(canvas,list,render,update) {
  const {width,height}=canvas;
  const ctx=canvas.getContext('2d');
  const frames=[];
  for (let step=0;step<=list.length;step++) {
    await new Promise(resolve=>requestAnimationFrame(resolve));
    update(step/(list.length+1));
    render(list.slice(0,step));
    frames.push(proresFrame(ctx.getImageData(0,0,width,height)));
  }
  update(1);
  return quickTime(frames,width,height);
}

// Android WebM：将彩色画面和透明度分别编码成 VP8 关键帧。
async function encodeVp8(frame) {
  let result;
  let failure;
  const encoder=new VideoEncoder({
    output(chunk) {
      result=new Uint8Array(chunk.byteLength);
      chunk.copyTo(result);
    },
    error(error) {failure=error;}
  });
  try {
    encoder.configure({codec:'vp8',width:frame.codedWidth,height:frame.codedHeight,
      bitrate:12000000,framerate:1,latencyMode:'realtime',hardwareAcceleration:'prefer-software'});
    encoder.encode(frame,{keyFrame:true});
    await encoder.flush();
    if (!result) throw failure || Error('VP8');
    return result;
  } finally {
    frame.close();
    if (encoder.state!=='closed') encoder.close();
  }
}

function ebmlNumber(value) {
  const bytes=[];
  do {
    bytes.unshift(value&255);
    value=Math.floor(value/256);
  } while (value);
  return new Uint8Array(bytes);
}
function ebml(id,...parts) {
  const body=new Blob(parts.map(part=>typeof part==='number'?ebmlNumber(part):part));
  let width=1;
  while (body.size>=2**(7*width)-1) width++;
  return new Blob([ebmlNumber(id),ebmlNumber(2**(7*width)+body.size),body]);
}

async function webmProcess(canvas,list,render,update) {
  if (!window.VideoEncoder || !window.VideoFrame) throw new DOMException('VP8','NotSupportedError');
  const {width,height}=canvas;
  const duration=new DataView(new ArrayBuffer(8));
  duration.setFloat64(0,(list.length+1)*stepDuration);
  const header=ebml(0x1a45dfa3,ebml(0x4282,'webm'),ebml(0x4287,4),ebml(0x4285,2));
  const info=ebml(0x1549a966,ebml(0x2ad7b1,1000000),ebml(0x4489,duration),
    ebml(0x4d80,'breakfast.today'),ebml(0x5741,'breakfast.today'));
  const track=ebml(0x1654ae6b,ebml(0xae,ebml(0xd7,1),ebml(0x73c5,1),
    ebml(0x83,1),ebml(0x86,'V_VP8'),ebml(0x23e383,stepDuration*1000000),
    ebml(0xe0,ebml(0xb0,width),ebml(0xba,height),ebml(0x53c0,1))));
  const clusters=[];
  for (let step=0;step<=list.length;step++) {
    update(step/(list.length+1));
    render(list.slice(0,step));
    const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
    // 将透明度直接写入 Y 平面，保留完整的 0–255 范围。
    const mask=new Uint8Array(width*height*1.5);
    mask.fill(128,width*height);
    for (let i=0;i<width*height;i++) mask[i]=pixels[4*i+3];
    const color=await encodeVp8(new VideoFrame(canvas,{timestamp:0}));
    const alpha=await encodeVp8(new VideoFrame(mask,{format:'I420',codedWidth:width,codedHeight:height,timestamp:0}));
    const block=ebml(0xa1,new Uint8Array([129,0,0,0]),color);
    const extra=ebml(0x75a1,ebml(0xa6,ebml(0xee,1),ebml(0xa5,alpha)));
    clusters.push(ebml(0x1f43b675,ebml(0xe7,step*stepDuration),
      ebml(0xa0,block,ebml(0x9b,stepDuration),extra)));
  }
  update(1);
  return new Blob([header,ebml(0x18538067,info,track,...clusters)],{type:'video/webm'});
}
