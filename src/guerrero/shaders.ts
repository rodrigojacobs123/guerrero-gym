// highp: con la precisión por omisión del iPhone, una imagen de 1536 px tiembla al deformarse.
const PRECISION = 'precision highp float;'

/** Movimiento de respirar, compartido para que cuerpo y pelo vayan juntos. */
const RESPIRAR = `
uniform float uRespiro;
vec2 respirar(vec2 p) {
  float pecho = smoothstep(0.17, 0.27, p.y) * (1.0 - smoothstep(0.32, 0.48, p.y));
  float alto = 1.0 - smoothstep(0.25, 0.50, p.y);
  return p + vec2((p.x - 0.5) * 0.022 * pecho, -0.0035 * alto) * uRespiro;
}`

const PROYECTAR = `
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
vec4 proyectar(vec2 p) {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  return vec4((mvp * vec3(p, 1.0)).xy, 0.0, 1.0);
}`

export const CUERPO = {
  vertex: `
in vec2 aPosition;
in vec2 aUV;
in vec2 aUVMusculoso;
in float aMezcla;
out vec2 vDelgado;
out vec2 vMusculoso;
out float vMezcla;
${PROYECTAR}
${RESPIRAR}
void main() {
  gl_Position = proyectar(respirar(aPosition));
  vDelgado = aUV;
  vMusculoso = aUVMusculoso;
  vMezcla = aMezcla;
}`,
  fragment: `
${PRECISION}
in vec2 vDelgado;
in vec2 vMusculoso;
in float vMezcla;
out vec4 finalColor;
uniform sampler2D uDelgado;
uniform sampler2D uMusculoso;
uniform sampler2D uOjos;
uniform float uParpadeo;
uniform vec4 uColor;
void main() {
  vec4 cuerpo = mix(texture(uDelgado, vDelgado), texture(uMusculoso, vMusculoso), vMezcla);
  vec4 parpado = texture(uOjos, vDelgado) * uParpadeo;
  finalColor = (parpado + cuerpo * (1.0 - parpado.a)) * uColor;
}`,
}

export const PELO = {
  vertex: `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform float uTiempo;
uniform float uViento;
uniform vec4 uCabeza;
${PROYECTAR}
${RESPIRAR}
void main() {
  vec2 centro = vec2((uCabeza.x + uCabeza.z) * 0.5, mix(uCabeza.y, uCabeza.w, 0.55));
  vec2 radio = vec2(uCabeza.z - uCabeza.x, uCabeza.w - uCabeza.y) * 0.5;
  // 0 en la raíz, 1 en las puntas.
  float punta = smoothstep(0.75, 1.35, length((aPosition - centro) / radio));
  float onda = sin(uTiempo * 1.7 + aPosition.y * 38.0) + 0.5 * sin(uTiempo * 2.9 + aPosition.x * 55.0);
  vec2 p = respirar(aPosition) + vec2(0.0042, -0.0016) * onda * punta * uViento;
  gl_Position = proyectar(p);
  vUV = aUV;
}`,
  fragment: `
${PRECISION}
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uPelo;
uniform vec4 uColor;
void main() {
  finalColor = texture(uPelo, vUV) * uColor;
}`,
}
