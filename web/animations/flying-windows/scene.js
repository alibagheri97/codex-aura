Aura.register('flying-windows', ({ctx}) => {
  const random=AuraClassic.random(1995),flags=Array.from({length:42},()=>({x:(random()-.5)*2.3,y:(random()-.5)*1.7,z:random(),angle:(random()-.5)*.5}));
  function flag(size,alpha){
    const colors=['#f35325','#81bc06','#05a6f0','#ffba08'],gap=.055*size,pane=.44*size;
    for(let row=0;row<2;row++)for(let col=0;col<2;col++){
      const x=col*(pane+gap)-size*.47,y=row*(pane+gap)-size*.47,wave=Math.sin((col-.5)*1.1)*size*.12;
      ctx.fillStyle=colors[row*2+col];ctx.globalAlpha=alpha;ctx.beginPath();ctx.moveTo(x,y+wave);ctx.bezierCurveTo(x+pane*.4,y+wave-size*.07,x+pane*.7,y+wave+size*.06,x+pane,y+wave+size*.035);ctx.lineTo(x+pane,y+pane+wave+size*.035);ctx.bezierCurveTo(x+pane*.7,y+pane+wave+size*.06,x+pane*.4,y+pane+wave-size*.07,x,y+pane+wave);ctx.closePath();ctx.fill();
    }
  }
  return {draw({width:w,height:h,time:t,settings,small}){
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    const flying=flags.slice(0,small?15:42).map(seed=>({...seed,depth:1-((seed.z+t*.045)%1)})).sort((a,b)=>b.depth-a.depth);
    for(const seed of flying){const scale=.14/Math.max(seed.depth,.025),x=w*.5+seed.x*w*scale,y=h*.43+seed.y*h*scale,size=Math.min(w,h)*.10*scale;
      if(x<-size||x>w+size||y<-size||y>h+size)continue;
      ctx.save();ctx.translate(x,y);ctx.rotate(seed.angle+Math.sin(t*.15+seed.z)*.1);flag(size,Math.min(1,(1-seed.depth)*1.4+.1)*settings.brightness);ctx.restore();
    }
    ctx.globalAlpha=1;
  }};
});
