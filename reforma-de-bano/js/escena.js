// Un baño que se reforma con el scroll. Todo sale de un solo valor, p (0 arriba, 1 final),
// así que al subir la obra se deshace sola.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { createStage, scrollProgress, keys } from './stage.js';

const pista = document.querySelector('.pista');
const lienzo = document.querySelector('#obra');
const textos = [...document.querySelectorAll('.paso')];
const fases = [...document.querySelectorAll('.fases button')];

// Cuándo se lee cada texto: [aparece, entero, entero, desaparece]
const VENTANAS = [[-1, -1, .055, .085], [.105, .135, .26, .285], [.31, .34, .455, .48], [.505, .535, .7, .73], [.8, .84, 2, 3]];
const PARADAS = [0, .2, .42, .62, 1];

// ---------- utilidades ----------
const W = 2.6, D = 2, H = 2.4;                      // metros: ancho, fondo y alto
const X0 = -W / 2, Z0 = -D / 2;
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const tramo = (p, a, b) => lim((p - a) / (b - a));
const sale = t => 1 - (1 - t) ** 3;
const entraC = t => t * t * t;
let semilla = 7;
const azar = (a = 0, b = 1) => { semilla = (semilla * 16807) % 2147483647; return a + (semilla / 2147483647) * (b - a); };
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
const malla = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const caja = (w, h, d, m, x, y, z, r = .012) => malla(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z);
const cil = (r1, r2, h, m, x, y, z, n = 32) => malla(new THREE.CylinderGeometry(r1, r2, h, n), m, x, y, z);
const torno = (pts, m, n = 40) => malla(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), n), m);
const grupo = (...h) => { const g = new THREE.Group(); g.add(...h); return g; };

