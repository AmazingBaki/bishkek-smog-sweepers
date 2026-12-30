import * as THREE from 'three';

// 2. Процедурные PBR-текстуры карбона и металлических царапин для кузова «Тазалык-3000»
export function createCarbonScratchPBR() {
  const S = 256;
  const diffC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  diffC.width = roughC.width = bumpC.width = S;
  diffC.height = roughC.height = bumpC.height = S;

  const dctx = diffC.getContext('2d');
  const rctx = roughC.getContext('2d');
  const bctx = bumpC.getContext('2d');

  // Карбоновое плетение 2x2 (тёмно-графитовый)
  dctx.fillStyle = '#181c24';
  dctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#555555';
  rctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, S, S);

  const cell = 8;
  for (let y = 0; y < S; y += cell) {
    for (let x = 0; x < S; x += cell) {
      const diag = ((x / cell + y / cell) % 2) === 0;
      dctx.fillStyle = diag ? '#252b36' : '#141820';
      dctx.fillRect(x, y, cell - 1, cell - 1);
      rctx.fillStyle = diag ? '#383838' : '#727272';
      rctx.fillRect(x, y, cell - 1, cell - 1);
      bctx.fillStyle = diag ? '#b8b8b8' : '#404040';
      bctx.fillRect(x, y, cell - 1, cell - 1);
    }
  }

  // Рабочие царапины и потёртости до металла на кузове!
  for (let s = 0; s < 55; s++) {
    const x1 = Math.random() * S;
    const y1 = Math.random() * S;
    const len = 10 + Math.random() * 38;
    const ang = (Math.random() - 0.5) * 0.7;
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;

    dctx.strokeStyle = 'rgba(205, 215, 230, 0.36)';
    dctx.lineWidth = 0.9 + Math.random() * 0.9;
    dctx.beginPath();
    dctx.moveTo(x1, y1);
    dctx.lineTo(x2, y2);
    dctx.stroke();

    rctx.strokeStyle = 'rgba(220, 220, 220, 0.75)';
    rctx.lineWidth = 1.2;
    rctx.beginPath();
    rctx.moveTo(x1, y1);
    rctx.lineTo(x2, y2);
    rctx.stroke();

    bctx.strokeStyle = 'rgba(20, 20, 20, 0.9)';
    bctx.lineWidth = 1.2;
    bctx.beginPath();
    bctx.moveTo(x1, y1);
    bctx.lineTo(x2, y2);
    bctx.stroke();
  }

  const wrap = (canvas, isColor = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: wrap(diffC, true),
    roughnessMap: wrap(roughC, false),
    bumpMap: wrap(bumpC, false),
  };
}

// 3. Шейдер объёмного света (Volumetric Light Cone) — лучи фонарей и фар видны в дожде/снеге!
export function createVolumetricBeamMaterial(colorHex = 0xffd58a, opacity = 0.22) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // Плавное затухание к низу и мягкие края луча (Fresnel)
        float fresnel = pow(abs(dot(vNormalView, vViewDir)), 1.65);
        float verticalFade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        float shimmer = 0.9 + 0.1 * sin(vUv.y * 28.0 - uTime * 5.0 + vUv.x * 12.0);
        float alpha = fresnel * verticalFade * uOpacity * shimmer;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
