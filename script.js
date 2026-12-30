const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const api = window.xhs && window.xhs.miniTool;
const foods = [
  '🍞面包 🥐可颂 🥯贝果 🥪三明治 🍙饭团 🥞煎饼 🧇华夫饼 🌽玉米',
  '🍳煎蛋 🥚水煮蛋 🥓培根 🌭香肠 🥣酸奶',
  '🧀芝士 🥑牛油果 🧈黄油 🥜花生',
  '🍓草莓 🍌香蕉 🍎苹果 🫐蓝莓 🍊橙子 🍇葡萄 🍅番茄',
  '☕咖啡 🍵茶 🧃果汁 🥛牛奶 🥛豆浆'
];
// 固定的画布尺寸，独立于餐盘半径。最小圆盘直径为 500。
const foodSizes = {
  '🍞':500,'🥐':410,'🥯':380,'🥪':460,'🍙':320,'🥞':430,'🧇':420,'🌽':490,
  '🍳':390,'🥚':205,'🥓':390,'🌭':410,'🥣':340,
  '🧀':235,'🥑':320,'🧈':175,'🥜':90,
  '🍓':135,'🍌':480,'🍎':275,'🫐':95,'🍊':260,'🍇':310,'🍅':245,
  '☕':340,'🍵':305,'🧃':300,'🥛':290
};
const roundFoods = new Set(Array.from('🥯🥞🍳🥚🥣🍎🫐🍊🍅☕🍵'));
const edit = $('#edit');

function foodBounds(item) {
  const size = foodSizes[item.icon];
  if (item.icon==='🌭') return [size*.91,size*.3];
  if (item.icon==='🍳') return [size*.94,size*.65];
  if (item.icon==='🍞') return [size*.89,size*.94];
  return [size,size];
}

function positionEdit() {
  if (!selected) return;
  const rect = canvas.getBoundingClientRect();
  const scale = rect.width/1200;
  const c = Math.cos(plateAngle), s = Math.sin(plateAngle);
  const {x,y,angle,icon} = selected;
  const [w,h] = foodBounds(selected);
  const round = roundFoods.has(icon);
  const a = Math.abs(Math.cos(angle+plateAngle)), b = Math.abs(Math.sin(angle+plateAngle));
  const width = round ? w : w*a+h*b;
  const height = round ? w : h*a+w*b;
  edit.classList.toggle('round',round);
  edit.style.left = rect.left+rect.width/2+(x*c-y*s)*radius()*scale+'px';
  edit.style.top = rect.top+rect.height/2+(x*s+y*c)*radius()*scale+'px';
  edit.style.width = Math.max(62,width*scale+8)+'px';
  edit.style.height = Math.max(62,height*scale+8)+'px';
}

// 盘径变化后也给旋转后的素材和边缘按钮留空间。
function constrainFood(item,r) {
  const [w,h] = foodBounds(item);
  const extent = roundFoods.has(item.icon) ? w/2 : Math.hypot(w,h)/2;
  const limit = Math.min(.86,(555-extent)/r);
  const distance = Math.hypot(item.x,item.y);
  if (distance>limit) {
    item.x*=limit/distance;
    item.y*=limit/distance;
  }
}

function containsFood(item,x,y) {
  const dx=x-item.x*radius(), dy=y-item.y*radius();
  const c=Math.cos(item.angle), s=Math.sin(item.angle);
  const [w,h]=foodBounds(item);
  const u=(dx*c+dy*s)/Math.max(65,w/2);
  const v=(dy*c-dx*s)/Math.max(65,h/2);
  return roundFoods.has(item.icon) ? u*u+v*v<=1 : Math.abs(u)<=1 && Math.abs(v)<=1;
}

