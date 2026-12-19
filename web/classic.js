/* Small software 3D renderer for the classic collection. No external assets. */
(() => {
  'use strict';
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  function random(seed) {
    let value = seed >>> 0;
    return () => { value = (Math.imul(1664525, value) + 1013904223) >>> 0; return value / 4294967296; };
  }
  function reflect(value) {
    const n = ((value % 2) + 2) % 2;
    return n <= 1 ? n : 2 - n;
  }
  function rotation(rx = 0, ry = 0, rz = 0) {
    const ax = Math.cos(rx), bx = Math.sin(rx), ay = Math.cos(ry), by = Math.sin(ry), az = Math.cos(rz), bz = Math.sin(rz);
    return p => {
      const y = p[1] * ax - p[2] * bx, z = p[1] * bx + p[2] * ax;
      const x = p[0] * ay + z * by, depth = -p[0] * by + z * ay;
      return [x * az - y * bz, x * bz + y * az, depth];
    };
  }
  function projector(width, height, {distance = 5, zoom = 1.5, cx = .5, cy = .4} = {}) {
    const focal = Math.min(width, height) * zoom;
    return p => {
      const scale = focal / Math.max(.1, distance + p[2]);
      return {x: width * cx + p[0] * scale, y: height * cy + p[1] * scale, z: p[2], scale};
    };
  }
  function normal(points) {
    const a = points[0], b = points[1], c = points[2];
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const length = Math.hypot(...n) || 1;
    return n.map(x => x / length);
  }
  function render(ctx, faces, width, height, options = {}) {
    const rotate = rotation(...(options.rotation || [0,0,0]));
    const project = projector(width, height, options);
    const shift = options.shift || [0,0,0], scale = options.scale || 1;
    const transform = p => rotate(p).map((x,i) => x * scale + shift[i]);
    const queue = faces.map(face => {
      const points = face.points.map(transform);
      return {face, points, z: points.reduce((sum,p)=>sum+p[2],0)/points.length};
    });
    for (const sphere of options.spheres || []) {
      const center = transform(sphere.center);
      queue.push({sphere, center, z:center[2]});
    }
    queue.sort((a,b)=>b.z-a.z);
    ctx.globalAlpha = options.brightness ?? 1;
    for (const item of queue) {
      if (item.sphere) {
        const p = project(item.center), radius = item.sphere.radius * scale * p.scale;
        const gradient = ctx.createRadialGradient(p.x-radius*.35,p.y-radius*.4,radius*.04,p.x,p.y,radius);
        gradient.addColorStop(0,`hsl(${item.sphere.hue},70%,90%)`);
        gradient.addColorStop(.24,`hsl(${item.sphere.hue},85%,62%)`);
        gradient.addColorStop(.7,`hsl(${item.sphere.hue},86%,30%)`);
        gradient.addColorStop(1,`hsl(${item.sphere.hue},75%,10%)`);
        ctx.fillStyle = gradient;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fill();
        continue;
      }
      const {face,points} = item, n = normal(points), projected = points.map(project);
      const diffuse = Math.abs(n[0]*-.28+n[1]*-.48+n[2]*-.83);
      const specular = Math.pow(Math.max(0, Math.abs(n[2])*.75-n[1]*.35+n[0]*.2),16);
      const light = clamp((face.light ?? 22)+diffuse*35+specular*30,12,94);
      ctx.fillStyle = `hsl(${face.hue ?? 190},${face.saturation ?? 84}%,${light}%)`;
      ctx.beginPath();projected.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();
      if (options.wire) {ctx.lineWidth=.55;ctx.strokeStyle='rgba(0,0,0,.36)';ctx.stroke();}
    }
    ctx.globalAlpha=1;
  }
  function tube(a,b,radius,hue,sides=10) {
    const axis = a.findIndex((value,i)=>Math.abs(value-b[i])>.00001);
    if(axis<0)return [];
    const first=(axis+1)%3, second=(axis+2)%3, rings=[a,b].map(center=>Array.from({length:sides},(_,i)=>{
      const p=[...center], angle=i/sides*Math.PI*2;p[first]+=Math.cos(angle)*radius;p[second]+=Math.sin(angle)*radius;return p;
    }));
    const faces=[];
    for(let i=0;i<sides;i++)faces.push({points:[rings[0][i],rings[1][i],rings[1][(i+1)%sides],rings[0][(i+1)%sides]],hue});
    faces.push({points:rings[0],hue},{points:[...rings[1]].reverse(),hue});
    return faces;
  }
  window.AuraClassic = {clamp, random, reflect, rotation, projector, normal, render, tube};
})();
