import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let operations=0;
function numbers(args){for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),'Non-finite canvas coordinate');}
function context(){
  const ctx={};
  for(const name of ['fillRect','clearRect','strokeRect','beginPath','closePath','moveTo','lineTo','bezierCurveTo','quadraticCurveTo','stroke','fill','save','restore','translate','scale','rotate','transform','setTransform','drawImage','fillText','strokeText','putImageData'])ctx[name]=(...args)=>{numbers(args);operations++;};
  ctx.arc=(...args)=>{numbers(args);assert.ok(args[2]>=0,'Negative radius');operations++;};
  for(const name of ['createLinearGradient','createRadialGradient'])ctx[name]=(...args)=>{numbers(args);return {addColorStop(offset){assert.ok(offset>=0&&offset<=1);}};};
  ctx.createImageData=(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)});
  return ctx;
}
const factories=new Map();
const sandbox={console,Math,Uint8ClampedArray,Aura:{register:(id,factory)=>factories.set(id,factory)},document:{createElement(){return {width:300,height:150,getContext:()=>context()};}}};
sandbox.window=sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'web/classic.js'),'utf8'),sandbox);
const C=sandbox.AuraClassic;
for(const angles of [[0,0,0],[.2,.7,1.1],[Math.PI,Math.PI/2,-.6]]){
  const rotated=C.rotation(...angles)([1,2,3]);assert.ok(Math.abs(Math.hypot(...rotated)-Math.sqrt(14))<1e-10,'Rotation changed the vector length');
}
const center=C.projector(800,500)([0,0,0]);assert.equal(center.x,400);assert.equal(center.y,200);
assert.equal(C.tube([0,0,0],[0,0,0],.1,120).length,0);
for(const value of [-100,-1,0,.5,1,2,100])assert.ok(C.reflect(value)>=0&&C.reflect(value)<=1);

const classic=[];
for(const directory of fs.readdirSync(path.join(root,'web/animations'))){
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'web/animations',directory,'manifest.json'),'utf8'));
  if(manifest.collection!=='classic')continue;
  classic.push(manifest.id);vm.runInContext(fs.readFileSync(path.join(root,'web/animations',directory,manifest.script),'utf8'),sandbox);
}
for(const id of classic){
  assert.ok(factories.has(id),'Missing registration: '+id);
  for(const small of [false,true]){
    const effect=factories.get(id)({canvas:{},ctx:context()});
    for(const time of [0,.1,1,17.9,18.1,35.9,36.1,43.9,44.1,59.9,60.1,300]){
      const before=operations;
      effect.draw({width:small?200:800,height:small?90:480,time,delta:1/30,settings:{brightness:.85,speed:1},status:{state:'running'},small});
      assert.ok(operations>before,'No drawing operations: '+id);
    }
    effect.destroy?.();
  }
}
console.log(JSON.stringify({ok:true,classic_scenes:classic.length,draw_checks:classic.length*2*12,checks:['rotation_preserves_length','projection_center','zero_length_pipe','bounded_reflection','finite_canvas_coordinates','style_cycles_and_pipe_resets']},null,2));
