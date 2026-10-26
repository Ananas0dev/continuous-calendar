import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import earthURL from './earth.jpg';

// Bundled into the HTML: opening the explorer needs no CDN or API connection.
const $ = id => document.getElementById(id);
const ar = () => window.currentLang !== 'en';
const text = (a, e) => ar() ? a : e;
const specs = {
  earth: ['الأرض والقمر', 'Earth & Moon', 'عالمنا من الخارج', 'Our world, from outside', 'سطح أرضي مصوّر على كرة ثلاثية الأبعاد. حجم القمر ومسافته مضغوطان للعرض؛ الإضاءة والحركة توضيحيتان وليستا لحظيتين.', 'A photographed Earth surface on a 3D globe. Moon size and distance are compressed; lighting and motion are illustrative, not live.'],
  solar: ['المجموعة الشمسية', 'Solar system', 'ثمانية عوالم حول نجم واحد', 'Eight worlds, one star', 'الكواكب الثمانية مرتبة حول الشمس. الأحجام والمسافات مضغوطة لإظهار الجميع؛ المدارات دائرية تقريبية والحركة ليست مواقع الكواكب الحالية.', 'Eight planets in order around the Sun. Sizes and distances are compressed; circular orbits and motion are illustrative, not current planet positions.'],
  galaxy: ['درب التبانة', 'Milky Way', 'نجمنا بين أذرع المجرة', 'Our star among the spiral arms', 'نموذج توضيحي لمجرة حلزونية ذات قضيب مركزي. النقاط عينات بصرية للنجوم وليست خريطة رصدية؛ علامة الشمس تقريبية.', 'An illustrative barred spiral galaxy. Points represent star samples, not a measured star catalog; the Sun marker is approximate.'],
  universe: ['النسيج الكوني', 'Cosmic web', 'مجرات تتجمع على خيوط واسعة', 'Galaxies along vast filaments', 'تصور إجرائي لعناقيد وخيوط وفراغات كونية؛ ليس مسحاً فلكياً أو خريطة للكون المرئي. كل نقطة تمثل مجرة بشكل رمزي.', 'A procedural illustration of clusters, filaments and voids, not an astronomical survey or map of the observable universe. Each point symbolically represents a galaxy.']
};
const planetData = [
  ['عطارد','Mercury',0.28,4.5,0xa9a29a,1.6], ['الزهرة','Venus',0.46,6.2,0xdfb579,1.17],
  ['الأرض','Earth',0.5,8.2,0x5da8e8,1], ['المريخ','Mars',0.36,10.3,0xc87650,0.8],
  ['المشتري','Jupiter',1.12,14,0xcfab86,0.44], ['زحل','Saturn',0.92,18,0xe4cd92,0.33],
  ['أورانوس','Uranus',0.68,22,0x87d5dc,0.23], ['نبتون','Neptune',0.65,26,0x4875da,0.18]
];
let renderer, scene, camera, controls, root, earthTexture;
let active = false, inViewport = true, lost = false, step = 'earth', frame = 0, last = 0;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let bodies = [], labels = [], picks = [], spin = [], focus = null, orbitTime = 0;
let focusText = null;
let stats = { frames: 0, builds: 0 };
let randomSeed = 426;
function rand() { randomSeed = (1664525 * randomSeed + 1013904223) >>> 0; return randomSeed / 4294967296; }
function signed() { return (rand() + rand() + rand() - 1.5) / 1.5; }
function disposeRoot() {
  if (!root) return;
  root.traverse(o => {
    o.geometry?.dispose();
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m) m.dispose();
  });
  scene.remove(root);
  labels.forEach(l => l.el.remove());
  labels = []; bodies = []; picks = []; spin = []; focus = null;
}
function pointCloud(positions, colors, size, parent = root) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  const material = new THREE.ShaderMaterial({
    uniforms: { size: { value: size * renderer.getPixelRatio() } },
    vertexShader: 'attribute vec3 color; varying vec3 vColor; uniform float size; void main(){ vColor=color; vec4 p=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*p; gl_PointSize=clamp(size*85.0/-p.z,1.0,8.0); }',
    fragmentShader: 'varying vec3 vColor; void main(){ float d=length(gl_PointCoord-0.5)*2.0; if(d>1.0)discard; gl_FragColor=vec4(vColor,pow(1.0-d,1.5)); }',
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
  });
  const points = new THREE.Points(geo,material); parent.add(points); return points;
}
function stars() {
  const p=[], c=[];
  for(let i=0;i<650;i++) {
    const v=new THREE.Vector3(signed(),signed(),signed()).normalize().multiplyScalar(130+rand()*80);
    p.push(v.x,v.y,v.z); const light=.35+rand()*.4; c.push(light*.8,light*.9,light);
  }
  pointCloud(p,c,2.6);
}
function sphere(radius, color, map, emissive=false) {
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,40,24), emissive ? new THREE.MeshBasicMaterial({color}) : new THREE.MeshStandardMaterial({color:map?0xffffff:color,map:map||null,roughness:.92,metalness:0}));
  root.add(mesh); return mesh;
}
function ring(radius,color=0x415772) {
  const p=[];
  for(let i=0;i<=144;i++){const a=i/144*Math.PI*2; p.push(new THREE.Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius));}
  const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p),new THREE.LineBasicMaterial({color,transparent:true,opacity:.38})); root.add(line); return line;
}
function label(obj,a,e,clickable=false) {
  const el=document.createElement(clickable?'button':'span');
  el.className='space-object-label'; el.textContent=text(a,e);
  if(clickable){el.type='button';el.onclick=()=>select(obj,a,e);}
  $('space-labels').appendChild(el); labels.push({obj,el,a,e});
}
function select(obj,a,e) {
  focus=obj;focusText={a,e}; controls.target.copy(obj.getWorldPosition(new THREE.Vector3()));
  $('space-selection').textContent=text('تتبع: ','Following: ')+text(a,e);
  requestDraw();
}
function glow(obj,radius,color) {
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,32,20),new THREE.ShaderMaterial({
    uniforms:{tint:{value:new THREE.Color(color)}},
    vertexShader:'varying vec3 n; varying vec3 v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader:'uniform vec3 tint; varying vec3 n; varying vec3 v; void main(){ float a=pow(1.0-abs(dot(normalize(n),normalize(v))),3.0); gl_FragColor=vec4(tint,a*.55); }',
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  })); obj.add(mesh);
}
function earthScene() {
  const earth=sphere(2,0x3d8edb,earthTexture); earth.rotation.z=.409;
  spin.push(earth); picks.push({obj:earth,a:'الأرض',e:'Earth'});
  glow(earth,2.09,0x409dff); label(earth,'الأرض','Earth');
  const moon=sphere(.48,0xb5b2aa); moon.position.set(5,0,-1.2); ring(5.14);
  bodies.push({mesh:moon,radius:5.14,speed:.2,phase:-.235});
  label(moon,'القمر','Moon',true); picks.push({obj:moon,a:'القمر',e:'Moon'});
  const light=new THREE.DirectionalLight(0xfff3db,3.3);light.position.set(8,4,6);root.add(light);
  root.add(new THREE.AmbientLight(0x8aa9df,.45));
  camera.position.set(0,4.2,12);controls.minDistance=3;controls.maxDistance=35;
}
function solarScene() {
  const sun=sphere(1.9,0xffbd47,null,true);glow(sun,2.25,0xffa139);
  label(sun,'الشمس','Sun',true);picks.push({obj:sun,a:'الشمس',e:'Sun'});
  root.add(new THREE.PointLight(0xffeedb,100,0,1));root.add(new THREE.AmbientLight(0xa5b9e8,.65));
  planetData.forEach((p,i)=>{
    ring(p[3]);
    const mesh=sphere(p[2],p[4],i===2?earthTexture:null);
    const phase=i*2.399;
    mesh.position.set(Math.cos(phase)*p[3],0,Math.sin(phase)*p[3]);
    bodies.push({mesh,radius:p[3],speed:p[5]*.12,phase});spin.push(mesh);
    label(mesh,p[0],p[1],true);picks.push({obj:mesh,a:p[0],e:p[1]});
    if(i===5){
      const rings=new THREE.Mesh(new THREE.RingGeometry(1.2,1.9,72),new THREE.MeshBasicMaterial({color:0xd6bd8d,side:THREE.DoubleSide,transparent:true,opacity:.65}));
      rings.rotation.x=-Math.PI/2+.35;mesh.add(rings);
    }
    if(i===4){ // Latitudinal belts give Jupiter a readable silhouette without large textures.
      for(let j=-2;j<=2;j++){
        const y=j*.28,r=Math.sqrt(p[2]*p[2]-y*y)*1.004;
        const belt=new THREE.Mesh(new THREE.TorusGeometry(r,.055,4,48),new THREE.MeshStandardMaterial({color:j%2?0x93694d:0xebd2ad,roughness:1}));
        belt.rotation.x=Math.PI/2;belt.position.y=y;mesh.add(belt);
      }
    }
  });
  camera.position.set(0,34,44);controls.minDistance=5;controls.maxDistance=100;
}
function galaxyScene() {
  const p=[],c=[];
  const count=matchMedia('(max-width: 600px)').matches?4200:7500;
  for(let i=0;i<count;i++) {
    const core=i<count*.22;
    const r=core?Math.pow(rand(),1.9)*4:2+Math.pow(rand(),.65)*21;
    const arm=i%4*Math.PI/2;
    const diffuse=i<count*.4;
    const angle=core||diffuse?rand()*Math.PI*2:arm+r*.2+signed()*.75;
    p.push(Math.cos(angle)*r+signed()*(core?1:.8),signed()*(core?1.4:.5),Math.sin(angle)*r*(core?.5:1));
    const color=new THREE.Color(core?0xffd39a:(i%5===0?0xf9b6a6:0x7cb8ff));
    color.multiplyScalar(.5+rand()*.7);c.push(color.r,color.g,color.b);
  }
  pointCloud(p,c,2.5);
  const marker=sphere(.18,0x72ffe0,null,true);marker.position.set(11,0.4,7);
  label(marker,'الشمس · موقع تقريبي','Sun · approximate location',true);
  const center=new THREE.Object3D();root.add(center);label(center,'مركز المجرة','Galactic center');
  camera.position.set(0,27,35);controls.minDistance=8;controls.maxDistance=100;
}
function universeScene() {
  const p=[],c=[],centers=[],lines=[];
  for(let i=0;i<32;i++)centers.push(new THREE.Vector3(signed()*65,signed()*45,signed()*65));
  const color=new THREE.Color();
  centers.forEach((center,i)=>{
    for(let j=0;j<65;j++){
      p.push(center.x+signed()*4,center.y+signed()*4,center.z+signed()*4);
      color.set(j%4?0x96baff:0xffd2ae);c.push(color.r,color.g,color.b);
    }
    const nearest=centers.map((v,k)=>({v,k,d:v.distanceTo(center)})).filter(x=>x.k!==i).sort((a,b)=>a.d-b.d).slice(0,2);
    nearest.forEach(({v,k})=>{if(k<i)return;lines.push(center.x,center.y,center.z,v.x,v.y,v.z);
      for(let j=0;j<55;j++){const t=j/55;const q=center.clone().lerp(v,t);p.push(q.x+signed(),q.y+signed(),q.z+signed());c.push(.28,.44,.72);}
    });
  });
  pointCloud(p,c,4.2);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
  root.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0x4582bd,transparent:true,opacity:.12})));
  camera.position.set(0,43,83);controls.minDistance=12;controls.maxDistance=180;
}
function resize() {
  if(!renderer || !active)return;
  const box=$('space-stage').getBoundingClientRect();
  if(!box.width || !box.height)return;
  const oldFit=Math.max(1,1.35/camera.aspect);
  renderer.setSize(box.width,box.height,false);camera.aspect=box.width/box.height;camera.updateProjectionMatrix();
  const fit=Math.max(1,1.35/camera.aspect);
  camera.position.sub(controls.target).multiplyScalar(fit/oldFit).add(controls.target);
  requestDraw();
}
function canDraw(){return active && inViewport && !document.hidden && !lost;}
function stop(){cancelAnimationFrame(frame);frame=0;last=0;}
function requestDraw(){if(canDraw()&&!frame)frame=requestAnimationFrame(draw);}
function draw(now) {
  frame=0;if(!canDraw())return;
  if(playing && last && now-last<33){requestDraw();return;}
  const dt=last?Math.min((now-last)/1000,.08):0;last=now;
  if(playing){
    orbitTime+=dt;
    spin.forEach(m=>{m.rotation.y+=dt*.06;});
    bodies.forEach(b=>{const a=b.phase+orbitTime*b.speed;b.mesh.position.set(Math.cos(a)*b.radius,0,Math.sin(a)*b.radius);});
  }
  if(focus){
    const target=focus.getWorldPosition(new THREE.Vector3());
    camera.position.add(target.clone().sub(controls.target));controls.target.copy(target);
  }
  controls.autoRotate=playing && (step==='galaxy'||step==='universe');
  controls.autoRotateSpeed=.25;
  controls.update(dt);renderer.render(scene,camera);stats.frames++;
  const w=$('space-stage').clientWidth,h=$('space-stage').clientHeight;
  labels.forEach(l=>{
    const pos=l.obj.getWorldPosition(new THREE.Vector3()).project(camera);
    const visible=pos.z<1 && pos.z>-1 && Math.abs(pos.x)<.95 && Math.abs(pos.y)<.93;
    l.el.hidden=!visible;
    if(visible){l.el.style.left=(pos.x*.5+.5)*w+'px';l.el.style.top=(-pos.y*.5+.5)*h+'px';}
  });
  if(playing)requestDraw();
}
function resetCamera() {
  focus=null;focusText=null;controls.target.set(0,0,0);
  const positions={earth:[0,4.2,12],solar:[0,40,52],galaxy:[0,32,50],universe:[0,43,83]};
  camera.position.set(...positions[step]).multiplyScalar(Math.max(1,1.35/camera.aspect));controls.update();
  $('space-selection').textContent=text('اسحب للدوران · قرّب بعجلة الفأرة أو بإصبعين','Drag to orbit · Scroll or pinch to zoom');requestDraw();
}
function updateButtons(){
  $('space-play').textContent=playing?text('Ⅱ إيقاف الحركة','Ⅱ Pause motion'):text('▶ تشغيل الحركة','▶ Play motion');
  $('space-play').setAttribute('aria-pressed',String(playing));
}
function updateLanguage(){
  if(!active)return;
  const s=specs[step];
  $('cosmic-center-label').textContent=text(s[0],s[1]);
  $('space-subtitle').textContent=text(s[2],s[3]);
  $('cosmic-context').textContent=text(s[4],s[5]);
  $('space-reset').textContent=text('↺ إعادة العرض','↺ Reset view');
  if(renderer)renderer.domElement.setAttribute('aria-label',text('مشهد فضائي ثلاثي الأبعاد؛ استخدم أزرار التكبير وإعادة العرض أو اسحب للتدوير','3D space scene; use zoom and reset buttons or drag to orbit'));
  labels.forEach(({el,a,e})=>{el.textContent=text(a,e);});
  $('space-selection').textContent=focusText?text('تتبع: ','Following: ')+text(focusText.a,focusText.e):text('اسحب للدوران · قرّب بعجلة الفأرة أو بإصبعين','Drag to orbit · Scroll or pinch to zoom');
  updateButtons();
}
function init() {
  const stage=$('space-stage');
  renderer=new THREE.WebGLRenderer({antialias:false,alpha:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(0x030812);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label',text('مشهد فضائي ثلاثي الأبعاد؛ استخدم أزرار التكبير وإعادة العرض أو اسحب للتدوير','3D space scene; use zoom and reset buttons or drag to orbit'));
  renderer.domElement.tabIndex=0;
  stage.prepend(renderer.domElement);
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(45,1,.1,600);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.enablePan=false;
  controls.addEventListener('change',requestDraw);
  earthTexture=new THREE.TextureLoader().load(earthURL,requestDraw);earthTexture.colorSpace=THREE.SRGBColorSpace;
  earthTexture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  let down=null;
  renderer.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
    const r=renderer.domElement.getBoundingClientRect();
    const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);
    const hit=ray.intersectObjects(picks.map(p=>p.obj),false)[0];
    if(hit){const p=picks.find(p=>p.obj===hit.object);select(p.obj,p.a,p.e);}
  });
  renderer.domElement.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();
    const offset=camera.position.clone().sub(controls.target),s=new THREE.Spherical().setFromVector3(offset);
    if(e.key==='ArrowLeft')s.theta-=.12;if(e.key==='ArrowRight')s.theta+=.12;
    if(e.key==='ArrowUp')s.phi-=.12;if(e.key==='ArrowDown')s.phi+=.12;s.makeSafe();
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));controls.update();requestDraw();
  });
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;stop();$('cosmic-status').textContent=text('توقف العرض ثلاثي الأبعاد مؤقتاً. انتظر استعادة الرسوم أو أعد تحميل الصفحة.','3D rendering paused. Wait for graphics recovery or reload the page.');});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{lost=false;$('cosmic-status').textContent='';requestDraw();});
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(entries=>{inViewport=entries[0].isIntersecting;if(inViewport)requestDraw();else stop();}).observe(stage);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else requestDraw();});
  $('space-play').onclick=()=>{playing=!playing;updateButtons();stop();requestDraw();};
  $('space-reset').onclick=resetCamera;
  function zoom(factor){const offset=camera.position.clone().sub(controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*factor,controls.minDistance,controls.maxDistance));camera.position.copy(controls.target).add(offset);controls.update();requestDraw();}
  $('space-zoom-in').onclick=()=>zoom(.8);$('space-zoom-out').onclick=()=>zoom(1.25);
}
function show(next) {
  if(!specs[next])return;
  active=true;if(!renderer)init();stop();controls.autoRotate=false;step=next;orbitTime=0;randomSeed=426;
  disposeRoot();root=new THREE.Group();scene.add(root);stars();controls.target.set(0,0,0);
  ({earth:earthScene,solar:solarScene,galaxy:galaxyScene,universe:universeScene})[step]();
  stats.builds++;
  const s=specs[step];
  $('cosmic-center-label').textContent=text(s[0],s[1]);
  $('space-subtitle').textContent=text(s[2],s[3]);
  $('cosmic-context').textContent=text(s[4],s[5]);
  $('cosmic-status').textContent='';
  $('space-reset').textContent=text('↺ إعادة العرض','↺ Reset view');
  document.querySelectorAll('#cosmic-scale-selector [data-step]').forEach(btn=>{btn.classList.toggle('active',btn.dataset.step===step);btn.setAttribute('aria-pressed',String(btn.dataset.step===step));});
  updateButtons();resetCamera();resize();requestDraw();
}
window.CalendarSpace={show,updateLanguage,hide(){active=false;stop();},getStats(){return {...stats,active,playing,scheduled:!!frame,geometries:renderer?.info.memory.geometries,textures:renderer?.info.memory.textures,drawCalls:renderer?.info.render.calls,step};}};