const foodImages = new Map();
for (const [icon, path] of Object.entries({
  '🍞': 'staples/toast.png',
  '🍳': 'protein/fried-egg.png',
  '🌭': 'protein/sausage.png'
})) {
  const picture = new Image();
  picture.src = './assets/foods/' + path;
  foodImages.set(icon, picture);
}
const settings = [
  [plateStyles.map(p => p.name), ['圆盘','椭圆','圆角方盘'], plateStyles.map(p => p.name), ['彩绘','光面','细纹'], ['白圈','点点','双线','素面']],
  [['叉勺','筷子','双勺','不放餐具'], ['叉勺','筷子','双勺'], ['木棕','海蓝','朱红','墨黑'], ['光面','木纹'], ['素面','条纹','圆点']]
];
const plate = [0,0,0,0,0];
const tools = [3,0,0,0,0];
const sizes = [50,50];
const image = $('#placeholder');
let plateAngle = 0;
let mode = 0, items = [], selected = null, drag = null, timer;
function toast(message) {
  clearTimeout(timer);
  $('output').textContent = message;
  $('output').hidden = false;
  timer = setTimeout(() => { $('output').hidden = true; }, 1900);
}
function radius() { return 250 + sizes[0]*1.8; }
function outline(ctx, r) {
  ctx.beginPath();
  if (plate[1] === 2) {
    const a = r*.64;
    ctx.moveTo(-a,-r);
    ctx.arcTo(r,-r,r,r,r-a);
    ctx.arcTo(r,r,-r,r,r-a);
    ctx.arcTo(-r,r,-r,-r,r-a);
    ctx.arcTo(-r,-r,r,-r,r-a);
    ctx.closePath();
  } else ctx.arc(0,0,r,0,2*Math.PI);
}
// 沿盘壁叠画长短不一的弧线。固定笔迹，转动或缩放时不闪动。
function drawBasin(ctx, r) {
  const shadow = ['#dc8d34', '#527f95', '#bc6252'][plate[2]];
  ctx.save();
  ctx.scale(r/315, r/315);
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 每组沿盘壁来回蹭色，折返点交错，留出不规则的纸缝。
  ctx.strokeStyle = shadow;
  let seed = 163;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function rub(start, turns, pressure) {
    let a = start;
    let d = 232 + random()*6;
    for (let i=0; i<turns; i++) {
      const back = i%2;
      const end = a + (back ? -3-random()*5 : 6+random()*6);
      const edge = back ? 226+random()*12 : 242+random()*13;
      ctx.beginPath();
      ctx.globalAlpha = pressure*(.58+random()*.42);
      ctx.lineWidth = 3+random()*3.6;
      for (let j=0; j<=9; j++) {
        const t = j/9;
        const angle = (a+(end-a)*t)*Math.PI/180;
        const dist = d+(edge-d)*t+(j && j<9 ? (random()-.5)*4 : 0);
        ctx.lineTo(dist*Math.cos(angle), dist*Math.sin(angle));
      }
      ctx.stroke();
      a=end;
      d=edge;
    }
  }
  rub(159,3,.31);
  rub(174,7,.32);
  rub(193,13,.55);
  rub(217,9,.48);
  rub(239,7,.46);
  rub(262,5,.39);
  rub(280,3,.28);
  rub(312,3,.22);
  rub(180,9,.25);
  rub(202,11,.22);
  rub(231,9,.19);

  // 高光靠近盘底，短线集中在一处，右侧隔开几笔轻擦。
  ctx.strokeStyle = '#fffefa';
  function chalk(width, opacity, points) {
    ctx.globalAlpha = opacity;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.stroke();
  }
  chalk(4, .62, [[209,99],[204,111],[198,116]]);
  chalk(5, .76, [[197,124],[191,134],[185,138]]);
  chalk(4, .69, [[174,151],[168,161],[157,169]]);
  chalk(5, .72, [[158,171],[143,184],[130,189]]);
  chalk(5, .89, [[148,184],[127,204],[131,191]]);
  chalk(6, .92, [[120,194],[103,216],[109,200]]);
  chalk(4, .85, [[119,212],[106,221],[95,224]]);
  chalk(5, .91, [[96,207],[77,226],[81,214],[62,229]]);
  chalk(4, .78, [[84,230],[72,234],[55,236]]);
  chalk(4, .71, [[60,222],[46,229],[36,230]]);
  chalk(3, .61, [[26,235],[11,237]]);
  ctx.restore();
}
function drawPlate(ctx, r, color) {
  ctx.save();
  if (plate[1] === 1) ctx.scale(1,.78);
  if (!plate[2] && plate[1] !== 2 && !plate[3] && !plate[4]) {
    const d = r*2.415;
    if (image.naturalWidth) ctx.drawImage(image,-d/2,-d/2,d,d);
  } else {
    outline(ctx, r);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.clip();
    if (plate[3] !== 1 && image.naturalWidth) {
      ctx.globalAlpha = .28;
      ctx.drawImage(image,-r,-r,2*r,2*r);
      ctx.globalAlpha = 1;
    }
    if (plate[3] === 2) {
      ctx.fillStyle = 'rgba(120,76,32,.12)';
      for(let y=-r;y<r;y+=10) ctx.fillRect(-r,y,2*r,2);
    }
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 5;
    if (plate[4] === 1) { ctx.lineCap='round'; ctx.setLineDash([1,22]);ctx.lineWidth=10; }
    if (plate[4] !== 3) { outline(ctx, r-20);ctx.stroke(); }
    if (plate[4] === 2) { outline(ctx, r-34);ctx.stroke(); }
  }
  if (plate[1] === 0) drawBasin(ctx, r);
  ctx.restore();
}
function drawTools(r) {
  if (tools[0] === 3) return;
  const scale = .75 + sizes[1]/200;
  for(const side of (tools[0] === 1 ? [1] : [-1,1])) {
    ctx.save();
    ctx.translate(side*(r+85),0);
    ctx.scale(scale,scale);
    ctx.strokeStyle = ctx.fillStyle = ['#a47351','#558199','#db624b','#383332'][tools[2]];
    ctx.lineCap='round';
    function line(x,y,end,width) {
      ctx.lineWidth=width;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,end);ctx.stroke();
    }
    const chop = tools[0] === 1;
    const handles = chop ? [-14,14] : [0];
    handles.forEach(x => line(x,chop ? -217 : -99,210,chop ? 13 : 23));
    if (!chop) {
      ctx.beginPath();
      if (side === -1 && !tools[0]) {
        for(let x=-30;x<=30;x+=20) line(x,-218,-146,11);
        ctx.beginPath();ctx.arc(0,-146,35,0,Math.PI);
      } else ctx.ellipse(0,-164,46,70,0,0,Math.PI*2);
      ctx.fill();
    }
    handles.forEach(x => {
      if (tools[3]) {ctx.strokeStyle='rgba(255,255,255,.36)';line(x-3,-88,194,3);}
      ctx.fillStyle='white';
      for(let y=130;tools[4] && y<190;y+=20) {
        if (tools[4]===1) ctx.fillRect(x-(chop?6:11),y,chop?12:22,6);
        else {ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();}
      }
    });
    ctx.restore();
  }
}
function draw() {
  const color = plateStyles[plate[2]].color;
  const rgb = color.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16));
  const tint = 'rgb('+rgb.map(v=>Math.round(255*.85+v*.15)).join(',')+')';
  document.body.style.backgroundColor = tint;
  ctx.fillStyle=tint;
  ctx.fillRect(0,0,1200,1200);
  ctx.save();
  ctx.translate(600,600);
  const r=radius();
  drawTools(r);
  items.forEach(item=>constrainFood(item,r));
  paintBreakfast(ctx,items);
  ctx.restore();
  positionEdit();
}

