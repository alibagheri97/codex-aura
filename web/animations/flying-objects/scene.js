Aura.register('flying-objects', ({ctx}) => {
  const C=AuraClassic;
  function torus(small){
    const faces=[],around=small?18:36,tube=small?7:12;
    const point=(u,v)=>[(1+.37*Math.cos(v))*Math.cos(u),(1+.37*Math.cos(v))*Math.sin(u),.37*Math.sin(v)];
    for(let i=0;i<around;i++)for(let j=0;j<tube;j++){
      const u=i/around*Math.PI*2,v=j/tube*Math.PI*2,nu=(i+1)/around*Math.PI*2,nv=(j+1)/tube*Math.PI*2;
      faces.push({points:[point(u,v),point(nu,v),point(nu,nv),point(u,nv)],hue:190+i/around*135,saturation:64,light:25});
    }
    return faces;
  }
  let cachedSmall=null,ring=[];
  return {draw({width:w,height:h,time:t,settings,small}){
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    if(cachedSmall!==small){cachedSmall=small;ring=torus(small);}
    const style=Math.floor(t/18)%3;let faces=ring;
    if(style===1){
      faces=[];const steps=small?32:72,point=(u,v)=>[(1+v*Math.cos(u/2))*Math.cos(u),(1+v*Math.cos(u/2))*Math.sin(u),v*Math.sin(u/2)];
      for(let i=0;i<steps;i++)for(let side=0;side<4;side++){
        const u=i/steps*Math.PI*2,nu=(i+1)/steps*Math.PI*2,v=-.38+side*.19,nv=v+.19;
        faces.push({points:[point(u,v),point(nu,v),point(nu,nv),point(u,nv)],hue:i/steps*290+t*3,saturation:84,light:25});
      }
    }else if(style===2){
      faces=[];const lat=small?7:12,lon=small?12:22,expansion=(Math.sin(t*.8)+1)*.34;
      const sphere=(u,v)=>[Math.sin(v)*Math.cos(u),Math.cos(v),Math.sin(v)*Math.sin(u)];
      for(let y=0;y<lat;y++)for(let x=0;x<lon;x++){
        const u=x/lon*Math.PI*2,v=y/lat*Math.PI,nu=(x+1)/lon*Math.PI*2,nv=(y+1)/lat*Math.PI,center=sphere((u+nu)*.5,(v+nv)*.5);
        faces.push({points:[[u,v],[nu,v],[nu,nv],[u,nv]].map(([a,b])=>sphere(a,b).map((value,i)=>value+center[i]*expansion)),hue:x/lon*300+y*6,light:22});
      }
    }
    C.render(ctx,faces,w,h,{rotation:[t*.32+.25,t*.44,t*.13],distance:5.5,zoom:1.25,cx:.5+Math.sin(t*.17)*.20,cy:.41+Math.cos(t*.13)*.10,brightness:settings.brightness});
  }};
});
