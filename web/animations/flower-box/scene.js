Aura.register('flower-box', ({ctx}) => {
  const C=AuraClassic;
  return {draw({width:w,height:h,time:t,settings,small}){
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    const faces=[],steps=small?5:10,morph=(Math.sin(t*.45)+1)*.5;
    function vertex(side,u,v){
      const axis=Math.floor(side/2),sign=side%2?1:-1,p=[0,0,0];p[axis]=sign;p[(axis+1)%3]=u;p[(axis+2)%3]=v;
      const length=Math.hypot(...p),bulge=1+.26*Math.sin(u*3+t*.7)*Math.cos(v*3-t*.5);
      return p.map(value=>(value*(1-morph)+value/length*morph*1.48)*bulge);
    }
    for(let side=0;side<6;side++)for(let y=0;y<steps;y++)for(let x=0;x<steps;x++){
      const u=x/steps*2-1,v=y/steps*2-1,nextU=(x+1)/steps*2-1,nextV=(y+1)/steps*2-1;
      faces.push({points:[vertex(side,u,v),vertex(side,nextU,v),vertex(side,nextU,nextV),vertex(side,u,nextV)],hue:side*58+u*32+v*20+t*11,light:19});
    }
    C.render(ctx,faces,w,h,{rotation:[t*.27+.3,t*.37,t*.11],distance:5.9,zoom:1.3,cx:.5+Math.sin(t*.12)*.17,cy:.41+Math.cos(t*.16)*.10,brightness:settings.brightness,wire:true});
  }};
});