function rect(w, d, r, C = THREE.Shape) {
  const s = new C(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
// Recipiente hueco: bañera, lavabo o plato de ducha
function cubeta(w, d, h, borde, r, m, fondo = .3) {
  const s = rect(w, d, r); s.holes.push(rect(w - borde * 2, d - borde * 2, Math.max(.01, r - borde * .5), THREE.Path));
  const g = new THREE.ExtrudeGeometry(s, { depth: h - .02, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 3, curveSegments: 14 });
  g.rotateX(-Math.PI / 2); g.translate(0, .01, 0);
  const b = new THREE.ShapeGeometry(rect(w - borde * 2 + .01, d - borde * 2 + .01, r, THREE.Shape), 14); b.rotateX(-Math.PI / 2); b.translate(0, h * fondo, 0);
  return grupo(malla(g, m), malla(b, m));
}
// Tubo con codos redondeados que se dibuja poco a poco
function tubo(puntos, r, m, codo = .05) {
  const P = puntos.map(q => new THREE.Vector3(...q)), c = new THREE.CurvePath(); let a = P[0];
  for (let i = 1; i < P.length; i++) {
    const b = P[i], n = P[i + 1];
    if (!n) { c.add(new THREE.LineCurve3(a, b)); break; }
    const e = Math.min(codo, b.distanceTo(a) / 2, b.distanceTo(n) / 2);
    const u = b.clone().add(a.clone().sub(b).setLength(e)), v = b.clone().add(n.clone().sub(b).setLength(e));
    c.add(new THREE.LineCurve3(a, u)); c.add(new THREE.QuadraticBezierCurve3(u, b, v)); a = v;
  }
  const SEG = 90, RAD = 10, o = malla(new THREE.TubeGeometry(c, SEG, r, RAD), m);
  o.userData.crece = k => { o.visible = k > .001; o.geometry.setDrawRange(0, Math.round(SEG * k) * RAD * 6); };
  return o;
}

function texturaLadrillo() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#a99a8a'; x.fillRect(0, 0, 512, 512);
  const tonos = ['#b5613f', '#a95536', '#c0704c', '#9d4d31', '#b86848'];
  for (let f = 0; f < 8; f++) for (let i = -1; i < 4; i++) {
    x.fillStyle = tonos[Math.floor(azar(0, 5))]; x.fillRect(i * 128 + (f % 2) * 64 + 4, f * 64 + 5, 120, 54);
    x.fillStyle = 'rgba(60,25,10,.16)'; for (let n = 0; n < 9; n++) x.fillRect(i * 128 + (f % 2) * 64 + azar(6, 110), f * 64 + azar(8, 52), azar(3, 10), 3);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function texturaTerrazo() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#ece9df'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 620; i++) { x.fillStyle = ['#b9b2a2', '#8b9a86', '#d3ccbb', '#6f7f70', '#c9a98a'][Math.floor(azar(0, 5))];
    x.beginPath(); x.ellipse(azar(0, 512), azar(0, 512), azar(2, 8), azar(2, 5), azar(0, 3), 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- azulejos ----------
const aux = new THREE.Object3D(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
const N = { fondo: new THREE.Vector3(0, 0, 1), izq: new THREE.Vector3(1, 0, 0), suelo: new THREE.Vector3(0, 1, 0) };
const giro = { fondo: new THREE.Euler(), izq: new THREE.Euler(0, Math.PI / 2, 0), suelo: new THREE.Euler(-Math.PI / 2, 0, 0) };

function rejilla(cara, tw, th, sep, color) {       // casillas de una cara a una distancia del muro
  const lado = cara === 'izq' ? D : W, alto = cara === 'suelo' ? D : H, L = [];
  const nx = Math.round(lado / tw), ny = Math.round(alto / th);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const u = (i + .5) * lado / nx, v = (j + .5) * alto / ny;
    const pos = cara === 'fondo' ? [X0 + u, v, Z0 + sep] : cara === 'izq' ? [X0 + sep, v, Z0 + lado - u] : [X0 + u, sep, Z0 + v];
    L.push({ cara, pos: new THREE.Vector3(...pos), q: new THREE.Quaternion().setFromEuler(giro[cara]), color: color(i, j, nx, ny), i: i / nx, j: j / ny });
  }
  return L;
}
function azulejos(L, tw, th, m, grosor = .012) {
  const o = new THREE.InstancedMesh(new RoundedBoxGeometry(tw - .005, th - .005, grosor, 2, .003), m, L.length);
  L.forEach((z, i) => o.setColorAt(i, new THREE.Color(z.color))); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o;
}
function caen(L) {                                 // cómo cae cada pieza vieja
  for (const z of L) {
    z.d = lim((1 - z.j) * .55 + azar(0, .45));
    const n = N[z.cara], lejos = azar(.15, 1.25);
    z.fin = new THREE.Vector3(lim(z.pos.x + n.x * lejos + azar(-.15, .15), -1.15, 1.2), azar(.035, .11), lim(z.pos.z + n.z * lejos + azar(-.15, .15), -.85, .9));
    z.qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + azar(-.3, .3), azar(-.3, .3), azar(0, 6)));
    z.s = azar();
  }
}
function poseCaida(o, L, k, limpia) {
  o.visible = limpia < 1; if (!o.visible) return;
  L.forEach((z, i) => {
    const t = tramo(k, z.d * .62, z.d * .62 + .38), s = 1 - sale(tramo(limpia, z.s * .6, z.s * .6 + .4));
    aux.position.lerpVectors(z.pos, z.fin, t); aux.position.y = z.pos.y + (z.fin.y - z.pos.y) * t * t;
    aux.quaternion.slerpQuaternions(z.q, z.qf, Math.min(1, t * 1.15)); aux.scale.setScalar(Math.max(s, .0001)); aux.updateMatrix(); o.setMatrixAt(i, aux.matrix);
  }); o.instanceMatrix.needsUpdate = true;
}
function vuelan(L, orden) { for (const z of L) { z.d = lim(orden(z) + azar(-.05, .05)); z.q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(azar(-1.4, 1.4), azar(-1.4, 1.4), azar(-.8, .8))); z.l = azar(.5, 1); } }
function poseVuelo(o, L, k) {
  o.visible = k > 0; if (!o.visible) return;
  L.forEach((z, i) => {
    const t = sale(tramo(k, z.d * .74, z.d * .74 + .26)), f = 1 - t;
    aux.position.copy(z.pos).addScaledVector(N[z.cara], f * z.l); aux.position.y += f * (z.cara === 'suelo' ? .5 : .25);
    aux.quaternion.copy(z.q).multiply(Q0.identity().slerp(z.q0, f)); aux.scale.setScalar(Math.max(Math.min(1, t * 1.6), .0001)); aux.updateMatrix(); o.setMatrixAt(i, aux.matrix);
  }); o.instanceMatrix.needsUpdate = true;
}

// ---------- la habitación ----------
const T = {};                                      // piezas que se mueven
function construir({ scene, renderer }) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMappingExposure = .82;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(renderer), .04).texture; pm.dispose();

  T.sol = new THREE.DirectionalLight('#fff', 2.4); T.sol.position.set(3.2, 5.2, 3.6); T.sol.castShadow = true;
  T.sol.shadow.mapSize.set(2048, 2048); Object.assign(T.sol.shadow.camera, { left: -2.6, right: 2.6, top: 2.8, bottom: -2.4, near: 1, far: 12 });
  T.sol.shadow.bias = -.0004; T.sol.shadow.normalBias = .02; T.sol.shadow.radius = 5;
  T.cielo = new THREE.HemisphereLight('#f4f8ee', '#2c4a34', .6);
  T.espejoLuz = new THREE.PointLight('#fff1d6', 0, 3, 1.6); T.espejoLuz.position.set(X0 + .35, 1.6, .38);
  scene.add(T.sol, T.cielo, T.espejoLuz);

  // Obra: muros y forjado
  const corte = mat('#eef2e8', { roughness: .85 }), lad = texturaLadrillo();
  const ladF = lad.clone(); ladF.repeat.set(W / .96, H / .48); const ladI = lad.clone(); ladI.repeat.set(D / .96, H / .48);
  const g = .12, muroF = new THREE.Mesh(new THREE.BoxGeometry(W, H, g), [corte, corte, corte, corte, mat('#fff', { map: ladF, roughness: .95 }), corte]);
  muroF.position.set(0, H / 2, Z0 - g / 2);
  const muroI = new THREE.Mesh(new THREE.BoxGeometry(g, H, D + g), [mat('#fff', { map: ladI, roughness: .95 }), corte, corte, corte, corte, corte]);
  muroI.position.set(X0 - g / 2, H / 2, -g / 2);
  const losa = new THREE.Mesh(new THREE.BoxGeometry(W + g, .16, D + g), [corte, corte, mat('#a8a59b', { roughness: 1 }), corte, corte, corte]);
  losa.position.set(-g / 2, -.08, -g / 2);
  for (const o of [muroF, muroI, losa]) { o.castShadow = o.receiveShadow = true; scene.add(o); }

  // Antes: azulejo beis con cenefa y suelo marrón
  const viejo = (i, j) => j === 6 ? (i % 2 ? '#8a5a35' : '#c99a5e') : ['#e2cfa6', '#dcc79b', '#e6d5b0', '#d8c294'][(i * 7 + j * 3) % 4];
  T.lv = [...rejilla('fondo', .2, .2, .01, viejo), ...rejilla('izq', .2, .2, .01, viejo)]; caen(T.lv);
  T.av = azulejos(T.lv, .2, .2, mat('#fff', { roughness: .35 }));
  T.lsv = rejilla('suelo', .2, .2, .012, (i, j) => (i + j) % 2 ? '#7a5238' : '#b08a63');
  for (const z of T.lsv) { z.d = 0; z.s = azar(); z.fin = z.pos.clone(); z.fin.y += .02; z.qf = z.q.clone(); }
  T.sv = azulejos(T.lsv, .2, .2, mat('#fff', { roughness: .5 }));
  scene.add(T.av, T.sv);

  const rosa = mat('#e3a9a4', { roughness: .22 }), croma = mat('#c9ccc8', { metalness: 1, roughness: .28 }), marron = mat('#6d452a');
  const inodoro = (m, tapa, alto) => {
    const b = torno([[.001, 0], [.11, 0], [.115, .05], [.1, .16], [.15, .3], [.185, .38], [.185, .4], [.14, .4], [.1, .3], [.001, .24]], m); b.scale.set(1, 1, 1.28); b.position.z = .42;
    const t = malla(new THREE.CylinderGeometry(.188, .188, .028, 40), tapa, 0, .415, .42); t.scale.z = 1.28;
    return grupo(b, t, caja(.38, alto, .17, m, 0, .38 + alto / 2, .1, .03), caja(.24, .4, .3, m, 0, .2, .17, .04), cil(.025, .025, .012, croma, 0, .385 + alto, .1));
  };
  const banera = grupo(cubeta(1.6, .72, .54, .07, .1, rosa, .25), tubo([[-.72, .62, 0], [-.6, .62, 0], [-.6, .57, 0]], .016, croma), cil(.03, .03, .03, croma, -.74, .62, .1), cil(.03, .03, .03, croma, -.74, .62, -.1)); banera.position.set(X0 + .83, .022, Z0 + .39);
  const wcV = inodoro(rosa, mat('#8a5a35', { roughness: .4 }), .4); wcV.position.set(.82, .022, Z0 + .02);
  const lavV = grupo(torno([[.001, 0], [.13, 0], [.1, .08], [.075, .35], [.09, .66], [.001, .66]], rosa), (() => { const c = cubeta(.44, .58, .17, .05, .12, rosa, .3); c.position.y = .64; return c; })(), tubo([[-.17, .8, 0], [-.17, .93, 0], [-.05, .93, 0], [-.05, .89, 0]], .014, croma)); lavV.position.set(X0 + .27, .022, .38);
  const espV = grupo(caja(.04, .62, .5, marron, 0, 0, 0), caja(.01, .54, .42, mat('#aab4ae', { metalness: .9, roughness: .25 }), .02, 0, 0), malla(new THREE.SphereGeometry(.055, 24, 16), mat('#ffe2a6', { emissive: '#ffb84d', emissiveIntensity: .9 }), .06, .42, 0)); espV.position.set(X0 + .04, 1.5, .38);
  T.viejos = [[banera, .115, .17], [wcV, .095, .15], [lavV, .085, .14], [espV, .1, .15]];
  scene.add(banera, wcV, lavV, espV);

  // Instalaciones
  const fria = mat('#2f7fd6', { roughness: .4 }), cal = mat('#d8402f', { roughness: .4 }), des = mat('#9aa39c', { roughness: .5 }), corr = mat('#23272a', { roughness: .7 }), caj = mat('#f0b52e', { roughness: .5 });
  const zf = Z0 + .024, xi = X0 + .024;
  T.tubos = [
    tubo([[1.25, .3, zf], [-.58, .3, zf], [-.58, 1.12, zf]], .016, fria), tubo([[1.25, .4, zf], [-.72, .4, zf], [-.72, 1.12, zf]], .016, cal),
    tubo([[-.65, 1.16, zf], [-.65, 2.1, zf]], .016, fria), tubo([[1.1, .3, zf], [1.1, .62, zf]], .016, fria),
    tubo([[xi, .3, Z0 + .03], [xi, .3, .46], [xi, .72, .46]], .016, fria), tubo([[xi, .4, Z0 + .03], [xi, .4, .3], [xi, .72, .3]], .016, cal),
    tubo([[-.65, .033, -.6], [-.65, .033, -.1], [.82, .033, -.1], [.82, .033, -.75]], .03, des, .1), tubo([[xi, .55, .38], [xi, .033, .38], [-.65, .033, .38], [-.65, .033, -.1]], .022, des, .08),
    tubo([[.35, 2.36, zf], [.35, 1.2, zf]], .013, corr), tubo([[1.25, 2.25, zf], [-1.27, 2.25, zf]], .013, corr),
    tubo([[xi, 2.25, Z0 + .03], [xi, 2.25, .38], [xi, 1.55, .38]], .013, corr), tubo([[xi, 2.25, .38], [xi, 2.25, .86], [xi, 1.12, .86]], .013, corr),
  ];
  T.cajas = [caja(.16, .1, .036, caj, -.65, 1.14, zf - .004), caja(.09, .09, .036, caj, .35, 1.15, zf - .004), caja(.12, .12, .036, caj, .35, 2.25, zf - .004), caja(.036, .09, .09, caj, xi - .004, 1.08, .86), caja(.036, .12, .12, caj, xi - .004, 2.25, .38), caja(.036, .1, .28, caj, xi - .004, .74, .38)];
  scene.add(...T.tubos, ...T.cajas);

  // Enfoscado y solera
  const cem = mat('#bdbab0', { roughness: 1 });
  T.enf = [new THREE.Mesh(new THREE.BoxGeometry(W, 1, .045).translate(0, .5, 0), cem), new THREE.Mesh(new THREE.BoxGeometry(.045, 1, D).translate(0, .5, 0), cem)];
  T.enf[0].position.set(0, 0, Z0 + .0225); T.enf[1].position.set(X0 + .0225, 0, 0);
  T.sol2 = new THREE.Mesh(new THREE.BoxGeometry(W, .066, D).translate(0, .033, 0), cem);
  for (const o of [...T.enf, T.sol2]) { o.receiveShadow = true; o.castShadow = true; scene.add(o); }

  // Azulejo y suelo nuevos
  const verdes = ['#3f8f4e', '#38844a', '#4a9c57', '#317841', '#438a45'];
  T.l1 = rejilla('fondo', .1, .3, .051, () => verdes[Math.floor(azar(0, 5))]); vuelan(T.l1, z => z.j * .72 + z.i * .28);
  T.a1 = azulejos(T.l1, .1, .3, new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .28, clearcoat: .5, clearcoatRoughness: .2 }));
  T.l2 = rejilla('izq', .4, .6, .051, () => ['#f4f5ef', '#eff1ea', '#f7f8f3'][Math.floor(azar(0, 3))]); vuelan(T.l2, z => z.j * .72 + (1 - z.i) * .28);
  T.a2 = azulejos(T.l2, .4, .6, mat('#fff', { roughness: .4 }));
  T.l3 = rejilla('suelo', .52, .5, .074, () => ['#fff', '#f6f5f0', '#fbfaf6'][Math.floor(azar(0, 3))]); vuelan(T.l3, z => z.j * .5 + z.i * .5);
  T.a3 = azulejos(T.l3, .52, .5, mat('#fff', { map: texturaTerrazo(), roughness: .45 }), .016);
  scene.add(T.a1, T.a2, T.a3);

  // Después
  const S = .083, blanco = mat('#fbfbf8', { roughness: .18 }), negro = mat('#1b1f1c', { roughness: .35, metalness: .6 }), roble = mat('#b98350', { roughness: .55 }), hoja = mat('#78b82a', { roughness: .9 });
  const pared = X0 + .06, fondo = Z0 + .06;
  const plato = cubeta(1.5, .74, .05, .035, .03, blanco, .45); plato.add(caja(.5, .008, .06, negro, 0, .027, -.24, .003)); plato.position.set(pared + .755, S, fondo + .375);
  const ducha = grupo(tubo([[0, 1.05, .05], [0, 2.12, .05], [0, 2.12, .36]], .013, negro), cil(.13, .13, .014, negro, 0, 2.1, .36), caja(.26, .045, .06, negro, 0, 1.08, .045), tubo([[.1, 1.08, .06], [.17, .75, .1], [.12, .72, .1], [.04, 1.35, .09]], .008, negro, .12), caja(.035, .16, .03, negro, .03, 1.42, .09)); ducha.position.set(-.65, 0, fondo);
  const cristal = new THREE.MeshPhysicalMaterial({ color: '#dff2e6', transparent: true, opacity: .2, roughness: .04, depthWrite: false });
  const vid = malla(new THREE.BoxGeometry(.92, 1.95, .01), cristal, 0, .975, 0); vid.castShadow = false;
  const toalla = grupo(caja(.3, .5, .02, hoja, 0, 1.02, .062, .01), cil(.03, .03, .3, hoja, 0, 1.27, .045)); toalla.children[1].rotation.z = Math.PI / 2;
  const barra = cil(.009, .009, .5, negro, 0, 1.27, .045); barra.rotation.z = Math.PI / 2;
  const mampara = grupo(vid, caja(.02, 1.97, .025, negro, -.46, .985, 0, .004), caja(.94, .02, .025, negro, 0, 1.96, 0, .004), barra, toalla); mampara.position.set(pared + .47, S + .05, fondo + .735);
  const wcN = inodoro(blanco, blanco, .42); wcN.position.set(.82, S, fondo);
  const senoB = cubeta(.36, .46, .13, .022, .16, blanco, .2); senoB.position.y = .27;
  const mueble = grupo(caja(.46, .46, .86, roble, 0, 0, 0, .01), caja(.48, .03, .88, blanco, 0, .245, 0, .006), caja(.006, .012, .8, negro, .231, .03, 0, .002), senoB, tubo([[-.2, .26, 0], [-.2, .52, 0], [-.06, .52, 0], [-.06, .47, 0]], .013, negro)); mueble.position.set(pared + .235, .62, .38);
  T.halo = mat('#fff3dc', { emissive: '#ffe2b0', emissiveIntensity: 0 });
  const luna = cil(.34, .34, .02, mat('#d7e2dc', { metalness: 1, roughness: .06 }), .03, 0, 0, 64); luna.rotation.z = Math.PI / 2;
  const aro = malla(new THREE.TorusGeometry(.35, .014, 12, 80), T.halo, .025, 0, 0); aro.rotation.y = Math.PI / 2;
  const espejo = grupo(luna, aro); espejo.position.set(pared, 1.6, .38);
  const maceta = torno([[.001, 0], [.09, 0], [.12, .22], [.105, .22], [.1, .18], [.001, .18]], mat('#f1f5ec', { roughness: .8 }));
  const planta = grupo(maceta); const hm = mat('#4f9a3a', { roughness: .6, side: THREE.DoubleSide });
  for (let i = 0; i < 15; i++) { const h = malla(new THREE.SphereGeometry(1, 14, 8), hm); const L = azar(.16, .27); h.scale.set(.034, L, .008); const e = grupo(h); h.position.y = L; e.position.y = .17; e.rotation.set(azar(.12, .75), i * 2.4, 0, 'YXZ'); planta.add(e); }
  planta.position.set(1.08, S, .72);
  const alfombra = caja(.8, .018, .46, mat('#dfe8d3', { roughness: 1 }), -.42, S + .01, .02, .008);
  T.nuevos = [[plato, .735, .775], [ducha, .755, .795], [wcN, .765, .81], [mueble, .775, .82], [espejo, .795, .84], [mampara, .81, .855], [alfombra, .845, .885], [planta, .855, .9]];
  scene.add(...T.nuevos.map(n => n[0]));

  // Lo que hay en una obra
  const alum = mat('#c3c8c4', { metalness: .8, roughness: .4 });
  const pata = x => { const a = caja(.03, 1.5, .05, alum, x, .75, 0), b = caja(.03, 1.46, .03, alum, x, .73, -.42); a.rotation.x = -.14; b.rotation.x = .14; a.position.z = .1; b.position.z = -.31; return [a, b]; };
  const escalera = grupo(...pata(-.2), ...pata(.2), ...[.25, .52, .79, 1.06, 1.33].map(y => caja(.4, .025, .08, alum, 0, y, .205 - y * .141))); escalera.position.set(.5, .01, .35); escalera.rotation.y = .5;
  const saco = (x, y, z, r) => { const s = caja(.46, .13, .3, mat('#d8cfb9', { roughness: 1 }), x, y, z, .06); s.rotation.y = r; const f = caja(.24, .004, .16, mat('#1c5230'), 0, .065, 0, .002); s.add(f); return s; };
  const sacos = grupo(saco(0, .07, 0, .1), saco(.03, .2, .01, -.08), saco(-.02, .33, 0, .2)); sacos.position.set(.95, .01, .55);
  const cubo = grupo(torno([[.001, 0], [.1, 0], [.14, .26], [.13, .26], [.12, .2], [.001, .2]], mat('#2a2f2c', { roughness: .8 }))); cubo.position.set(.45, .07, .72);
  const pila = grupo(...[0, 1, 2, 3, 4, 5].map(i => caja(.3, .022, .3, mat(verdes[i % 5], { roughness: .3 }), azar(-.01, .01), .012 + i * .024, azar(-.01, .01), .003))); pila.position.set(0, .07, .66); pila.rotation.y = .3;
  T.obra = [[escalera, .285, .32, .47, .5], [sacos, .3, .335, .635, .665], [cubo, .5, .53, .645, .675], [pila, .515, .545, .64, .67]];
  scene.add(escalera, sacos, cubo, pila);
  scene.traverse(o => { for (const m of [o.material].flat()) if (m) m.envMapIntensity = m.metalness > .5 ? .9 : .42; });
}

