Aura.register('starfield',({ctx})=>{
 const stars=Array.from({length:320},(_,i)=>({x:(((i*7487+91)%2000)/1000-1),y:(((i*3251+423)%2000)/1000-1),z:((i*997+41)%1000)/1000,size:.2+(i%4)*.14,hue:i%5===0?260:195}));
 return {draw({width:w,height:h,time:t,settings,small}){
  const brightness=settings.brightness||.85;
  const bg=ctx.createRadialGradient(w*.5,h*.4,0,w*.5,h*.4,w*.8);bg.addColorStop(0,'#141f35');bg.addColorStop(.4,'#0b1327');bg.addColorStop(1,'#050a14');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const centerX=w*.5+Math.sin(t*.025)*w*.05,centerY=h*.4+Math.cos(t*.03)*h*.025;
  for(let i=0;i<(small?100:stars.length);i++){
   const s=stars[i],z=1-((s.z+t*.015)%1),scale=.24/Math.max(.025,z),x=centerX+s.x*w*scale,y=centerY+s.y*h*scale;
   if(x<0||x>w||y<0||y>h)continue;
   const alpha=Math.min(.9,(1-z)*.8+.05)*brightness,radius=Math.max(.25,s.size*scale*(small?.8:1.3));
   ctx.fillStyle=`hsla(${s.hue},60%,86%,${alpha})`;ctx.beginPath();ctx.arc(x,y,Math.min(radius,2.6),0,Math.PI*2);ctx.fill();
   if(!small&&z<.18){ctx.strokeStyle=`hsla(${s.hue},55%,80%,${alpha*.35})`;ctx.lineWidth=Math.min(radius,1.1);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(x-centerX)*.013,y+(y-centerY)*.013);ctx.stroke();}
  }
 }};
});
