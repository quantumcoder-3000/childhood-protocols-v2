import * as THREE from 'three';

const cache = {};
const loader = new THREE.TextureLoader();

function loadPolyHaven(path, rx = 1, ry = 1, isColor = true) {
  const tex = loader.load(path);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function loadAlphaKeyedBush(path) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const greenExcess = g - Math.max(r, b);
      // Key out dark background (#141414) while preserving lush green leaves & stems
      if (maxC < 26 || (maxC < 42 && greenExcess < 6)) {
        d[i + 3] = 0;
      } else if (maxC < 56 && greenExcess < 10) {
        d[i + 3] = Math.floor(((maxC - 26) / 30) * 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    tex.needsUpdate = true;
  };
  img.src = path;
  return tex;
}

function makeCanvas(w, h, drawFn, repeatX = 1, repeatY = 1, isColor = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function getTextures() {
  if (cache.ready) return cache;

  // --- Genuine Poly Haven CC0 1K PBR Diffuse + Normal Maps ---
  cache.wood = loadPolyHaven('/textures/wood_diff.jpg', 2, 2, true);
  cache.woodNormal = loadPolyHaven('/textures/wood_nor.jpg', 2, 2, false);
  cache.brick = loadPolyHaven('/textures/brick_diff.jpg', 2, 2, true);
  cache.brickNormal = loadPolyHaven('/textures/brick_nor.jpg', 2, 2, false);
  cache.stucco = loadPolyHaven('/textures/plaster_diff.jpg', 2, 2, true);
  cache.stuccoNormal = loadPolyHaven('/textures/plaster_nor.jpg', 2, 2, false);
  cache.rock = loadPolyHaven('/textures/rock_diff.jpg', 2, 2, true);
  cache.rockNormal = loadPolyHaven('/textures/rock_nor.jpg', 2, 2, false);
  cache.roof = loadPolyHaven('/textures/roof_diff.jpg', 3, 3, true);
  cache.roofNormal = loadPolyHaven('/textures/roof_nor.jpg', 3, 3, false);

  cache.bark = loadPolyHaven('/textures/bark_diff.jpg', 2, 3, true);
  cache.barkNormal = loadPolyHaven('/textures/bark_nor.jpg', 2, 3, false);

  cache.cobble = loadPolyHaven('/textures/cobble_diff.jpg', 3, 34, true);
  cache.cobbleNormal = loadPolyHaven('/textures/cobble_nor.jpg', 3, 34, false);

  cache.forestGround = loadPolyHaven('/textures/ground_diff.jpg', 40, 40, true);
  cache.forestGroundNormal = loadPolyHaven('/textures/ground_nor.jpg', 40, 40, false);

  cache.grassTerrain = loadPolyHaven('/textures/grass_diff.jpg', 44, 44, true);
  cache.grassTerrainNormal = loadPolyHaven('/textures/grass_nor.jpg', 44, 44, false);

  // Outer 12km terrain repeat
  cache.grassTerrainFar = loadPolyHaven('/textures/grass_diff.jpg', 280, 280, true);
  cache.grassTerrainFarNormal = loadPolyHaven('/textures/grass_nor.jpg', 280, 280, false);

  // Realistic Bush Cutout from user screenshot (/textures/bush_cutout.png)
  cache.bushCutout = loadAlphaKeyedBush('/textures/bush_cutout.png');

  // 3D CRT Monitor Windows XP Prototype Wallpaper Texture
  cache.xpScreen = makeCanvas(512, 384, (ctx, w, h) => {
    // Bliss sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, '#245edb');
    sky.addColorStop(1, '#84c5ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // Rolling green hills
    const hill = ctx.createLinearGradient(0, h * 0.5, 0, h);
    hill.addColorStop(0, '#62b32f');
    hill.addColorStop(1, '#2f6b18');
    ctx.fillStyle = hill;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.quadraticCurveTo(w * 0.3, h * 0.44, w * 0.65, h * 0.60);
    ctx.quadraticCurveTo(w * 0.85, h * 0.68, w, h * 0.56);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // Desktop Icons
    const icons = [['Telemetry', 22], ['My PC', 82], ['Blueprints', 142]];
    for (const [label, iy] of icons) {
      ctx.fillStyle = '#fff5a8';
      ctx.fillRect(18, iy, 28, 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px Tahoma, sans-serif';
      ctx.fillText(label, 14, iy + 42);
    }
    // XP Luna Blue Taskbar + Green Start Button
    ctx.fillStyle = '#245edb';
    ctx.fillRect(0, h - 30, w, 30);
    ctx.fillStyle = '#3c9e38';
    ctx.fillRect(0, h - 30, 84, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Tahoma, sans-serif';
    ctx.fillText('start', 22, h - 10);
    ctx.font = '11px Tahoma, sans-serif';
    ctx.fillText('XP LAB', w - 54, h - 10);
  }, 1, 1);

  // --- Procedural Complementary PBR Maps ---
  cache.stucco = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#ded4c2';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(110,92,68,0.08)' : 'rgba(255,250,240,0.12)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
    const grad = ctx.createLinearGradient(0, h * 0.72, 0, h);
    grad.addColorStop(0, 'rgba(65, 52, 34, 0)');
    grad.addColorStop(1, 'rgba(65, 52, 34, 0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  }, 1, 1);

  cache.pineNeedles = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1f4019';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const l = 6 + Math.random() * 11;
      const ang = (Math.random() - 0.5) * 1.4;
      ctx.strokeStyle = i % 3 === 0 ? '#2e5c22' : i % 3 === 1 ? '#173312' : '#40702b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l);
      ctx.stroke();
    }
  }, 2, 2);

  cache.moon = makeCanvas(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d6d4ce';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(130, 128, 125, 0.35)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 18 + Math.random() * 45, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 90; i++) {
      const cx = Math.random() * w;
      const cy = Math.random() * h;
      const r = 3 + Math.random() * 14;
      ctx.fillStyle = 'rgba(95,95,95,0.45)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245,245,240,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }, 1, 1);

  cache.windowPane = makeCanvas(256, 256, (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#4f6d82');
    grd.addColorStop(0.55, '#2b3f4f');
    grd.addColorStop(1, '#1e2830');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(235, 195, 130, 0.25)';
    ctx.fillRect(14, 14, 52, h - 28);
    ctx.fillRect(w - 66, 14, 52, h - 28);
    ctx.fillStyle = '#3b2b1d';
    ctx.fillRect(w / 2 - 7, 0, 14, h);
    ctx.fillRect(0, h / 2 - 7, w, 14);
  }, 1, 1);

  cache.fabricBump = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const v = ((x + y) % 8 === 0) ? 165 : 95;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }, 8, 8, false);

  cache.skinBump = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#868686';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3600; i++) {
      const v = 108 + Math.floor(Math.random() * 44);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
  }, 4, 4, false);

  cache.concreteBump = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) {
      const v = 80 + Math.floor(Math.random() * 100);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 4);
    }
  }, 3, 3, false);

  cache.ready = true;
  return cache;
}

export function makeSignTexture(title, subtitle = '', bg = '#2b2118', fg = '#f2dfb3') {
  return makeCanvas(512, 160, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a88754';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = fg;
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, subtitle ? 76 : 92);
    if (subtitle) {
      ctx.font = '20px Consolas, monospace';
      ctx.fillStyle = '#d4b882';
      ctx.fillText(subtitle, w / 2, 118);
    }
  }, 1, 1);
}