function posar(p) {
  const demo = tramo(p, .12, .245), limpia = tramo(p, .25, .3);
  poseCaida(T.av, T.lv, demo, limpia); poseCaida(T.sv, T.lsv, 0, limpia);
  for (const [o, a, b] of T.viejos) { const t = tramo(p, a, b); o.position.y0 ??= o.position.y; o.position.y = o.position.y0 + entraC(t) * 4; o.rotation.z = entraC(t) * .25; o.visible = t < 1; }
  T.tubos.forEach((t, i) => t.userData.crece(tramo(p, .3 + i * .008, .37 + i * .008)));
  T.cajas.forEach((c, i) => { const t = sale(tramo(p, .36 + i * .01, .385 + i * .01)); c.visible = t > 0; c.scale.setScalar(Math.max(t, .001)); });
  T.enf.forEach((e, i) => { const t = tramo(p, .475 + i * .012, .535 + i * .012); e.visible = t > 0; e.scale.y = Math.max(t * H, .001); });
  const so = tramo(p, .5, .54); T.sol2.visible = so > 0; T.sol2.scale.set(1, 1, Math.max(so, .001)); T.sol2.position.z = -D / 2 * (1 - so);
  poseVuelo(T.a1, T.l1, tramo(p, .53, .655)); poseVuelo(T.a2, T.l2, tramo(p, .55, .665)); poseVuelo(T.a3, T.l3, tramo(p, .665, .735));
  for (const [o, a, b] of T.nuevos) { const t = tramo(p, a, b); o.position.y0 ??= o.position.y; o.position.y = o.position.y0 + (1 - sale(t)) * 3.4; o.visible = t > 0; }
  for (const [o, a, b, c, d] of T.obra) { const t = tramo(p, a, b), u = tramo(p, c, d); o.position.y0 ??= o.position.y; o.position.y = o.position.y0 + (1 - sale(t)) * 3.6 + entraC(u) * 4; o.visible = t > 0 && u < 1; }
  const luz = tramo(p, .88, .95), dia = tramo(p, .6, .9);
  T.halo.emissiveIntensity = luz * 2.2; T.espejoLuz.intensity = luz * 1.1;
  T.sol.intensity = 2 + dia * .7; T.sol.color.set('#ffe1b4').lerp(new THREE.Color('#fffaf0'), dia);
}

