import * as THREE from 'three';
import './style.css';
import { ATTACKS, canStartAttack, calculateDamage, advanceCombo } from './combat.js';

const mount = document.querySelector('#scene');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080e1a);
scene.fog = new THREE.Fog(0x080e1a, 18, 42);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
camera.position.set(0, 9.5, 13.8);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x9ab9dc, 0x101522, 2.0));
const keyLight = new THREE.DirectionalLight(0xd6f4ff, 3.2);
keyLight.position.set(-5, 11, 7); keyLight.castShadow = true; keyLight.shadow.mapSize.set(1024,1024); scene.add(keyLight);
const cyanLight = new THREE.PointLight(0x18d9ee, 32, 18); cyanLight.position.set(-6, 4, -2); scene.add(cyanLight);
const pinkLight = new THREE.PointLight(0xff3f7b, 28, 18); pinkLight.position.set(6, 4, 0); scene.add(pinkLight);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(60,60), new THREE.MeshStandardMaterial({color:0x101a2a,roughness:.92,metalness:.12}));
floor.rotation.x=-Math.PI/2; floor.position.y=-.12; floor.receiveShadow=true; scene.add(floor);
const grid = new THREE.GridHelper(60,60,0x1e5268,0x1a2b40); grid.position.y=-.1; scene.add(grid);
const arena = new THREE.Group(); scene.add(arena);
const ring = new THREE.Mesh(new THREE.CylinderGeometry(7.2,7.2,.18,64),new THREE.MeshStandardMaterial({color:0x17263b,metalness:.55,roughness:.42})); ring.position.y=.02; ring.receiveShadow=true; arena.add(ring);
const ringEdge = new THREE.Mesh(new THREE.TorusGeometry(7.1,.055,8,96),new THREE.MeshBasicMaterial({color:0x27d7e8})); ringEdge.rotation.x=Math.PI/2; ringEdge.position.y=.14; arena.add(ringEdge);
const innerRing = new THREE.Mesh(new THREE.TorusGeometry(4.8,.018,6,96),new THREE.MeshBasicMaterial({color:0x49627e})); innerRing.rotation.x=Math.PI/2; innerRing.position.y=.13; arena.add(innerRing);
for(let i=0;i<16;i++){const a=i/16*Math.PI*2;const p=new THREE.Mesh(new THREE.BoxGeometry(.16,.5,.16),new THREE.MeshStandardMaterial({color:i%2?0x18cfe0:0xff4e86,emissive:i%2?0x063e4b:0x4a1026,emissiveIntensity:1.5}));p.position.set(Math.cos(a)*7.3,.25,Math.sin(a)*7.3);arena.add(p);}
for(let i=0;i<12;i++){const a=i/12*Math.PI*2;const pillar=new THREE.Mesh(new THREE.BoxGeometry(.42,3.6,.42),new THREE.MeshStandardMaterial({color:0x1a2c44,metalness:.7,roughness:.3}));pillar.position.set(Math.cos(a)*10,1.8,Math.sin(a)*10);pillar.castShadow=true;scene.add(pillar);const strip=new THREE.Mesh(new THREE.BoxGeometry(.45,.06,.46),new THREE.MeshBasicMaterial({color:i%2?0x20d6e8:0xff467f}));strip.position.copy(pillar.position);strip.position.y=2.5;scene.add(strip);}

