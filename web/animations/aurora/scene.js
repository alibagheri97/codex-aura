Aura.register('aurora',({ctx})=>{
 const stars=Array.from({length:110},(_,i)=>({x:((i*7927)%1000)/1000,y:((i*4519)%700)/1000,r:.3+(i%3)*.25}));
 return {draw({width:w,height:h,time:t,settings,small}){
  const brightness=settings.brightness||.85;
  ctx.fillStyle='#050e18';ctx.fillRect(0,0,w,h);
  const ambient=ctx.createRadialGradient(w*.5,h*.4,0,w*.5,h*.4,w*.6);ambient.addColorStop(0,'#0e2930');ambient.addColorStop(.6,'#091729');ambient.addColorStop(1,'#050d17');ctx.fillStyle=ambient;ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#e5f8f6';for(const s of stars){ctx.globalAlpha=(.1+.13*Math.sin(t*.2+s.x*63))*brightness;ctx.fillRect(w*s.x,h*s.y,s.r,s.r);}ctx.globalAlpha=1;ctx.globalCompositeOperation='lighter';
  for(let layer=0;layer<3;layer++){
   const hue=layer===0?153:layer===1?185:264;
   const gradient=ctx.createLinearGradient(0,h*.05,0,h*.73);gradient.addColorStop(0,`hsla(${hue},80%,60%,0)`);gradient.addColorStop(.25,`hsla(${hue},85%,58%,${.025*brightness})`);gradient.addColorStop(.6,`hsla(${hue},85%,58%,${.16*brightness})`);gradient.addColorStop(.9,`hsla(${hue},85%,67%,${.015*brightness})`);gradient.addColorStop(1,`hsla(${hue},85%,67%,0)`);ctx.strokeStyle=gradient;ctx.lineWidth=small?2.5:4;
   const count=small?70:140;
   for(let i=0;i<count;i++){
    const u=i/(count-1),phase=u*6.5+t*.13+layer*1.8;
    const x=u*w,y=h*(.34+Math.sin(phase)*.12+Math.sin(u*13-t*.12+layer)*.065);
    const top=y-h*(.20+.10*Math.sin(u*9+t*.09));ctx.globalAlpha=.3+.65*Math.sin(u*Math.PI);
    ctx.beginPath();ctx.moveTo(x,top);ctx.bezierCurveTo(x+Math.sin(phase)*w*.04,y-h*.12,x-Math.sin(phase)*w*.04,y+h*.07,x+Math.sin(phase*.7)*w*.05,y+h*.16);ctx.stroke();
   }
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
 }};
});