function paintBreakfast(ctx, list) {
  const r=radius();
  ctx.rotate(plateAngle);
  drawPlate(ctx, r,plateStyles[plate[2]].color);
  list.forEach(item => {
    if (item.hidden) return;
    ctx.save();
    ctx.translate(item.x*r,item.y*r);
    ctx.rotate(item.angle);
    const size = foodSizes[item.icon];
    const picture = foodImages.get(item.icon);
    if (picture) {
      ctx.drawImage(picture,-size/2,-size/2,size,size);
    } else {
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font=size+'px "Apple Color Emoji","Noto Color Emoji",sans-serif';
      ctx.fillText(item.icon,0,0);
    }
    ctx.restore();
  });
}

const layers=$('#layers');
function closeLayers() {
  layers.hidden=true;
  $('#layerButton').setAttribute('aria-expanded','false');
}
function closeMenus() {
  closeLayers();
  $('main').classList.remove('food-open');
  $('header').removeAttribute('aria-hidden');
  $('#choices').setAttribute('aria-hidden','true');
  $('#options').hidden=true;
  $('#size').hidden=false;
  document.querySelectorAll('[aria-expanded]').forEach(el=>el.setAttribute('aria-expanded','false'));
}
function select(item) {
  selected=item;
  $('#edit').hidden=!item;
  draw();
}
function menu(button, panel, labels, active, action, food) {
  const open=button.getAttribute('aria-expanded')==='true';
  closeMenus();select(null);
  if (open) return;
  button.setAttribute('aria-expanded','true');
  panel.textContent='';
  if (food) {
    $('main').classList.add('food-open');
    $('header').setAttribute('aria-hidden','true');
    panel.setAttribute('aria-hidden','false');
    const back=document.createElement('button');
    back.textContent='‹';
    back.className='back';
    back.setAttribute('aria-label','返回食物分类');
    back.addEventListener('click',closeMenus);
    panel.appendChild(back);
  } else panel.hidden=false;
  $('#size').hidden=!food;
  labels.forEach((label,i)=>{
    const option=document.createElement('button');
    if (food) {
      const key = Array.from(label)[0];
      const picture = foodImages.get(key);
      const icon = picture ? picture.cloneNode() : document.createElement('b');
      if (picture) {
        icon.alt = '';
        if (!picture.complete) {
          option.disabled = true;
          picture.addEventListener('load', () => { option.disabled = false; }, {once:true});
        } else if (!picture.naturalWidth) option.disabled = true;
      } else icon.textContent = key;
      option.setAttribute('aria-label',label.slice(key.length));
      option.appendChild(icon);
    } else if (button.textContent.trim()==='图案') {
      option.className='pattern '+(mode?'tool':'plate')+' pattern-'+i;
      option.setAttribute('aria-label',label);
    } else option.textContent=label;
    option.setAttribute('aria-pressed',String(i===active));
    option.addEventListener('click',()=>{closeMenus();action(i);draw();});
    panel.appendChild(option);
  });
}
document.querySelectorAll('header button').forEach((button,index)=>{
  button.addEventListener('click',()=>menu(button,$('#choices'),foods[index].split(' '),-1,i=>{
    const n=items.length;
    // 抵消当前盘面旋转，让新食物以选择区的朝向出现。
    const item={name:foods[index].split(' ')[i].slice(2),icon:Array.from(foods[index].split(' ')[i])[0],x:n ? 0.5*Math.cos(n*2.4):0,y:n ? 0.5*Math.sin(n*2.4):0,angle:-plateAngle};
    items.push(item);select(item);
  },true));
});
document.querySelectorAll('nav button').forEach((button,index)=>{
  button.addEventListener('click',()=>{
    if (index===5) {
      closeMenus();mode=1-mode;
      if (mode && tools[0]===3) tools[0]=tools[1];
      button.querySelector('span').textContent=mode?'换餐盘':'选餐具';
      button.querySelector('img').src='./assets/icons/'+(mode?'plate':'cutlery-bow')+'.svg';
      $('input').value=sizes[mode];
      $('input').setAttribute('aria-label',mode?'餐具大小':'餐盘大小');
      select(null);return;
    }
    const state=mode?tools:plate;
    const labels=settings[mode][index].slice();
    const count=labels.length;
    if (!index) labels.push('清空食物','保存图片');
    menu(button,$('#options'),labels,state[index],i=>{
      if (i===count) {items=[];return;}
      if (i>count) {openExport();return;}
      state[index]=i;
      if (!mode && index===0) plate.splice(0,5,i,0,i,0,0);
      if (!mode && index===2) plate[0]=i;
      if (mode && index===0 && i!==3) tools[1]=i;
      if (mode && index===1) tools[0]=i;
      if (mode && index>1 && tools[0]===3) tools[0]=tools[1];
    });
  });
});
$('input').addEventListener('input',e=>{sizes[mode]=Number(e.target.value);draw();});
$('#done').addEventListener('click',()=>select(null));
$('#remove').addEventListener('click',()=>{
  if (!selected) return;
  items.splice(items.indexOf(selected),1);
  select(null);
});
$('#rotate').addEventListener('click',e=>{
  if (selected && e.detail===0) {selected.angle+=Math.PI/8;draw();}
});
new ResizeObserver(positionEdit).observe(canvas);
function point(e) {
  const rect=canvas.getBoundingClientRect();
  return [(e.clientX-rect.left)*1200/rect.width-600,(e.clientY-rect.top)*1200/rect.height-600];
}
// 将触点转换到旋转前的盘面坐标，保持食物拖动方向跟手。
function localPoint(x,y) {
  const c=Math.cos(plateAngle), s=Math.sin(plateAngle);
  return [x*c+y*s,y*c-x*s];
}
const desk=$('main');
desk.addEventListener('pointerdown',e=>{
  if (exportBox.open || drag || e.button!==0 || e.target.closest('header,nav,section,#size')) return;
  const handle = e.target.closest('#edit button');
  if (handle && (!selected || handle.id!=='rotate')) return;
  closeMenus();
  const [px,py]=point(e);
  const [x,y]=localPoint(px,py);
  const r=radius();
  const hit=handle ? selected : items.slice().reverse().find(t=>!t.hidden && containsFood(t,x,y));
  select(hit);
  desk.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,item:hit,rotate:handle?.id==="rotate",dx:x-(hit?hit.x*r:0),dy:y-(hit?hit.y*r:0),px,py};
});
desk.addEventListener('pointermove',e=>{
  if (!drag || e.pointerId!==drag.id) return;
  const [px,py]=point(e);
  if (drag.rotate) {
    const [x,y]=localPoint(px,py);
    const dx=x-drag.item.x*radius(), dy=y-drag.item.y*radius();
    if (!drag.moved && Math.hypot(px-drag.px,py-drag.py)<14) return;
    drag.moved=true;
    if (Math.hypot(dx,dy)<10) return;
    drag.item.angle+=Math.atan2(drag.dx*dy-drag.dy*dx,drag.dx*dx+drag.dy*dy);
    drag.dx=dx;
    drag.dy=dy;
  } else if (!drag.item) {
    if (Math.hypot(px,py)>45 && Math.hypot(drag.px,drag.py)>45) {
      plateAngle+=Math.atan2(drag.px*py-drag.py*px,drag.px*px+drag.py*py);
    }
    drag.px=px;
    drag.py=py;
  } else {
    const [x,y]=localPoint(px,py);
    const dx=x-drag.dx, dy=y-drag.dy;
    drag.item.x=dx/radius();
    drag.item.y=dy/radius();
  }
  draw();
});
function endGesture(e) {
  if (!drag || drag.id!==e.pointerId) return;
  if (drag.rotate && !drag.moved && e.type==='pointerup') {
    drag.item.angle+=Math.PI/8;
    draw();
  }
  drag=null;
}
['pointerup','pointercancel','lostpointercapture'].forEach(type=>desk.addEventListener(type,endGesture));
async function safeArea() {
  if (!api || !api.getWindowInfo) return;
  try {
    const info=await api.getWindowInfo();
    const buttons=info.menuButtons||{};
    const top=Object.keys(buttons).reduce((v,k)=>Math.max(v,buttons[k] && buttons[k].bottom || 0),info.safeArea.top);
    $('main').style.setProperty('--top',top+'px');
    $('main').style.setProperty('--bottom',Math.max(0,info.windowHeight-info.safeArea.bottom || 0)+'px');
  } catch(e) { /* 使用 CSS 安全区 */ }
}
safeArea();
window.addEventListener('resize',safeArea);
function ready() {draw();image.hidden=true;}
if (image.complete) ready();
else image.addEventListener('load',ready);