function makeFighter(primary, accent, x, z, isPlayer){
 const root=new THREE.Group(); root.position.set(x,0,z); scene.add(root);
 const bodyMat=new THREE.MeshStandardMaterial({color:primary,roughness:.48,metalness:.22});
 const accentMat=new THREE.MeshStandardMaterial({color:accent,emissive:accent,emissiveIntensity:.25,metalness:.35,roughness:.3});
 const darkMat=new THREE.MeshStandardMaterial({color:0x101827,roughness:.7});
 const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.78,5,10),bodyMat);torso.position.y=1.55;torso.castShadow=true;root.add(torso);
 const chest=new THREE.Mesh(new THREE.BoxGeometry(.66,.22,.12),accentMat);chest.position.set(0,1.72,.43);root.add(chest);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.34,16,12),new THREE.MeshStandardMaterial({color:0xc9d3df,roughness:.5}));head.position.y=2.42;head.castShadow=true;root.add(head);
 const visor=new THREE.Mesh(new THREE.BoxGeometry(.48,.11,.08),accentMat);visor.position.set(0,2.45,.3);root.add(visor);
 const shoulderGeo=new THREE.SphereGeometry(.24,12,10);for(const side of [-1,1]){const sh=new THREE.Mesh(shoulderGeo,accentMat);sh.position.set(side*.55,1.92,0);root.add(sh);const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.16,.55,4,8),bodyMat);arm.position.set(side*.62,1.42,.02);arm.rotation.z=side*-.12;arm.castShadow=true;root.add(arm);const fist=new THREE.Mesh(new THREE.SphereGeometry(.2,12,10),accentMat);fist.position.set(side*.65,1.03,.13);root.add(fist);const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.2,.58,4,8),darkMat);leg.position.set(side*.23,.55,0);leg.castShadow=true;root.add(leg);const boot=new THREE.Mesh(new THREE.BoxGeometry(.35,.18,.52),accentMat);boot.position.set(side*.23,.16,.12);root.add(boot);}
 const shadow=new THREE.Mesh(new THREE.CircleGeometry(.78,24),new THREE.MeshBasicMaterial({color:0x02050b,transparent:true,opacity:.45}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.02;root.add(shadow);
 return {root,torso,arms:root.children.filter(o=>o.geometry?.type==='CapsuleGeometry').slice(1,3),hp:100,maxHp:100,stamina:100,energy:0,combo:0,comboTimer:0,hitstun:0,attack:0,attackType:'',cooldown:0,invuln:0,block:false,dead:false,isPlayer};
}
const player=makeFighter(0x1d5268,0x35e4e8,-2.5,1,true);
const enemy=makeFighter(0x742a49,0xff527e,2.5,-1,false);

const keys=new Set();let ended=false;let elapsed=0;let messageTimer=2.2;let shake=0;
const ui={pHp:document.querySelector('#player-hp'),eHp:document.querySelector('#enemy-hp'),pLabel:document.querySelector('#player-hp-label'),eLabel:document.querySelector('#enemy-hp-label'),pState:document.querySelector('#player-state'),eState:document.querySelector('#enemy-state'),pEnergy:document.querySelector('#player-energy'),eEnergy:document.querySelector('#enemy-energy'),message:document.querySelector('#message'),overlay:document.querySelector('#end-overlay'),result:document.querySelector('#result-title'),copy:document.querySelector('#result-copy')};
function showMessage(title,sub=''){ui.message.innerHTML=`<span>${sub}</span><strong>${title}</strong>`;ui.message.classList.add('show');messageTimer=1.1;}
function updateHud(){ui.pHp.style.width=`${Math.max(0,player.hp)}%`;ui.eHp.style.width=`${Math.max(0,enemy.hp)}%`;ui.pLabel.textContent=Math.ceil(player.hp);ui.eLabel.textContent=Math.ceil(enemy.hp);ui.pState.textContent=player.block?'BLOCKING':player.attack?'ATTACKING':player.hitstun>0?'STUNNED':'READY';ui.eState.textContent=enemy.dead?'DOWN':enemy.block?'GUARD':enemy.attack?'ATTACKING':'ACTIVE';if(ui.pEnergy)ui.pEnergy.style.width=player.energy+'%';if(ui.eEnergy)ui.eEnergy.style.width=enemy.energy+'%';}
function hit(attacker,target,damage,kind){
 if(target.dead||target.invuln>0||target.hitstun>0)return;
 const blocked=target.block&&target.stamina>0;
 const actual=calculateDamage(kind,{blocked,combo:attacker.combo,guardEfficiency:ATTACKS[kind]?.guardEfficiency??.78});
 target.hp=Math.max(0,target.hp-actual);
 target.invuln=blocked?.18:.34;
 target.hitstun=blocked?.08:(kind==='light'?.2:kind==='heavy'?.34:.48);
 const push=blocked?.12:(kind==='light'?.28:kind==='heavy'?.58:.82);
 target.root.position.x+=(target.root.position.x-attacker.root.position.x>=0?1:-1)*push;
 target.root.position.z+=(target.root.position.z-attacker.root.position.z>=0?1:-1)*push*.48;
 target.stamina=Math.max(0,target.stamina-(blocked?7:0));
 attacker.energy=Math.min(100,attacker.energy+(blocked?3:(ATTACKS[kind]?.energyGain??0)));
 attacker.combo=advanceCombo(attacker.combo,attacker.comboTimer,.9);
 attacker.comboTimer=.9;
 shake=blocked?.07:(kind==='special'?.28:.16);
 if(!blocked){target.root.rotation.z=.13*(target.root.position.x>0?1:-1);showMessage(attacker.combo>1?attacker.combo+' HIT COMBO':'HIT!',kind.toUpperCase());}
 else showMessage('GUARD','CHIP DAMAGE');
 if(target.hp<=0){target.dead=true;finish(attacker===player);}
}
function attack(f,kind){
 if(ended||f.dead||f.cooldown>0||f.attack>0||f.hitstun>0)return;
 if(!canStartAttack(kind,f.energy)){showMessage('NOT ENOUGH ENERGY','SPECIAL NEEDS 50');return;}
 const def=ATTACKS[kind];
 if(kind==='special')f.energy-=def.energyCost;
 f.attack=def.duration;f.attackType=kind;f.cooldown=def.cooldown;f.root.userData.attackHit=false;
}
function finish(won){ended=true;ui.result.textContent=won?'VICTORY':'DEFEAT';ui.result.style.color=won?'#6cf3d5':'#ff7895';ui.copy.textContent=won?'Training unit neutralized. Ready for the next challenger?':'Your fighter is down. Reset the arena and try again.';ui.overlay.hidden=false;}
document.querySelector('#rematch').addEventListener('click',()=>{player.hp=enemy.hp=100;player.stamina=enemy.stamina=100;player.energy=enemy.energy=0;player.combo=enemy.combo=0;player.hitstun=enemy.hitstun=0;player.dead=enemy.dead=false;player.root.position.set(-2.5,0,1);enemy.root.position.set(2.5,0,-1);player.root.rotation.set(0,0,0);enemy.root.rotation.set(0,0,0);player.cooldown=enemy.cooldown=0;player.attack=enemy.attack=0;player.block=enemy.block=false;ended=false;ui.overlay.hidden=true;showMessage('FIGHT!','ROUND 01');updateHud();});
window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys.add(k);if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();if(e.repeat)return;if(k==='j')attack(player,'light');if(k==='k')attack(player,'heavy');if(k==='l')attack(player,'special');if(k==='q')player.block=true;});window.addEventListener('keyup',e=>{keys.delete(e.key.toLowerCase());if(e.key.toLowerCase()==='q')player.block=false;});
function clampArena(f){const r=Math.hypot(f.root.position.x,f.root.position.z);if(r>6.35){f.root.position.x*=6.35/r;f.root.position.z*=6.35/r;}}
function updateFighter(f,dt){f.cooldown=Math.max(0,f.cooldown-dt);f.invuln=Math.max(0,f.invuln-dt);f.attack=Math.max(0,f.attack-dt);f.hitstun=Math.max(0,f.hitstun-dt);f.comboTimer=Math.max(0,f.comboTimer-dt);if(f.comboTimer===0)f.combo=0;f.energy=Math.min(100,f.energy+dt*5);if(f.attack>0&&!f.root.userData.attackHit&&f.attack<(f.attackType==='light'?.13:f.attackType==='heavy'?.24:.31)){f.root.userData.attackHit=true;const target=f===player?enemy:player;const dist=f.root.position.distanceTo(target.root.position);const attackRange=ATTACKS[f.attackType]?.range??2.2;const facing=new THREE.Vector3(Math.sin(f.root.rotation.y),0,Math.cos(f.root.rotation.y));const toward=target.root.position.clone().sub(f.root.position);toward.y=0;const inFront=toward.lengthSq()>0&&facing.dot(toward.normalize())>.15;if(dist<attackRange&&inFront){hit(f,target,ATTACKS[f.attackType].damage,f.attackType);}}
 f.root.position.y=Math.sin(elapsed*7+(f.isPlayer?0:1))*.018;if(f.invuln>0&&Math.floor(elapsed*28)%2===0)f.torso.visible=false;else f.torso.visible=true;
}
function updatePlayer(dt){if(player.dead)return;const move=new THREE.Vector3((keys.has('d')?1:0)-(keys.has('a')?1:0),0,(keys.has('s')?1:0)-(keys.has('w')?1:0));if(move.lengthSq()>0){move.normalize();const speed=keys.has('shift')&&player.stamina>12?7.8:4.5;player.root.position.addScaledVector(move,speed*dt);player.root.rotation.y=Math.atan2(move.x,move.z);if(keys.has('shift')&&player.stamina>12){player.stamina=Math.max(0,player.stamina-28*dt);player.invuln=Math.max(player.invuln,.09);}}else player.stamina=Math.min(100,player.stamina+18*dt);player.block=keys.has('q')&&player.stamina>2;if(keys.has(' ')&&player.root.position.y<.08)player.root.userData.jump=1;if(player.root.userData.jump>0){player.root.position.y+=player.root.userData.jump*8*dt;player.root.userData.jump-=18*dt;if(player.root.position.y<0){player.root.position.y=0;player.root.userData.jump=0;}}clampArena(player);}
let aiThink=0;function updateEnemy(dt){if(enemy.dead)return;aiThink-=dt;const delta=player.root.position.clone().sub(enemy.root.position);delta.y=0;const dist=delta.length();if(dist>.01){enemy.root.rotation.y=Math.atan2(delta.x,delta.z);}enemy.block=dist<2.3&&Math.random()<.18&&enemy.stamina>5;if(dist>1.65){delta.normalize();enemy.root.position.addScaledVector(delta,2.15*dt);}else if(aiThink<=0){aiThink=.65+Math.random()*.45;attack(enemy,Math.random()<.65?'light':'heavy');}enemy.stamina=Math.min(100,enemy.stamina+8*dt);clampArena(enemy);}
function resize(){const w=mount.clientWidth,h=mount.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}new ResizeObserver(resize).observe(mount);resize();
const clock=new THREE.Clock();
renderer.setAnimationLoop(()=>{const dt=Math.min(clock.getDelta(),.04);elapsed+=dt;if(!ended){updatePlayer(dt);updateEnemy(dt);updateFighter(player,dt);updateFighter(enemy,dt);}const mid=player.root.position.clone().add(enemy.root.position).multiplyScalar(.5);const desired=new THREE.Vector3(mid.x*.22,9.5,mid.z+13.8);camera.position.lerp(desired,1-Math.exp(-3*dt));camera.lookAt(mid.x,.7,mid.z);if(shake>0){camera.position.x+=(Math.random()-.5)*shake;camera.position.y+=(Math.random()-.5)*shake;shake=Math.max(0,shake-dt);}if(messageTimer>0){messageTimer-=dt;if(messageTimer<=0)ui.message.classList.remove('show');}updateHud();renderer.render(scene,camera);});
window.addEventListener('beforeunload',()=>{renderer.setAnimationLoop(null);renderer.dispose();});
