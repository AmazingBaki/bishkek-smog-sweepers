import * as THREE from 'three';

// ===== ВЫСОТНЫЙ ТУМАН =====
// Смог лежит у земли (температурная инверсия): верхние этажи и трубы выглядывают из дымки.
// Патчим общий чанк, чтобы туман одинаково считался у всех материалов сцены.
THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vFogView;
  varying float vFogHeight;
#endif`;
THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogView = mvPosition.xyz; // длину считаем в пикселе: на огромных полигонах она нелинейна
  vFogHeight = dot( vec3( viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2] ), mvPosition.xyz ) + cameraPosition.y;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFogView;
  varying float vFogHeight;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  float vFogDepth = length( vFogView );
  #ifdef FOG_EXP2
    float fogThin = mix( 1.0, 0.5, smoothstep( 4.0, 70.0, vFogHeight ) );
    float fogD = fogDensity * fogThin * vFogDepth;
    float fogFactor = 1.0 - exp( - fogD * fogD );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;

// ===== НЕБО: градиент, солнце/луна, облака =====
export function createSky() {
  const uniforms = {
    topColor: { value: new THREE.Color() },
    bottomColor: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    uClean: { value: 0 },
    uNight: { value: 0 },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float uClean;
      uniform float uNight;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        // У горизонта небо совпадает с цветом тумана, поэтому дальние дома растворяются без шва
        vec3 col = mix(bottomColor, topColor, smoothstep(0.02, 0.62, h));

        float s = max(dot(d, normalize(sunDir)), 0.0);
        // В смоге солнце — тусклый диск с широким гало, в чистом небе — яркая точка
        float halo = mix(pow(s, 10.0) * 0.30, pow(s, 90.0) * 0.55 + pow(s, 7.0) * 0.12, uClean);
        col += sunColor * halo * (1.0 - uNight * 0.75);

        if (d.y > 0.015) {
          vec2 uv = d.xz / (d.y + 0.16) * 1.15 + vec2(uTime * 0.004, 0.0);
          float c = smoothstep(0.50, 0.80, fbm(uv * vec2(0.9, 1.5)));
          c *= smoothstep(0.03, 0.24, d.y) * (0.10 + 0.55 * uClean) * (1.0 - uNight * 0.75);
          vec3 cloudCol = mix(bottomColor * 1.1, vec3(1.0) * (0.75 + 0.25 * s), 0.35 + 0.4 * uClean);
          col = mix(col, cloudCol, c);
        }

        float disc = smoothstep(0.99930, 0.99955, s);
        col = mix(col, sunColor * mix(1.35, 7.0, uClean) * mix(1.0, 0.35, uNight), disc);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(760, 32, 20), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// ===== КАРТА ОКРУЖЕНИЯ =====
// Без неё металл и стекло в PBR отражают пустоту и выглядят чёрными.
export function createEnvironment(renderer) {
  const envScene = new THREE.Scene();
  envScene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `
          varying vec3 vDir;
          void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            vec3 sky = mix(vec3(0.86, 0.91, 0.96), vec3(0.34, 0.55, 0.86), smoothstep(0.0, 0.7, d.y));
            vec3 ground = vec3(0.50, 0.50, 0.52);
            vec3 col = mix(ground, sky, smoothstep(-0.06, 0.04, d.y));
            // Мягкий «софтбокс» солнца даёт живой блик на металле
            col += vec3(1.0, 0.88, 0.68) * 5.0 * smoothstep(0.93, 0.99, dot(d, normalize(vec3(0.7, 0.55, 0.3))));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    )
  );
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(envScene, 0.02).texture;
  pmrem.dispose();
  return tex;
}
