Aura.register('mystify', ({ctx}) => {
  const C=AuraClassic,random=C.random(194);
  const polygons=Array.from({length:2},()=>Array.from({length:4},()=>({x:random()*2,y:random()*2,vx:(.055+random()*.06)*(random()<.5?-1:1),vy:(.07+random()*.08)*(random()<.5?-1:1)})));
  return {draw({width:w,height:h,time:t,settings,small}){
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.lineWidth=small?.7:1.25;ctx.lineJoin='round';
    const trail=small?14:30;
    for(let age=trail;age>=0;age--){
      const when=t-age*.055,alpha=(1-age/(trail+1))*.8*settings.brightness;
      polygons.forEach((points,family)=>{
        ctx.strokeStyle=`hsla(${(when*34+family*150)%360},100%,${family?65:58}%,${alpha})`;
        ctx.beginPath();points.forEach((p,i)=>{const x=w*(.03+C.reflect(p.x+when*p.vx)*.94),y=h*(.05+C.reflect(p.y+when*p.vy)*.9);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();ctx.stroke();
      });
    }
  }};
});
