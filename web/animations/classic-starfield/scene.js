Aura.register('classic-starfield', ({ctx}) => {
  const random=AuraClassic.random(1991),stars=Array.from({length:500},()=>({x:(random()-.5)*3,y:(random()-.5)*2.2,z:random(),size:.45+random()*.7}));
  return {draw({width:w,height:h,time:t,settings,small}){
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    for(const star of stars.slice(0,small?150:500)){
      const z=1-((star.z+t*.10)%1),scale=.14/Math.max(.015,z),x=w*.5+star.x*w*scale,y=h*.45+star.y*h*scale;
      if(x<0||x>w||y<0||y>h)continue;
      const intensity=Math.round((.25+(1-z)*.75)*255*settings.brightness),size=Math.max(.6,star.size*(1-z)*2.2);
      ctx.fillStyle=`rgb(${intensity},${intensity},${intensity})`;ctx.fillRect(x,y,size,size);
      if(z<.16&&!small){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=size*.55;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(x-w*.5)*.015,y+(y-h*.45)*.015);ctx.stroke();}
    }
  }};
});
