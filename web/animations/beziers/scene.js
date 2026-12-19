Aura.register('beziers', ({ctx}) => {
  const C=AuraClassic,random=C.random(9235),points=Array.from({length:8},()=>({x:random()*2,y:random()*2,vx:(random()-.5)*.22,vy:(random()-.5)*.25}));
  return {draw({width:w,height:h,time:t,settings,small}){
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.lineWidth=small?.65:1.15;
    const count=small?18:38;
    for(let age=count;age>=0;age--){const when=t-age*.055;ctx.strokeStyle=`hsla(${when*26+age*2},100%,65%,${(1-age/(count+1))*.84*settings.brightness})`;
      for(let family=0;family<2;family++){
        const p=points.slice(family*4,family*4+4).map(v=>[w*(.02+C.reflect(v.x+when*v.vx)*.96),h*(.05+C.reflect(v.y+when*v.vy)*.9)]);
        ctx.beginPath();ctx.moveTo(...p[0]);ctx.bezierCurveTo(...p[1],...p[2],...p[3]);ctx.stroke();
      }
    }
  }};
});
