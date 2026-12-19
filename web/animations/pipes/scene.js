Aura.register('pipes', ({ctx}) => {
  const C = AuraClassic;
  let generation = -1, segments = [], cachedCount = -1, cachedSmall = false, faces = [], spheres = [];
  function generate(seed) {
    const random = C.random(seed + 7159), occupied = new Set(), key = p => p.join(',');
    const directions = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    const chains = [18,125,218,290].map((hue,i)=>{
      const point=[i%2?3:-3, i<2?-2:2, i%3-1];occupied.add(key(point));return {point,hue,previous:null,alive:true};
    });
    segments=[];
    for(let step=0;step<230;step++) {
      const chain=chains[step%chains.length];if(!chain.alive)continue;
      const candidates=directions.map(direction=>({direction,point:chain.point.map((x,i)=>x+direction[i]),score:random()}));
      for(const candidate of candidates)if(chain.previous&&candidate.direction.every((x,i)=>x===chain.previous[i]))candidate.score+=.65;
      candidates.sort((a,b)=>b.score-a.score);
      const next=candidates.find(candidate=>candidate.point.every(x=>Math.abs(x)<=3)&&!occupied.has(key(candidate.point)));
      if(!next){chain.alive=false;continue;}
      segments.push({a:chain.point,b:next.point,hue:chain.hue});occupied.add(key(next.point));chain.point=next.point;chain.previous=next.direction;
    }
    cachedCount=-1;
  }
  return {draw({width:w,height:h,time:t,settings,small}) {
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    const cycle=Math.floor(t/44),local=t%44;
    if(cycle!==generation){generation=cycle;generate(cycle);}
    const growth=20+local*5.2,count=Math.min(segments.length,Math.floor(growth));
    if(count!==cachedCount||small!==cachedSmall) {
      cachedCount=count;cachedSmall=small;faces=[];spheres=[];
      for(const segment of segments.slice(0,count)){
        faces.push(...C.tube(segment.a,segment.b,.135,segment.hue,small?6:10));
        spheres.push({center:segment.a,radius:.175,hue:segment.hue});
      }
    }
    let drawn=faces, joints=spheres;
    if(count<segments.length) {
      const segment=segments[count],fraction=growth-Math.floor(growth),end=segment.a.map((x,i)=>x+(segment.b[i]-x)*fraction);
      drawn=faces.concat(C.tube(segment.a,end,.135,segment.hue,small?6:10));joints=spheres.concat({center:end,radius:.15,hue:segment.hue});
    }
    C.render(ctx,drawn,w,h,{rotation:[-.25+Math.sin(t*.02)*.10,.58+t*.018,.04],distance:12,zoom:1.35,cy:.43,brightness:settings.brightness*C.clamp((44-local)*2,0,1),spheres:joints});
  }};
});
