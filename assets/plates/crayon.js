// 以 315 为盘面半径，离屏生成一次，后续旋转复用透明画布。
function scallop(angle) {
  const wave = 12*angle + .23*Math.sin(3*angle);
  return .954 + .051*Math.cos(wave) - .009*Math.cos(2*wave);
}

function makeCrayonPlate(color = '#ffe7bf', shape = 0, sample = false) {
  const square = shape===2;
  const edge = a => shape===4 ? scallop(a) : 1;
  const accent = plateStyles.find(theme => theme.color === color).line;
  const layer = document.createElement('canvas');
  layer.width = layer.height = sample ? 192 : 1440;
  const c = layer.getContext('2d');
  c.scale(layer.width/720,layer.height/720);
  c.translate(360,360);
  let seed = 721;
  function rand() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  const tau = Math.PI*2;
  c.lineCap = c.lineJoin = 'round';
  function rim(radius, width, ink, alpha, rough, phase, start=0, length=tau) {
    c.beginPath();
    for (let i=0;i<=Math.ceil(length*160);i++) {
      const a = start + Math.min(length,i/160);
      const kink = radius>300 ? 6*Math.max(0,1-Math.abs(a-3.73)*43) + 5*Math.max(0,1-Math.abs(a-4.1)*52) - 5*Math.max(0,1-Math.abs(a-1.03)*52) : 0;
      const r = radius + kink + 3*Math.sin(3*a+.3)+1.8*Math.sin(5*a-1)
        + 1.15*Math.cos(9*a)+.65*Math.sin(16*a+phase)
        + 1.4*Math.sin(4*a+phase)+rough*(rand()-.5);
      const d = square ? r / Math.pow(Math.cos(a)**6 + Math.sin(a)**6,1/6) : r*edge(a);
      c.lineTo(d*Math.cos(a)-3, d*Math.sin(a)*1.011+3);
    }
    if (length===tau) c.closePath();
    c.globalAlpha=alpha;
    if (width) {
      c.strokeStyle=ink;
      c.lineWidth=width;
      c.stroke();
    } else {
      c.fillStyle=ink;
      c.fill();
    }
  }
  rim(312,0,color,1,1.8,0);
  c.save();
  c.clip();
  c.rotate(-.55);
  if (square) c.scale(1.32,1.32);
  // 侧锋来回铺色，细小纸缝只沿笔势延伸。
  function mark(x,y,len,slope,w,opacity,ink) {
    c.globalAlpha=opacity;
    c.fillStyle=ink;
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(x+len*.36,y+slope*.36-w*.55);
    c.lineTo(x+len,y+slope);
    c.lineTo(x+len*.56,y+slope*.56+w*.5);
    c.fill();
  }
  if (sample) {
    for (let i=0;i<250;i++) {
      const x=rand()*740-410, y=rand()*640-320;
      const length=35+rand()*170;
      mark(x,y,length,(rand()-.5)*45,4+rand()*14,rand()*.78,i%4?'white':(accent || '#f6b445'));
    }
    c.restore();
    rim(310,8,accent || '#f6b445',.8,7,0);
    return layer;
  }
  for (let i=0;i<2300;i++) {
    const x=rand()*800-440,y=rand()*640-320;
    const len=25+rand()*145, slope=len*(rand()-.5)*.27;
    mark(x,y,len,slope,3+rand()*11,.08*rand(),i%3?'#fffefa':(accent || '#f9b953'));
  }
  for (let i=0;i<570;i++) {
    const x=rand()*710-375,y=rand()*630-315;
    const len=16+rand()*85, slope=len*(.32*rand()-.16);
    const pressure=rand()**2;
    mark(x,y,len,slope,1.4+rand()*3.8,.9*pressure,'white');
    for (let j=0;j<36;j++) {
      const t=rand();
      mark(x+len*t,y+slope*t+(rand()-.5)*4,1+rand()*7,rand()-.5,rand()*1.8,rand()*pressure,'white');
    }
  }
  for (let i=0;i<26500;i++) {
    const x=rand()*640-320,y=rand()*640-320;
    mark(x,y,rand()*3+.3,rand()-.5,rand()*1.65,rand()*.87,'white');
  }
  c.restore();
  rim(310,9.6,accent || '#ffc261',.86,2,0);
  for (let i=0;i<115;i++) {
    rim(305+rand()*10,.5+rand()*2.6,i%6?(accent || '#f6b445'):'white',.12+rand()*.27,2.4,rand()*3,rand()*tau,.05+rand()*.61);
  }
  for (let i=0;!square && i<1750;i++) {
    const a=rand()*tau;
    const d=306+rand()*9+3*Math.sin(3*a+.3)+1.8*Math.sin(5*a-1);
    mark(d*edge(a)*Math.cos(a)-3,d*edge(a)*Math.sin(a)*1.011+3,1+rand()*2,-1,1.2,.42,'white');
  }
  c.globalAlpha=1;
  return layer;
}
