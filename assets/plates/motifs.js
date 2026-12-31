// 在等距坐标中画单体，盘形只影响沿边的落点。
let motifCache;
function drawMotif(ctx,r,index,shape=0,icon=false) {
  if (!index) return;
  const ratio=shape===1 ? ovalRatio : 1;
  const key=index+'-'+shape+'-'+icon;
  if (!motifCache || motifCache.key!==key) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=800;
    const c=canvas.getContext('2d');
    c.translate(400,400);
    c.scale(4,4);
    c.lineJoin=c.lineCap='round';
    let seed=index*137;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    function place(x,y,a,s,paint) {
      c.save();
      c.translate(x,y);
      c.rotate(a);
      c.scale(s,s);
      paint();
      c.restore();
    }
    function line(d,color,w) {
      const path=new Path2D(d);
      c.strokeStyle=color;
      for (let i=0;i<3;i++) {
        c.save();
        c.translate((rand()-.5)*w*.6,(rand()-.5)*w*.6);
        c.globalAlpha=.55;
        c.lineWidth=w*(.45+rand()*.55);
        c.stroke(path);
        c.restore();
      }
    }
    // 侧锋打底，斜向折返留出细缝，局部复描。
    function rub(d,color,angle=-.56) {
      const path=new Path2D(d);
      c.save();
      c.fillStyle=c.strokeStyle=color;
      c.globalAlpha=.22;
      c.fill(path);
      c.clip(path);
      c.rotate(angle+rand()*.45);
      // 笔尖在局部来回蹭色，每次折返改变长度和倾角。
      for(let y=-24;y<24;y+=1.6+rand()) {
        for(let x=-25;x<24;x+=9+rand()*5) {
          c.globalAlpha=.54+rand()*.42;
          c.lineWidth=.65+rand()*1.1;
          const end=x+9+rand()*7, rise=rand()*5-2.5;
          c.beginPath();
          c.moveTo(x,y);
          c.quadraticCurveTo(x+6,y-1,end,y+rise);
          c.lineTo(x+rand()*5,y+1.4);
          c.lineTo(end-rand()*4,y+rise+2.5);
          c.stroke();
        }
      }
      c.restore();
      line(d,color,1.05);
    }
    const red='#d85444', green='#688043', blue='#284779';
    const fruit='M-3 -9 Q3 -12 7 -8 L10 -3 Q12 6 4 9 L-3 10 Q-11 9 -10 1 L-9 -5 Q-8 -9 -2 -10';
    function bird() {
      rub('M0 -15 L2 -10 Q4 -9 3 -6 Q14 -3 15 8 Q10 0 2 -1 L6 16 L0 5 L-6 13 L-2 0 Q-11 1 -14 10 Q-14 -2 -4 -6 L-3 -9Z',blue,1);
      line('M-13 6 Q-10 -3 -1 -5 L0 -10 M1 -6 Q9 -5 13 3 M-5 13 L0 1 L5 14','#182e53',1.25);
      line('M-2 -7 L0 -3 L1 2','#172443',2);
    }
    function bow() {
      const ink='#211e1b';
      line('M1 0 Q-4 -6 -9 -9 Q-15 -13 -16 -7 C-18 2 -10 3 -1 0 Q6 -9 12 -11 C20 -12 16 1 11 1 Q5 2 0 -1',ink,1.85);
      line('M-1 0 C-5 2 -3 9 -13 13 M1 0 C7 3 2 12 12 14',ink,2);
      line('M-14 -3 Q-10 -1 -4 -1 M4 -2 L11 -5 M-3 1 Q-5 9 -10 10 M5 5 Q6 12 10 12',ink,.92);
      line('M-2 1 Q-3 -4 2 -2 Q5 2 0 2 L-2 -1 L2 0',ink,1.6);
    }
    if (index===5 || index===6) {
      const count=index===5?4:5;
      const paint=index===5?bird:bow;
      if (icon) place(0,0,-.12,5,paint);
      else for(let i=0;i<count;i++) {
        const a=(i+(count===4?.5:0))*2*Math.PI/count;
        const x=Math.sin(a), y=-Math.cos(a);
        const radius=shape===2 ? 84/Math.pow(x**6+y**6,1/6) : shape===4?80:84;
        // 从右上顺时针，鸟喙沿盘沿逆时针飞行。
        const heading=index===5 ? [-.79,.88,2.46,-2.16][i] : a+(rand()-.5)*.24;
        place(radius*x,radius*y*ratio,heading,.76,paint);
      }
    } else {
      const scale=icon ? (index===4?1.1:3.6) : (index===4 ? .9 : 1);
      place(index===4 ? 19*scale : 0,0,0,scale,()=>{
        if (index===1) {
          for(let i=0;i<6;i++) place(0,0,i*1.05+rand()*.15,.85+rand()*.3,()=>{
            rub('M-2 -2 Q-10 -10 -6 -16 L-3 -19 Q6 -22 6 -13 Q7 -8 2 -2Z',red,1.1);
            line('M-3 -14 L0 -6 L1 -10','#b94236',.9);
          });
          place(0,0,0,.6,()=>rub(fruit,'#eda92f'));
        } else if (index===2) {
          rub('M-3 -21 L5 -7 L20 -6 L9 4 L14 19 L-1 11 L-16 18 L-11 3 L-21 -8 L-7 -7Z','#e29a30');
          line('M-18 -7 L-3 -5 L-2 -19 M17 -5 L7 3 L12 15 M-15 19 L-9 3','#c88029',1.1);
        } else if (index===3) {
          rub('M0 18 C-4 15 -26 -1 -16 -12 Q-8 -19 0 -8 C9 -24 24 -12 16 1 Q11 10 0 18Z','#f38daf');
          line('M-1 -7 Q-9 -19 -15 -11 M-16 -4 L-12 4 L1 18 L10 9','#df658f',1.3);
        } else if (index===4) {
          line('M-69 1 Q-50 -3 -36 0 T-17 -2 Q-3 6 4 0 T20 0 Q32 -6 45 -3 M46 -11 Q43 -3 46 5',green,1.6);
          for(const [x,y,b] of [[-68,1,-17],[-32,-27,-17],[-34,27,-17],[12,-30,22],[13,29,22]]) {
            line('M'+b+' 0 L'+x+' '+y,green,1);
            place(x,y,Math.atan2(-y,b-x),1.18+rand()*.15,()=>{
              rub(fruit,red);
              line('M-8 4 Q-5 12 4 8 L8 5','#bd402f',1.2);
              rub('M5 0 L0 -5 L5 -3 L7 -8 L8 -2 L11 0 L7 1 L6 6 L4 2 L0 3Z',green);
              line('M-7 -4 L-6 -6','#ffbea0',1);
            });
          }
        } else if (index===8) {
          place(0,0,0,icon ? 1 : 0.915,()=>{
            const ink='#252322';
            line('M-13 4 C-23 5 -14 -4 -10 -4',ink,1.55);
            const body='M-14 4 Q-6 1 2 -5 L9 -9 Q14 -9 20 -10 Q24 -10 21 -8 L13 -7 L20 -7 Q23 -6 20 -5 Q10 -4 6 -2 L-10 8 L-16 14 Q-19 15 -17 11 L-14 8 L-20 13 Q-23 14 -21 10Z';
            rub(body,'#fffefa',-.48);
            line(body,ink,.8);
            c.save();
            c.clip(new Path2D(body));
            c.fillStyle=ink;
            c.fill(new Path2D('M-18 6 L-16 8 L-14 7 L-12 11 L10 -2 L6 -11Z'));
            c.restore();
            const face='M2 -7 L2 -13 L6 -12 L9 -15 Q12 -11 11 -8 Q9 -5 5 -5Z';
            rub(face,'#fffefa');
            line(face,ink,.85);
            rub('M2 -8 L2 -13 L6 -12 L9 -15 L11 -10 L9 -9 L7 -11 L5 -8Z',ink);
            line('M4 -9.7 l.2 .1 M9 -10.5 l.2 .1','#fff',1);
            line('M6 -8 L7 -8.2 M3 -8 L0 -8 M4 -7 L1 -6 M10 -8 L13 -9 M10 -7 L13 -6',ink,.52);
          });
        } else {
          line('M-11 9 Q-1 -1 2 -20 Q3 -12 11 6',green,1.6);
          rub('M2 -17 Q9 -23 19 -15 Q9 -10 2 -17Z',green,.3);
          for(const x of [-11,10]) place(x,x<0?10:7,x*.025,.94,()=>{
            rub(fruit,x<0?'#c33449':'#df4543');
            line('M-6 -2 Q-6 -5 -3 -6','#ffe1be',1.6);
          });
        }
      });
    }
    motifCache={key,canvas};
  }
  ctx.drawImage(motifCache.canvas,-r,-r/ratio,2*r,2*r/ratio);
}
