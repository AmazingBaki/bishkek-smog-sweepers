// Цветокоррекция работает ПОСЛЕ тонмаппинга, уже в экранном цвете 0..1.
// Раньше контраст вычитался из линейного HDR, и все тени проваливались в чистый чёрный.
export const CinematicColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 0.22 },
    uSaturation: { value: 1.12 },
    uVignette: { value: 0.2 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = clamp(tex.rgb, 0.0, 1.0);

      // S-кривая с закреплёнными концами: чёрное и белое не обрезаются
      col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);

      // Прохладные тени, тёплый свет
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(vec3(0.95, 0.99, 1.07), vec3(1.03, 1.005, 0.965), smoothstep(0.1, 0.8, luma));
      col = mix(vec3(luma), col, uSaturation);

      vec2 c = vUv - 0.5;
      col *= 1.0 - smoothstep(0.18, 0.6, dot(c, c)) * uVignette * 2.0;

      // Дизеринг убирает полосы на градиентах неба и тумана
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(col + (n - 0.5) / 255.0, tex.a);
    }
  `,
};