const objetivo = new THREE.Vector3(), esf = new THREE.Spherical();
let vertical = false, dist = 9, previo = -1;
const avance = scrollProgress(pista, 7);

function encuadre({ width, height, camera }) {
  vertical = width < height;                       // igual que orientation:portrait en el CSS
  const k = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  if (vertical) {                                  // la maqueta ocupa el hueco entre la cabecera y el texto más alto
    const arriba = 10, abajo = Math.min(...textos.map(t => t.offsetTop)) - 6, hueco = Math.max(150, abajo - arriba);
    dist = Math.max(3.95 / (k * hueco / height), 3.75 / (k * camera.aspect * .98));
    camera.setViewOffset(width, height, 0, height / 2 - (arriba + hueco / 2), width, height);
  } else {
    dist = Math.max(3.6 / (k * (height < 620 ? .64 : .75)), 3.8 / (k * camera.aspect * .56));
    camera.setViewOffset(width, height, -width * .2, height * .058, width, height);
  }
}
function rotulos(p) {
  textos.forEach((el, i) => {
    const [a, b, c, d] = VENTANAS[i], o = Math.min(tramo(p, a, b), 1 - tramo(p, c, d));
    el.style.opacity = o; el.style.transform = `translateY(${(p < b ? 1 - tramo(p, a, b) : -tramo(p, c, d)) * 22}px)`; el.style.visibility = o < .02 ? 'hidden' : 'visible';
  });
  const act = p < .095 ? 0 : p < .295 ? 1 : p < .49 ? 2 : p < .735 ? 3 : 4;
  fases.forEach((b, i) => { b.toggleAttribute('data-hecha', i < act); i === act ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
}

fases.forEach((b, i) => b.addEventListener('click', () => scrollTo({ top: pista.offsetTop + PARADAS[i] * (pista.offsetHeight - innerHeight), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })));

const escenario = await createStage(THREE, {
  canvas: lienzo, fov: 26, maxRatio: 2, setup: construir, resize: encuadre,
  frame({ dt, pointer, reduced, camera, renderer }) {
    const p = avance.update(dt, reduced);
    if (Math.abs(p - previo) > 1e-5) { previo = p; posar(p); rotulos(p); renderer.shadowMap.needsUpdate = true; }
    const zoom = keys(p, [[0, 1], [.2, 1], [.38, .93], [.6, .93], [.76, 1], [1, .95]]);
    const az = keys(p, [[0, 40], [.2, 44], [.38, 36], [.6, 46], [.8, 40], [1, 37]]), el = keys(p, [[0, 24], [.2, 27], [.38, 20], [.6, 24], [1, 21]]);
    esf.set(dist * zoom, THREE.MathUtils.degToRad(90 - el + pointer.y * 1.5), THREE.MathUtils.degToRad(az + pointer.x * 3));
    objetivo.set(-.03, 1.06, -.05); camera.position.setFromSpherical(esf).add(objetivo); camera.lookAt(objetivo);
  },
});
if (escenario) {
  addEventListener('scroll', escenario.redraw, { passive: true });
  document.fonts.ready.then(() => { encuadre(escenario); escenario.redraw(); });
}
