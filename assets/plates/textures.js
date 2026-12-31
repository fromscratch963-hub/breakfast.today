// 所有纹理在透明画布上生成，缓存仅保留当前盘形和配色。
const textureNames=['无纹理','单圈','手绘点纹','波点','泼墨','全盘格纹','边缘格纹','全盘斜纹','边缘斜纹'];
const ovalRatio=.71;
const textureInks=[
  ['白色','#ffffff'],['墨棕','#594338'],['朱红','#df5543'],['橘黄','#ec9c30'],
  ['松绿','#338369'],['靛蓝','#4166a5'],['紫罗兰','#9565ad']
];
// 参考图顺序。每组分别控制主滴数量、半径上限、细点数量和连滴概率。
const splashes=[
  ['奶白墨黑','#292523','#494442'],
  ['黑樱粉','#191716','#e9bdc7'],
  ['香芋鼠尾草','#a1ab93','#8f518c'],
  ['雾蓝橘','#c5d5e9','#e07b34'],
  ['樱桃粉','#ebbab6','#bc383c'],
  ['奶黄藏蓝','#ebce8b','#18253a'],
  ['芥黄松绿','#dda344','#295339']
];
const splashStyles=[
  [720,8,920,.26], [650,11.5,420,.29], [300,19,92,.38],
  [340,15,185,.27], [300,15.5,225,.36], [470,13,180,.32], [340,13.5,215,.35]
];
function splashDrops(c,index,small) {
  const [,first,second]=splashes[index];
  const [count,size,fine,merge]=splashStyles[index];
  let seed=1153+index*307;
  function random() {
    seed=seed*16807%2147483647;
    return seed/2147483647;
  }
  function drop(x,y,r,ink,opacity) {
    // 只用两次布局随机数，笔迹变化不挪动其他色块。
    const squash=.63+.4*random(), tilt=random()*Math.PI;
    c.save();
    c.translate(x,y);
    c.rotate(tilt);
    c.scale(r,r*squash);
    c.strokeStyle=ink;
    c.lineCap=c.lineJoin='round';
    if (r<3) {
      c.globalAlpha=opacity*.87;
      c.lineWidth=1.15;
      c.beginPath();
      c.moveTo(-.65,.44);
      c.lineTo(.28,-.55);
      c.lineTo(.65,.22);
      c.stroke();
    } else {
      // 先用侧锋铺一遍，再以轻重不同的折返线压色，间隙透出盘底。
      c.globalAlpha=opacity*.39;
      c.fillStyle=ink;
      c.beginPath();
      c.moveTo(-.93,-.26);
      c.quadraticCurveTo(-.35,-1.3,.46,-.82);
      c.lineTo(.96,-.12);
      c.quadraticCurveTo(.88,1.12,-.37,.84);
      c.lineTo(-1,.36);
      c.fill();
      for (let pass=0;pass<2;pass++) {
        c.globalAlpha=opacity*(pass ? 0.65:.91);
        c.lineWidth=pass ? 0.12:.29;
        c.beginPath();
        for(let k=0;k<12;k++) {
          const t=(k-5.5)/6.25;
          const jitter=Math.sin(k*37+x+y*2+pass*4);
          const reach=Math.sqrt(1-t*t)*(.98+.22*jitter);
          c.lineTo(t+.1*jitter,(k%2?1:-1)*reach+.17*t);
        }
        c.stroke();
        c.rotate(.37);
      }
    }
    c.restore();
  }
  // 分两遍落色，让相邻墨滴融合，零星小滴顺同一个方向甩开。
  for (const ink of [first,second]) {
    const opacity=ink===first && index>=2 ? .77 : .97;
    for(let i=0;i<(small?18:count/2);i++) {
      const x=random()*640-320,y=random()*640-320;
      const r=(small?42:size)*(.3+.79*random()**1.5);
      const a=random()*Math.PI*2, dx=Math.cos(a),dy=Math.sin(a);
      drop(x,y,r,ink,opacity);
      if (random()<merge) drop(x+r*dx,y+r*dy,r*(.46+random()*.56),ink,opacity);
      const n=Math.floor(random()*4);
      for(let j=0;j<n;j++) {
        const d=r*(1.5+random()*3.5);
        drop(x+d*dx+random()*r,y+d*dy-random()*r,r*(.13+random()*.39),ink,opacity);
      }
    }
    if (!small) for(let j=0;j<fine/2;j++) {
      drop(random()*640-320,random()*640-320,.55+random()*1.63,ink,opacity);
    }
  }
}
let textureInk=0, splashInk=0, textureCache;
const matchingTypes=[3,5,6,7,8];
function inkOptions(type,colorIndex=plate[2]) {
  if (type===4) return splashes;
  if (!matchingTypes.includes(type)) return textureInks;
  const theme=plateStyles[colorIndex];
  return [...textureInks,[theme.name+'同色系',theme.line || '#e9a450']];
}
function paintTexture(c,shape,type,colors,small,splashIndex=splashInk) {
  let seed=1747;
  function rand() {
    seed=seed*16807%2147483647;
    return seed/2147483647;
  }
  const tau=Math.PI*2;
  function point(a,r) {
    const x=Math.cos(a), y=Math.sin(a);
    const k=shape===4 ? scallop(a) : shape===2 ? 1/Math.pow(x**6+y**6,1/6) : 1;
    const d=(r+2.5*Math.sin(3*a+.3)+1.7*Math.sin(5*a-1)+Math.sin(17*a))*k;
    return [d*x-3,d*y*1.011+3];
  }
  function loop(r) {
    for(let j=0;j<360;j++) {
      const p=point(tau*j/360,r);
      if (!j) c.moveTo(...p);
      else c.lineTo(...p);
    }
    c.closePath();
  }
  // 歪椭圆叠一束断续短斜笔，留下细小纸缝。
  function dab(x,y,r,ink,spray=false) {
    c.save();
    c.translate(x,y);
    c.rotate(rand()*1.5-.75);
    c.scale(1,.75+rand()*.36);
    c.fillStyle=c.strokeStyle=ink;
    c.beginPath();
    for(let i=0;i<16;i++) {
      const a=i*tau/16, d=r*(.88+rand()*(spray ? 0.46:.22));
      c.lineTo(d*Math.cos(a),d*Math.sin(a));
    }
    c.globalAlpha=spray ? 0.86:.57;
    c.fill();
    if (!spray) {
      c.globalAlpha=.92;
      c.lineWidth=r*.23;
      for(let j=-.8;j<.95;j+=.24) {
        const h=r*Math.sqrt(1-j*j);
        c.beginPath();
        c.moveTo(-h*rand()*.4-h*.66,j*r);
        c.lineTo(h*(.7+.44*rand()),(j+.14*rand())*r);
        c.stroke();
      }
    }
    c.restore();
  }
  c.save();
  c.lineCap=c.lineJoin='round';
  c.strokeStyle=colors[0];
  if (type===1) {
    c.beginPath();
    loop(286);
    c.lineWidth=small?18:6.3;
    c.stroke();
  } else if (type===2) {
    const count=small?12:42;
    for(let i=0;i<count;i++) {
      const [x,y]=point(tau*(i+rand()*.14)/count,281+rand()*6);
      dab(x,y,(small?21:7.4)*(.82+rand()*.35),colors[0]);
    }
  } else {
    c.beginPath();
    loop(type===4 ? 308 : 300);
    if (type===6 || type===8) loop(small?183:225);
    c.clip('evenodd');
    if (type===3) {
      const step=small?128:68;
      for(let i=-6;i<=6;i++) for(let j=-6;j<=6;j++) {
        dab((j+(i%2)*.5)*step,i*step*.88,step*(.132+rand()*.036),colors[0]);
      }
    } else if (type===4) {
      splashDrops(c,small ? 1 : splashIndex,small);
    } else if (type===7 || type===8) {
      // 沿斜线法向测量外沿。末笔穿过角部，前一笔仍与内沿相交。
      let low=Infinity, high=-Infinity;
      for(let i=0;i<360;i++) {
        const [x,y]=point(tau*i/360,300);
        const u=(x+y)*Math.SQRT1_2;
        low=Math.min(low,u);
        high=Math.max(high,u);
      }
      const edgeOnly=type===8;
      const extent=(high-low)/2;
      const center=(high+low)/2;
      const count=Math.round(extent/(small?110:61));
      const step=edgeOnly ? extent*(small ? .53:.72)/(count-1) : (extent-18)/count;
      c.rotate(Math.PI/4);
      for(let i=-count;i<=count;i++) {
        const outer=edgeOnly && Math.abs(i)===count;
        const x=center+(outer ? Math.sign(i)*(extent-(shape===2?20:10)) : i*step);
        for(let pass=0;pass<3;pass++) {
          c.globalAlpha=[.23,.66,.45][pass];
          c.lineWidth=(small?110:61)*[.24,.07,.035][pass];
          c.beginPath();
          for(let y=-430;y<=430;y+=4) {
            let u=x;
            if (!edgeOnly) {
              // 用盘形对应的等高线收缩盘底，碗壁更宽且更深。
              const px=(x-y)*Math.SQRT1_2, py=(x+y)*Math.SQRT1_2;
              let radius=Math.hypot(px,py);
              if (shape===2) radius=Math.pow(px**6+py**6,1/6);
              if (shape===4) radius/=.55+.45*scallop(Math.atan2(py,px));
              const bowl=shape===3;
              const t=Math.max(0,Math.min(1,(radius-(bowl?150:208))/(bowl?115:67)));
              u-=x*(bowl ? .145:.084)*(1-t*t*(3-2*t));
            }
            c.lineTo(u+step*(pass-.5)*.085+Math.sin(y*.04+x)*1.4+rand()*1.4,y);
          }
          c.stroke();
        }
      }
    } else {
      const step=small?110:61;
      for(let axis=0;axis<2;axis++) {
        for(let x=-7*step;x<=7*step;x+=step) {
          for(let pass=0;pass<3;pass++) {
            c.globalAlpha=[.23,.66,.45][pass];
            c.lineWidth=step*[.24,.07,.035][pass];
            c.beginPath();
            for(let y=-430;y<=430;y+=9) c.lineTo(x+step*pass*.085+Math.sin(y*.04+x)*1.4+rand()*2,y);
            c.stroke();
          }
        }
        c.rotate(Math.PI/2);
      }
    }
  }
  c.restore();
}
function drawTexture(ctx,r,shape,type) {
  if (!type) return;
  const scheme=inkOptions(type)[type===4?splashInk:textureInk].slice(1);
  const key=[shape,type,...scheme].join('/');
  if (!textureCache || textureCache.key!==key) {
    const layer=document.createElement('canvas');
    layer.width=layer.height=1440;
    const c=layer.getContext('2d');
    c.setTransform(2,0,0,2,720,720);
    paintTexture(c,shape,type,scheme,false);
    textureCache={key,layer};
  }
  const d=r*720/315;
  ctx.drawImage(textureCache.layer,-d/2,-d/2,d,d);
}
function texturePanel(panel) {
  const styles=document.createElement('div');
  const inks=document.createElement('div');
  panel.append(styles,inks);
  function option(row,label,active,action) {
    const b=document.createElement('button');
    b.setAttribute('aria-label',label);
    b.setAttribute('aria-pressed',String(active));
    b.addEventListener('click',action);
    const icon=document.createElement('canvas');
    icon.width=icon.height=128;
    b.appendChild(icon);
    row.appendChild(b);
    const c=icon.getContext('2d');
    c.translate(64,64);
    return c;
  }
  function refresh() {
    inks.textContent='';
    inks.hidden=!plate[3];
    const multi=plate[3]===4;
    const options=inkOptions(plate[3]);
    inks.style.gridTemplateColumns=`repeat(${options.length},minmax(0,1fr))`;
    options.forEach(([label,...colors],i)=>{
      const c=option(inks,label,(multi?splashInk:textureInk)===i,()=>{
        if (multi) splashInk=i;
        else textureInk=i;
        refresh();
        draw();
      });
      c.beginPath();
      c.arc(0,0,44,0,Math.PI*2);
      c.strokeStyle='#c5b9a9';
      c.lineWidth=3;
      c.stroke();
      c.clip();
      if (multi) {
        c.fillStyle='#f5efe3';
        c.fillRect(-45,-45,90,90);
        c.scale(.17,.17);
        splashDrops(c,i,true);
        return;
      }
      colors.forEach((color,j)=>{
        c.fillStyle=color;
        c.fillRect(-45+90*j/colors.length,-45,91/colors.length,90);
      });
      c.strokeStyle='rgba(255,255,255,.42)';
      for(let n=-60;n<70;n+=7) {
        c.beginPath();c.moveTo(-44,n+20);c.lineTo(44,n-20);c.stroke();
      }
    });
    Array.from(styles.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===plate[3])));
  }
  textureNames.forEach((label,i)=>{
    const c=option(styles,label,false,()=>{
      if (matchingTypes.includes(i)) textureInk=textureInks.length;
      else if (textureInk===textureInks.length) textureInk=0;
      plate[3]=i;
      refresh();
      draw();
    });
    if (!i) {
      c.strokeStyle='#998d80';c.lineWidth=5;
      c.beginPath();c.arc(0,0,42,0,Math.PI*2);c.moveTo(-30,30);c.lineTo(30,-30);c.stroke();
    } else {
      c.scale(.18,plate[1]===1 ? .18*ovalRatio : .18);
      paintTexture(c,plate[1],i,i===4?splashes[0].slice(1):['#644b39'],true);
    }
  });
  refresh();
}
