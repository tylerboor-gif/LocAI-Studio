import * as THREE from 'three';
import type {LeaderboardRow} from './recommendations';
import {LEADERBOARD_AXES,type LeaderboardAxes} from '../components/LedgerCharts';
import {PROVIDER_TINT} from '../providerTints';
export const DEFAULT_EVIDENCE_CAMERA={azimuth:.48,elevation:.28,distance:3.5};
export function evidenceRenderPolicy(reducedEffects:boolean,reducedMotion:boolean,webglAvailable:boolean){return !reducedEffects&&!reducedMotion&&webglAvailable?'3d':'2d';}
export function boundedEvidenceCamera(azimuth:number,elevation:number,distance:number){return {azimuth:Math.max(-.9,Math.min(.9,azimuth)),elevation:Math.max(-.15,Math.min(.8,elevation)),distance:Math.max(2.3,Math.min(5.5,distance))};}
export function evidenceCoordinates(rows:LeaderboardRow[],lens:LeaderboardAxes) {
 const plotted:Array<{row:LeaderboardRow;x:number;y:number;z:number;position:[number,number,number]}>=[],missing:LeaderboardRow[]=[];
 const raw=rows.map(row=>{const [x,y]=LEADERBOARD_AXES[lens].pick(row);return {row,x,y,z:lens==='confidence-performance'?Math.log1p(row.tasks):row.confidence};});
 const valid=raw.filter((p):p is typeof p&{x:number;y:number}=>p.x!=null&&p.y!=null&&[p.x,p.y,p.z].every(Number.isFinite));
 const xMax=Math.max(1e-9,...valid.map(p=>p.x)),zMax=lens==='confidence-performance'?Math.max(1,...valid.map(p=>p.z)):1;
 for(const p of raw){if(p.x==null||p.y==null||![p.x,p.y,p.z].every(Number.isFinite)){missing.push(p.row);continue;}plotted.push({...p,x:p.x,y:p.y,position:[p.x/xMax*2-1,p.y*2-1,p.z/zMax*2-1]});}
 return {plotted,missing,xMax,zMax,zLabel:lens==='confidence-performance'?'observed tasks · log scale':'confidence'};
}
/** CPU scene construction is the production WebGL boundary's data path. It
 * changes display geometry only; evidence rows remain the original objects. */
export function buildEvidenceScene(rows:LeaderboardRow[],lens:LeaderboardAxes,selected?:string) {
 const data=evidenceCoordinates(rows,lens),scene=new THREE.Scene(),marks:THREE.Mesh[]=[];
 const grid=new THREE.GridHelper(2,8,0x8291a5,0x8291a5);grid.position.y=-1;grid.material=new THREE.LineBasicMaterial({color:0x8291a5,transparent:true,opacity:.22});scene.add(grid);
 const axes=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1,-1,-1),new THREE.Vector3(1,-1,-1),new THREE.Vector3(-1,-1,-1),new THREE.Vector3(-1,1,-1),new THREE.Vector3(-1,-1,-1),new THREE.Vector3(-1,-1,1)]);scene.add(new THREE.LineSegments(axes,new THREE.LineBasicMaterial({color:0x8291a5,transparent:true,opacity:.65})));
 for(const p of data.plotted){const key=p.row.provider==='openai'?'gpt':p.row.provider==='anthropic'?'claude':p.row.provider;const color=PROVIDER_TINT[key as keyof typeof PROVIDER_TINT]??'#8291a5';const radius=.025+Math.min(.045,Math.sqrt(p.row.tasks)*.006),eligible=p.row.eligibility?.eligible!==false;
  const node=new THREE.Mesh(new THREE.SphereGeometry(radius,14,10),new THREE.MeshBasicMaterial({color,transparent:true,opacity:eligible?.9:.28}));node.position.set(...p.position);node.userData={key:p.row.key,row:p.row};scene.add(node);marks.push(node);
  const halo=new THREE.Mesh(new THREE.SphereGeometry(radius*1.55,14,10),new THREE.MeshBasicMaterial({color,transparent:true,opacity:eligible?.04+p.row.confidence*.13:.025,depthWrite:false}));halo.position.copy(node.position);scene.add(halo);
  if(p.row.key===selected){const focus=new THREE.Mesh(new THREE.SphereGeometry(radius*1.9,14,10),new THREE.MeshBasicMaterial({color,wireframe:true,transparent:true,opacity:.9}));focus.position.copy(node.position);scene.add(focus);}
 }
 const camera=new THREE.PerspectiveCamera(42,1,.1,50);
 const setCamera=(state=DEFAULT_EVIDENCE_CAMERA)=>{const c=boundedEvidenceCamera(state.azimuth,state.elevation,state.distance);camera.position.set(Math.sin(c.azimuth)*Math.cos(c.elevation)*c.distance,Math.sin(c.elevation)*c.distance,Math.cos(c.azimuth)*Math.cos(c.elevation)*c.distance);camera.lookAt(0,0,0);camera.updateMatrixWorld();};setCamera();
 const dispose=()=>{scene.traverse(o=>{const m=o as THREE.Mesh;if(m.geometry)m.geometry.dispose();if(m.material)for(const material of Array.isArray(m.material)?m.material:[m.material])material.dispose();});};
 return {scene,camera,marks,data,setCamera,dispose};
}