// 列表从上到下，画布从下到上。
function renderLayers() {
  const scroll=layers.scrollTop;
  layers.replaceChildren();
  for (const item of [...items].reverse()) {
    const row=document.createElement('div');
    row.className='layer-row';
    row.innerHTML='<button class="eye"><svg viewBox="0 0 24 24"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3L21 21"/></svg></button><div class="layer-thumb"></div><button class="grip"></button>';
    const eye=row.querySelector('.eye'), grip=row.querySelector('.grip');
    const thumb=row.querySelector('.layer-thumb');
    const picture=foodImages.get(item.icon);
    if (picture) thumb.append(picture.cloneNode());
    else thumb.textContent=item.icon;
    function syncEye() {
      row.classList.toggle('muted',!!item.hidden);
      eye.setAttribute('aria-label',(item.hidden?'显示':'隐藏')+item.name);
      row.querySelector('.slash').style.display=item.hidden?'':'none';
    }
    syncEye();
    eye.onclick=()=>{item.hidden=!item.hidden;syncEye();draw();};
    grip.setAttribute('aria-label','调整'+item.name+'图层');
    function shift(target) {
      const from=items.length-1-items.indexOf(item);
      const to=Math.max(0,Math.min(items.length-1,target));
      if (from===to) return;
      items.splice(items.indexOf(item),1);
      items.splice(items.length-to,0,item);
      const neighbor=layers.children[to];
      if (to>from) neighbor.after(row);
      else neighbor.before(row);
      draw();
    }
    grip.onkeydown=e=>{
      if (!['ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      shift(items.length-1-items.indexOf(item)+(e.key==='ArrowUp'?-1:1));
      grip.focus();
    };
    grip.onpointerdown=e=>{
      if (e.button!==0) return;
      e.preventDefault();
      layers.setPointerCapture(e.pointerId);
      row.classList.add('dragging');
      let y=e.clientY, frame;
      function update() {
        const rect=layers.getBoundingClientRect();
        if (y<rect.top+25) layers.scrollTop-=5;
        if (y>rect.bottom-25) layers.scrollTop+=5;
        shift(Math.floor((y-layers.firstElementChild.getBoundingClientRect().top)/row.offsetHeight));
        frame=requestAnimationFrame(update);
      }
      layers.onpointermove=event=>{y=event.clientY;};
      layers.onlostpointercapture=()=>{
        cancelAnimationFrame(frame);
        row.classList.remove('dragging');
        layers.onpointermove=layers.onlostpointercapture=null;
      };
      update();
    };
    layers.append(row);
  }
  const base=document.createElement('div');
  base.className='layer-row';
  base.innerHTML='<canvas class="layer-base" width="160" height="160" aria-label="餐盘（固定底层）"></canvas>';
  const preview=base.firstChild.getContext('2d');
  preview.translate(80,80);
  preview.rotate(plateAngle);
  drawPlate(preview,72,plateStyles[plate[2]].color);
  layers.append(base);
  layers.scrollTop=scroll;
}
$('#layerButton').onclick=()=>{
  const opening=layers.hidden;
  closeMenus();
  select(null);
  if (opening) {
    layers.hidden=false;
    $('#layerButton').setAttribute('aria-expanded','true');
    renderLayers();
  }
};
$('#saveButton').onclick=openExport;
const exportBox=$('#exportBox');
const statusText=$('#status'), progress=$('progress'), download=$('#download');
let exportJob=0;
const processButton=$('#processButton');
function showFormats(show) {
  $('#processOptions').hidden=!show;
  processButton.setAttribute('aria-expanded',String(show));
}
processButton.onclick=()=>{
  statusText.textContent='';
  download.hidden=true;
  download.onclick=null;
  showFormats($('#processOptions').hidden);
};
$('#cancelProcess').onclick=()=>showFormats(false);
function openExport() {
  showFormats(false);
  closeMenus();
  select(null);
  statusText.textContent='';
  progress.hidden=download.hidden=true;
  exportBox.showModal();
}
$('#dismiss').onclick=()=>exportBox.close();
exportBox.onclose=()=>{
  exportJob++;
  download.onclick=null;
  setBusy(false);
};
function setBusy(value) {
  exportBox.querySelectorAll('[data-format],#download,#processButton').forEach(button=>button.disabled=value);
}
async function saveFile(blob,ext) {
  const video=blob.type.startsWith('video/');
  if (!api) {
    if (window.showSaveFilePicker && window.top===window) {
      const handle=await window.showSaveFilePicker({
        suggestedName:'今日早餐.'+ext,
        types:[{description:ext.toUpperCase(),accept:{[blob.type]:['.'+ext]}}]
      });
      const writer=await handle.createWritable();
      await writer.write(blob);
      await writer.close();
      return '保存完成';
    }
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='今日早餐.'+ext;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    return '请在浏览器下载列表查看结果';
  }
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
  const filePath=ext!=='webm' && api.writeTempFile ? (await api.writeTempFile({data})).filePath : data;
  if (api.saveMediaToPhotosAlbum) {
    const result=await api.saveMediaToPhotosAlbum({items:[{type:video?'video':'image',filePath}]});
    if (result.results?.[0]?.errCode!==0) throw result.results?.[0] || result;
  } else if (!video) await api.saveImageToPhotosAlbum({filePath});
  else throw Error();
  return '保存完成';
}
async function generate(format) {
  const job=++exportJob;
  const active=()=>job===exportJob && exportBox.open;
  const list=items.filter(item=>!item.hidden).map(item=>({...item}));
  showFormats(false);
  const processGif=format==='processGif';
  const video=format==='video';
  // 仅安卓小红书小工具切换 WebM，普通网页和未识别的设备保持 MOV。
  const androidApp=api && /Android/i.test(navigator.userAgent);
  const videoExt=androidApp?'webm':'mov';
  function offerGif(message) {
    statusText.textContent=message;
    download.textContent='生成透明GIF';
    download.hidden=false;
    download.onclick=()=>generate('processGif');
  }
  download.hidden=progress.hidden=true;
  download.onclick=null;
  statusText.textContent='';
  if ((video || processGif) && !list.length) {
    statusText.textContent='请先添加或显示食物';
    return;
  }
  setBusy(true);
  function update(ratio) {
    if (!active()) throw Error('cancel');
    progress.hidden=false;
    progress.value=Math.floor(ratio*100);
    statusText.textContent='正在生成'+(video?'视频':'GIF')+' '+progress.value+'%';
  }
  async function saveResult(blob,ext) {
    setBusy(true);
    try {
      const message=await saveFile(blob,ext);
      if (active()) statusText.textContent=message;
    } catch (error) {
      if (active() && video && api && [10001,10002,15101].includes(Number(error.errCode))) {
        offerGif('相册未接受 '+(androidApp?'WebM':'MOV')+' 文件，可改用透明 GIF。');
      }
      else if (active()) statusText.textContent=error.name==='AbortError'?'':(api?'保存失败，请检查相册权限及客户端版本':'保存失败，请重试');

    } finally {if (active()) setBusy(false);}
  }
  try {
    if (!image.complete) await image.decode();
    if (!active()) return;
    const target=document.createElement('canvas');
    target.width=target.height=video?720:1200;
    const context=target.getContext('2d');
    function render(foods) {
      context.save();
      context.clearRect(0,0,target.width,target.height);
      context.translate(target.width/2,target.height/2);
      context.scale(target.width/1200,target.height/1200);
      paintBreakfast(context,foods);
      context.restore();
    }
    if (!video && !processGif) render(list);
    if (format==='png') {
      const file=await new Promise(resolve=>target.toBlob(resolve,'image/png'));
      if (active() && file) await saveResult(file,'png');
      return;
    }
    update(0);
    let file;
    if (video) {
      const encode=androidApp?webmProcess:transparentProcess;
      file=await encode(target,list,render,update);
    }
    else if (processGif) file=await encodeGif(target,update,list.length+1,step=>render(list.slice(0,step)));
    else file=await encodeGif(target,update);
    if (!active()) return;
    const label=video?'视频':'GIF';
    statusText.textContent='';
    download.textContent='保存'+label;
    download.hidden=false;
    download.onclick=()=>saveResult(file,video?videoExt:'gif');
  } catch (error) {
    if (active() && video && androidApp) offerGif('当前设备未能生成 WebM，可改用透明 GIF。');
    else if (active()) statusText.textContent=error.name==='NotSupportedError'?'当前环境不支持此视频格式':'生成失败，请重试';
  } finally {
    if (active()) {progress.hidden=true;setBusy(false);}
  }
}
exportBox.querySelectorAll('[data-format]').forEach(button=>button.onclick=()=>generate(button.dataset.format));
