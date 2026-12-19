Aura.register('bubbles',({ctx})=>{
 const seeds=Array.from({length:15},(_,i)=>({x:((i*193+82)%1000)/1000,y:((i*317+61)%1000)/1000,r:.027+((i*71)%100)/100*.06,phase:i*1.74,speed:.018+(i%4)*.006}));
 return {draw({width:w,height:h,time:t,settings,small}){
  const brightness=settings.brightness||.85;
  const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#0e1b30');bg.addColorStop(.5,'#0b1d29');bg.addColorStop(1,'#090e20');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  for(const seed of seeds){const radius=Math.max(10,seed.r*w),x=(seed.x+Math.sin(t*seed.speed+seed.phase)*.16)*w,y=(seed.y+Math.cos(t*seed.speed*.8+seed.phase)*.23)*h;
   const haze=ctx.createRadialGradient(x-radius*.35,y-radius*.4,0,x,y,radius);haze.addColorStop(0,`rgba(192,231,246,${.09*brightness})`);haze.addColorStop(.5,'rgba(143,176,213,.01)');haze.addColorStop(.88,'rgba(99,175,208,.02)');haze.addColorStop(.98,`rgba(157,212,232,${.12*brightness})`);haze.addColorStop(1,'rgba(140,201,236,0)');ctx.fillStyle=haze;ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
   const rim=ctx.createLinearGradient(x-radius,y-radius,x+radius,y+radius);rim.addColorStop(0,`rgba(211,249,255,${.66*brightness})`);rim.addColorStop(.25,'rgba(113,192,216,.15)');rim.addColorStop(.48,'rgba(195,160,255,.4)');rim.addColorStop(.70,'rgba(233,186,193,.10)');rim.addColorStop(.85,'rgba(145,227,219,.35)');rim.addColorStop(1,'rgba(211,249,255,.65)');ctx.strokeStyle=rim;ctx.lineWidth=small?.65:1.1;ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.stroke();
   ctx.save();ctx.translate(x-radius*.27,y-radius*.5);ctx.rotate(-.65);const highlight=ctx.createRadialGradient(0,0,0,0,0,radius*.4);highlight.addColorStop(0,`rgba(222,250,255,${.18*brightness})`);highlight.addColorStop(1,'rgba(222,250,255,0)');ctx.scale(1.4,.33);ctx.fillStyle=highlight;ctx.beginPath();ctx.arc(0,0,radius*.42,0,Math.PI*2);ctx.fill();ctx.restore();
  }
 }};
});
