Aura.register('text-3d', ({ctx}) => {
  const C=AuraClassic;
  function textTexture(front){
    const canvas=document.createElement('canvas');canvas.width=620;canvas.height=126;
    const paint=canvas.getContext('2d');paint.font='bold 88px Arial, sans-serif';paint.textAlign='center';paint.textBaseline='middle';
    if(front){const metal=paint.createLinearGradient(0,20,0,108);metal.addColorStop(0,'#f0ffff');metal.addColorStop(.30,'#96c9e2');metal.addColorStop(.48,'#e9ffff');metal.addColorStop(.51,'#275777');metal.addColorStop(.72,'#65aab8');metal.addColorStop(1,'#e4fbff');paint.fillStyle=metal;paint.strokeStyle='#ceefff';paint.lineWidth=1.2;paint.strokeText('Windows XP',310,65);}
    else paint.fillStyle='#244e64';
    paint.fillText('Windows XP',310,65);return canvas;
  }
  const front=textTexture(true),side=textTexture(false);
  return {draw({width:w,height:h,time:t,settings,small}){
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    const rotate=C.rotation(.22+Math.sin(t*.16)*.16,t*.34-.45,Math.sin(t*.15)*.13),project=C.projector(w,h,{distance:5.7,zoom:1.35,cx:.5+Math.sin(t*.15)*.13,cy:.4+Math.cos(t*.12)*.07});
    const count=small?9:22,layers=Array.from({length:count},(_,i)=>({i,z:i*.012}));
    layers.sort((a,b)=>rotate([0,0,b.z])[2]-rotate([0,0,a.z])[2]);
    ctx.globalAlpha=settings.brightness;
    for(const layer of layers){
      const a=project(rotate([-1.9,-.38,layer.z])),b=project(rotate([1.9,-.38,layer.z])),c=project(rotate([-1.9,.38,layer.z]));
      ctx.save();ctx.transform((b.x-a.x)/front.width,(b.y-a.y)/front.width,(c.x-a.x)/front.height,(c.y-a.y)/front.height,a.x,a.y);
      ctx.drawImage(layer.i===0||layer.i===count-1?front:side,0,0);ctx.restore();
    }
    ctx.globalAlpha=1;
  }};
});
