Aura.register('ribbons',({ctx})=>{
 const stars=Array.from({length:65},(_,i)=>({x:((i*7817+137)%1000)/1000,y:((i*3851+71)%1000)/1000,size:.3+(i%4)*.2}));
 return {draw({width:w,height:h,time:t,settings,small}){
  const glow=settings.brightness||.85;
  ctx.fillStyle='#050d19';ctx.fillRect(0,0,w,h);
  let bg=ctx.createRadialGradient(w*.5,h*.42,0,w*.5,h*.42,w*.7);bg.addColorStop(0,'#123340');bg.addColorStop(.45,'#0b1b30');bg.addColorStop(1,'#050b15');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#a4c9cf';for(const s of stars){ctx.globalAlpha=(.12+.12*Math.sin(t*.4+s.x*80))*glow;ctx.fillRect(s.x*w,s.y*h,s.size,s.size);}ctx.globalAlpha=1;
  const scale=Math.min(w/800,h/430),centerY=h*(small?.5:.40),points=small?56:100;
  ctx.globalCompositeOperation='lighter';
  const hues=[167,186,214,254,43];
  for(let band=0;band<5;band++){
   const phase=t*.13+band*.82;
   const curves=[];
   for(let j=0;j<=points;j++){
    const u=j/points*Math.PI*2;
    const depth=1+.17*Math.cos(u*2+t*.14+band);
    const x=w*.5+(Math.sin(u*1.25+phase)*w*.30+Math.sin(u*2.15+t*.10+band)*w*.09)*depth;
    const y=centerY+(Math.sin(u*2.2+phase*.8+band*.17)*h*.15+Math.cos(u*1.2-t*.08+band*.5)*h*.08)*depth;
    curves.push([x,y]);
   }
   const hue=hues[band];let gradient=ctx.createLinearGradient(w*.18,0,w*.85,h*.6);gradient.addColorStop(0,`hsla(${hue-15},85%,67%,0)`);gradient.addColorStop(.18,`hsla(${hue},85%,58%,${.6*glow})`);gradient.addColorStop(.55,`hsla(${hue+20},90%,72%,${.85*glow})`);gradient.addColorStop(.84,`hsla(${hue+45},85%,65%,${.3*glow})`);gradient.addColorStop(1,`hsla(${hue+45},85%,65%,0)`);
   ctx.strokeStyle=gradient;ctx.lineJoin='round';ctx.lineCap='round';
   for(let strand=0;strand<(small?5:9);strand++){
    const offset=(strand-(small?2:4))*1.5*scale;
    ctx.beginPath();curves.forEach(([x,y],j)=>{const sway=Math.sin(j/points*Math.PI*3+t*.16+band);if(j)ctx.lineTo(x+offset*sway*.8,y+offset);else ctx.moveTo(x+offset*sway*.8,y+offset);});
    ctx.lineWidth=(strand===2?1.7:.7)*Math.max(.55,scale);ctx.globalAlpha=strand===2?.9:.35;ctx.stroke();
   }
   if(!small){ctx.globalAlpha=.06*glow;ctx.lineWidth=13*scale;ctx.stroke();ctx.globalAlpha=.09*glow;ctx.lineWidth=7*scale;ctx.stroke();}
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  const flare=ctx.createRadialGradient(w*.52,centerY,0,w*.52,centerY,w*.21);flare.addColorStop(0,`rgba(131,247,214,${.055*glow})`);flare.addColorStop(1,'rgba(131,247,214,0)');ctx.fillStyle=flare;ctx.fillRect(0,0,w,h);
 }};
});
