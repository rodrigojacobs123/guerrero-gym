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

const RUIDO = `
float azar(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float ruido(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(i), azar(i + vec2(1.0, 0.0)), f.x),
             mix(azar(i + vec2(0.0, 1.0)), azar(i + vec2(1.0, 1.0)), f.x), f.y);
}
float llamas(vec2 p) {
  return 0.55 * ruido(p) + 0.3 * ruido(p * 2.1 + 7.0) + 0.15 * ruido(p * 4.3 + 19.0);
}`

export const AURA = {
  vertex: `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
${PROYECTAR}
void main() {
  gl_Position = proyectar(aPosition);
  vUV = aUV;
}`,
  fragment: `
${PRECISION}
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uSilueta;
uniform float uTiempo;
uniform float uIntensidad;
uniform float uFuerza;
uniform float uSoloOrilla;
uniform float uMargen;
uniform vec3 uColorAura;
uniform vec3 uColorNucleo;
uniform vec3 uColorBorde;
uniform float uAltura;
uniform float uDensidad;
${RUIDO}
vec3 silueta(vec2 p) {
  return texture(uSilueta, (p + uMargen) / (1.0 + 2.0 * uMargen)).rgb;
}
void main() {
  // El ruido sube con el tiempo; estira hacia arriba el contorno del cuerpo.
  float n = llamas(vec2(vUV.x * 13.0, vUV.y * 9.0 + uTiempo * 1.5));
  float m = llamas(vec2(vUV.x * 6.0 + 40.0, vUV.y * 4.0 + uTiempo * 0.8));
  float vaiven = (m - 0.5) * 0.05;
  float sube = n * 0.055 * uIntensidad;
  // Cuanto más suben las llamas, más pegado queda el contorno: si no, sobre la cabeza parecería otro peinado.
  float contorno = smoothstep(0.08, 0.55, silueta(vUV + vec2(vaiven, sube / (uAltura * uAltura))).r);
  vec3 cerca = silueta(vUV + vec2(vaiven, sube * uAltura));
  float flama = smoothstep(0.62 - 0.45 * uIntensidad, 0.95, cerca.g + (n - 0.35) * 0.75);
  float halo = cerca.b * (0.35 + 0.65 * m) * uIntensidad;
  float luz = contorno * (0.35 + 0.5 * uIntensidad) + flama * uIntensidad + halo * 0.6 * uDensidad;

  // Con dos colores, la capa delantera ilumina solo el contorno: se suma a la trasera, y dorado sobre azul da gris.
  float dosColores = step(0.01, distance(uColorBorde, uColorAura));
  luz = mix(luz, contorno * (0.35 + 0.5 * uIntensidad), uSoloOrilla * dosColores);

  // Delante del cuerpo solo se enciende el contorno: si no, destiñe piel y ropa.
  float dentro = smoothstep(0.55, 0.95, silueta(vUV).r);
  luz *= 1.0 - dentro * uSoloOrilla;

  // Se apaga antes de la orilla, para no mostrar un corte recto.
  vec2 adentro = min(vUV, 1.0 - vUV) + uMargen;
  vec2 orilla = smoothstep(vec2(0.0), vec2(0.07, 0.05), adentro);
  float a = clamp(luz, 0.0, 1.0) * orilla.x * orilla.y * smoothstep(0.0, 0.12, uIntensidad) * uFuerza;
  // Lejos del cuerpo la luz es más débil: ahí se ve el color del borde.
  vec3 base = mix(uColorBorde, uColorAura, smoothstep(0.42, 0.58, luz));
  vec3 color = mix(base, uColorNucleo, clamp(contorno * 0.6 + flama * 0.35, 0.0, 1.0));
  finalColor = vec4(color * a, a);
}`,
}

const VELO = (forma: string) => ({
  vertex: AURA.vertex,
  fragment: `
${PRECISION}
in vec2 vUV;
out vec4 finalColor;
uniform float uTiempo;
uniform float uIntensidad;
uniform vec3 uColorAura;
uniform vec3 uColorNucleo;
uniform vec3 uColorBorde;
${RUIDO}
void main() {
  float lado = abs(vUV.x - 0.5) * 2.0;
${forma}
  finalColor = vec4(color * a, a);
}`,
})

/** Luz que sube por detrás del guerrero. */
export const COLUMNA = VELO(`
  float n = llamas(vec2(vUV.x * 7.0, vUV.y * 5.0 + uTiempo * 0.9));
  float haz = pow(1.0 - smoothstep(0.0, 1.0, lado), 1.4);
  float extremos = smoothstep(0.0, 0.35, vUV.y) * (1.0 - smoothstep(0.9, 1.0, vUV.y));
  float a = haz * (0.3 + 0.7 * n) * extremos * (0.45 + 0.45 * uIntensidad);
  vec3 color = mix(uColorAura, uColorNucleo, haz * n);`)

/** Tela de energía: angosta en la cintura, ancha y deshilachada abajo. */
export const MANTO = VELO(`
  float n = llamas(vec2(vUV.x * 9.0, vUV.y * 3.5 - uTiempo * 0.7));
  float pliegue = 0.5 + 0.5 * sin((vUV.x - 0.5) * (46.0 - 22.0 * vUV.y) + n * 4.0);
  float ancho = mix(0.4, 0.98, pow(vUV.y, 0.45)) + (n - 0.5) * 0.3 * vUV.y;
  float tela = 1.0 - smoothstep(ancho - 0.22, ancho, lado);
  float extremos = smoothstep(0.0, 0.1, vUV.y) * (1.0 - smoothstep(0.62 + 0.3 * n, 1.0, vUV.y));
  float a = tela * (0.35 + 0.4 * pliegue + 0.25 * n) * extremos * (0.5 + 0.5 * uIntensidad);
  vec3 color = mix(uColorAura, uColorNucleo, pliegue * n * 0.7);
  color = mix(color, uColorBorde, smoothstep(ancho - 0.2, ancho, lado) * 0.6);`)
