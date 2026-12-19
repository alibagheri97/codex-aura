Aura.register('maze', ({ctx}) => {
  const C=AuraClassic,random=C.random(95),size=19,grid=Array.from({length:size},()=>Array(size).fill(1)),route=[[1,1]];
  function carve(x,y){
    grid[y][x]=0;
    const directions=[[2,0],[-2,0],[0,2],[0,-2]].map(direction=>({direction,score:random()})).sort((a,b)=>a.score-b.score);
    for(const {direction:[dx,dy]} of directions){const nx=x+dx,ny=y+dy;
      if(nx<=0||ny<=0||nx>=size-1||ny>=size-1||!grid[ny][nx])continue;
      grid[y+dy/2][x+dx/2]=0;route.push([x+dx/2,y+dy/2],[nx,ny]);carve(nx,ny);route.push([x+dx/2,y+dy/2],[x,y]);
    }
  }
  carve(1,1);route.pop();
  const surface=document.createElement('canvas'),screen=surface.getContext('2d',{alpha:false});
  const brick=document.createElement('canvas');brick.width=brick.height=64;const texture=brick.getContext('2d');
  texture.fillStyle='#a99082';texture.fillRect(0,0,64,64);
  for(let row=0;row<4;row++)for(let column=-1;column<3;column++){
    const x=column*32+(row%2)*16,y=row*16;
    texture.fillStyle=`rgb(${125+Math.floor(random()*43)},${42+Math.floor(random()*18)},${24+Math.floor(random()*14)})`;texture.fillRect(x+1,y+1,30,14);
    texture.fillStyle='#d17e58';texture.fillRect(x+2,y+2,28,1);texture.fillStyle='#5b2b23';texture.fillRect(x+2,y+14,28,1);
  }
  let buffer=null;
  return {draw({width:w,height:h,time:t,settings,small}){
    const width=small?144:Math.min(480,Math.ceil(w*.5)),height=Math.max(64,Math.round(width*h/w));
    if(surface.width!==width||surface.height!==height){surface.width=width;surface.height=height;buffer=screen.createImageData(width,height);}
    if(!buffer)buffer=screen.createImageData(width,height);
    const step=t*.9,index=Math.floor(step)%route.length,fraction=step-Math.floor(step),a=route[index],b=route[(index+1)%route.length],previous=route[(index+route.length-1)%route.length];
    const startAngle=Math.atan2(a[1]-previous[1],a[0]-previous[0]),endAngle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const change=Math.atan2(Math.sin(endAngle-startAngle),Math.cos(endAngle-startAngle));
    const turn=C.clamp(fraction/.30,0,1),smooth=turn*turn*(3-2*turn),move=C.clamp((fraction-.30)/.70,0,1);
    const angle=startAngle+change*smooth,cameraX=a[0]+.5+(b[0]-a[0])*move,cameraY=a[1]+.5+(b[1]-a[1])*move;
    const dx=Math.cos(angle),dy=Math.sin(angle),planeX=-dy*.66,planeY=dx*.66,horizon=Math.floor(height*.48),pixels=buffer.data;
    for(let y=0;y<height;y++){
      if(y<=horizon){const shade=18+Math.floor(y/Math.max(1,horizon)*10);for(let x=0;x<width;x++){const offset=(y*width+x)*4;pixels[offset]=shade*.65;pixels[offset+1]=shade*.78;pixels[offset+2]=shade;pixels[offset+3]=255;}continue;}
      const distance=.5*height/(y-horizon),fade=Math.max(.13,1/(1+distance*.15));
      for(let x=0;x<width;x++){
        const ray=2*x/width-1,worldX=cameraX+distance*(dx+planeX*ray),worldY=cameraY+distance*(dy+planeY*ray),checker=(Math.floor(worldX)+Math.floor(worldY))&1;
        const base=checker?135:66,offset=(y*width+x)*4;pixels[offset]=base*fade;pixels[offset+1]=(base+9)*fade;pixels[offset+2]=(base+19)*fade;pixels[offset+3]=255;
      }
    }
    screen.putImageData(buffer,0,0);screen.imageSmoothingEnabled=false;
    for(let column=0;column<width;column++){
      const camera=2*column/width-1,rayX=dx+planeX*camera,rayY=dy+planeY*camera;
      let cellX=Math.floor(cameraX),cellY=Math.floor(cameraY),deltaX=Math.abs(1/(rayX||1e-12)),deltaY=Math.abs(1/(rayY||1e-12)),stepX=rayX<0?-1:1,stepY=rayY<0?-1:1;
      let sideX=(rayX<0?cameraX-cellX:cellX+1-cameraX)*deltaX,sideY=(rayY<0?cameraY-cellY:cellY+1-cameraY)*deltaY,side=0;
      for(let guard=0;guard<64;guard++){
        if(sideX<sideY){sideX+=deltaX;cellX+=stepX;side=0;}else{sideY+=deltaY;cellY+=stepY;side=1;}
        if(!grid[cellY]||grid[cellY][cellX]!==0)break;
      }
      const distance=Math.max(.04,side?sideY-deltaY:sideX-deltaX),wallHeight=Math.min(height*20,height/distance),top=horizon-wallHeight*.5;
      const hit=side?cameraX+distance*rayX:cameraY+distance*rayY;
      let tex=Math.floor((hit-Math.floor(hit))*64);if((side===0&&rayX>0)||(side===1&&rayY<0))tex=63-tex;
      screen.drawImage(brick,tex,0,1,64,column,top,1,wallHeight);
      screen.fillStyle=`rgba(0,0,0,${Math.min(.8,(side?.16:0)+distance*.045)})`;screen.fillRect(column,top,1,wallHeight);
    }
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.globalAlpha=settings.brightness;ctx.imageSmoothingEnabled=false;ctx.drawImage(surface,0,0,w,h);ctx.globalAlpha=1;
  }};
});
