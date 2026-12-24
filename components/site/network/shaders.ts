import { NODE_COUNT, TABLE_HEIGHT, TABLE_WIDTH } from "./draft";
import { LETTER_DEPTH, LETTER_SPAN, PASS_SECONDS, RESPONSE, SPEED } from "./signal";

// Nuanceurs du réseau (WebGL 2). La carte graphique calcule tout : place de
// chaque neurone, passage d'une formation à l'autre, signal, pointeur. Aucune
// image : l'éclairage de studio est calculé, puis réfléchi par les sphères.

const glsl = (value: number) => value.toFixed(4);

/** Place d'un neurone à l'écran : commune aux neurones, aux liaisons et aux impulsions. */
const CELL = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2DArray uTable;
uniform mat4 uProjection;
uniform mat3 uRotation;
uniform vec2 uShift;
uniform float uUnit;
uniform vec2 uTwist;
uniform float uTime;
uniform float uSignal;
uniform float uWander;
uniform ivec2 uPair;
uniform float uMix;
uniform ivec2 uOldPair;
uniform float uOldMix;
uniform float uArrive;
uniform vec3 uPointer;
uniform float uLive;
// Titre : ses lettres sont dans le plan du texte de la page (matrice de chaque
// bloc, point de fuite et distance de sa perspective, en pixels).
uniform highp sampler2D uLetters;
uniform mat4 uBlock[2];
uniform vec2 uVanish;
uniform float uFocus;
uniform float uBirth;
uniform float uLeave;

float rnd(int index, int pass) {
  uint h = uint(index + 1) * 374761393u ^ uint(pass + 1) * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) >> 8) / 16777216.0;
}

/** Les neurones partent l'un après l'autre, et s'écartent en chemin : le passage garde du volume. */
void between(int index, ivec2 pair, float progress, out vec4 place, out vec4 trait) {
  ivec2 at = ivec2(index % ${TABLE_WIDTH}, index / ${TABLE_WIDTH});
  place = texelFetch(uTable, ivec3(at, pair.x * 2), 0);
  trait = texelFetch(uTable, ivec3(at, pair.x * 2 + 1), 0);
  if (pair.x == pair.y || progress <= 0.0) return;
  float t = smoothstep(0.0, 1.0, progress * 1.55 - rnd(index, 9001) * 0.55);
  place = mix(place, texelFetch(uTable, ivec3(at, pair.y * 2), 0), t);
  trait = mix(trait, texelFetch(uTable, ivec3(at, pair.y * 2 + 1), 0), t);
  float angle = rnd(index, 9002) * 6.2832;
  place.xyz += vec3(cos(angle), sin(angle) * 0.7, sin(angle * 3.0) * 0.8) * sin(t * 3.14159) * (0.12 + 0.3 * rnd(index, 9003));
}

struct Cell {
  vec3 place;
  float radius;
  float depth;
  float ink;
  float presence;
  float touch;
  float facing;
  /** Avancée vers l'œil, pour les effets de profondeur seulement. */
  float lift;
  /** Tenue de ses liaisons : elles lâchent quand le neurone quitte sa lettre. */
  float bond;
};

/** Le pointeur active les neurones qu'il approche et les écarte un peu. */
float reach(inout vec3 p) {
  if (uPointer.z <= 0.01) return 0.0;
  vec2 away = p.xy - uPointer.xy;
  float gap = length(away);
  float touch = exp(-gap * gap / 0.045) * uPointer.z;
  p += vec3(away / max(gap, 0.05) * 0.05, 0.11) * touch;
  return touch;
}

/** Point d'un bloc du titre : place à l'écran depuis le centre du réseau, en pixels, et échelle de la perspective. */
vec3 onPage(mat4 block, vec3 at) {
  vec3 q = (block * vec4(at, 1.0)).xyz;
  float scale = 1.0 / (1.0 - q.z / uFocus);
  return vec3(uVanish + q.xy * scale, scale);
}

/** Avancée du passage de l'encre aux neurones, à un rang donné du titre. */
float hatched(float depth) { return uBirth * 1.9 - (depth - ${glsl(LETTER_DEPTH)}) / ${glsl(LETTER_SPAN)} * 0.6; }

Cell letterOf(int index) {
  ivec2 at = ivec2(index % ${TABLE_WIDTH}, index / ${TABLE_WIDTH});
  vec4 place = texelFetch(uLetters, at, 0);
  vec4 trait = texelFetch(uLetters, at + ivec2(0, ${TABLE_HEIGHT}), 0);
  mat4 block = uBlock[int(trait.w + 0.5)];
  float a = rnd(index, 9011) * 6.2832;
  vec3 way = vec3(cos(a), sin(a), sin(a * 3.0) * 1.4) * (0.35 + rnd(index, 9012));
  // Naissance : l'encre éclate en neurones, qui reprennent leur place.
  float born = clamp(hatched(trait.x) - rnd(index, 9013) * 0.3, 0.0, 1.0);
  float idle = uTime * (0.5 + rnd(index, 9014) * 0.7) + a;
  vec3 spot = place.xyz + way * sin(born * 3.14159) * (1.0 - born) * 0.17 + vec3(cos(idle), sin(idle * 0.9), 0.0) * 0.0022;
  vec3 seen = onPage(block, spot);
  vec3 p = vec3(seen.xy / uUnit, 0.0);
  // Départ : les lettres se défont et rentrent dans le cerveau.
  float gone = clamp(uLeave * 1.7 - rnd(index, 9015) * 0.7, 0.0, 1.0);
  p = mix(p, vec3(way.xy * vec2(0.6, 0.4), way.z * 0.3), gone * gone * (3.0 - 2.0 * gone));
  float touch = reach(p);
  float presence = trait.z * smoothstep(0.0, 0.15, born) * (1.0 - smoothstep(0.55, 1.0, gone));
  float bond = smoothstep(0.25, 0.9, born) * (1.0 - smoothstep(0.02, 0.22, gone));
  return Cell(p, place.w * length(block[0].xyz) * seen.z / uUnit, trait.x, trait.y, presence, touch, 1.0, 0.75, bond);
}

/** Neurone du réseau, ou du titre au-delà de ${NODE_COUNT}. */
Cell cellOf(int index) {
  if (index >= ${NODE_COUNT}) return letterOf(index - ${NODE_COUNT});
  vec4 place;
  vec4 trait;
  between(index, uPair, uMix, place, trait);
  if (uArrive < 1.0) {
    vec4 oldPlace;
    vec4 oldTrait;
    between(index, uOldPair, uOldMix, oldPlace, oldTrait);
    float t = clamp(uArrive * 1.6 - rnd(index, 9004) * 0.6, 0.0, 1.0);
    t = 1.0 - pow(1.0 - t, 4.0);
    place = mix(oldPlace, place, t);
    trait = mix(oldTrait, trait, t);
  }
  float phase = rnd(index, 9005) * 6.2832;
  float pace = 0.5 + rnd(index, 9006) * 0.7;
  vec3 p = place.xyz + vec3(cos(uTime * pace * 0.8 + phase), sin(uTime * pace + phase), sin(uTime * pace * 0.6 + phase)) * uWander;
  p = uRotation * vec3(p.x, p.y * uTwist.y - p.z * uTwist.x, p.y * uTwist.x + p.z * uTwist.y);
  float touch = reach(p);
  // Surface fermée : ce qui tourne le dos s'efface, le volume se lit.
  vec3 outward = normalize(uRotation * (place.xyz * vec3(1.0, 1.5, 1.7)) + vec3(0.0, 0.0, 0.0001));
  float facing = mix(1.0, smoothstep(-0.12, 0.38, outward.z), trait.w);
  return Cell(p, place.w, trait.x, trait.y, trait.z, touch, facing, 0.0, 1.0);
}

vec4 project(vec3 place) {
  vec4 clip = uProjection * vec4(place * uUnit, 1.0);
  // Décentrement : l'objet garde la même perspective où qu'il soit à l'écran.
  clip.xy += uShift * clip.w;
  return clip;
}

float frontOf(int pass) { return (uSignal / ${glsl(PASS_SECONDS)} - float(pass)) * ${glsl(SPEED)}; }
bool responds(int index, float depth, int pass) { return depth > 0.985 || rnd(index, pass) < ${glsl(RESPONSE)}; }
`;

/** Studio photo vu depuis une direction : grands panneaux clairs, drapeaux noirs, sol sombre. */
const STUDIO = /* glsl */ `
float box(vec2 p, vec2 c, vec2 h, float s) {
  vec2 q = smoothstep(h + s, h - s, abs(p - c));
  return q.x * q.y;
}
float studio(vec3 d) {
  vec2 p = vec2(atan(d.x, d.z) / 3.14159265, d.y);
  float l = mix(0.22, 0.86, smoothstep(-0.85, 0.55, p.y));
  l *= 1.0 - 0.88 * box(p, vec2(0.34, 0.05), vec2(0.09, 0.8), 0.05);
  l *= 1.0 - 0.82 * box(p, vec2(-0.56, -0.05), vec2(0.12, 0.75), 0.06);
  l *= 1.0 - 0.55 * box(p, vec2(0.0, -0.75), vec2(0.5, 0.2), 0.12);
  l += 1.35 * box(p, vec2(-0.24, 0.42), vec2(0.13, 0.26), 0.05);
  l += 1.10 * box(p, vec2(0.60, 0.25), vec2(0.05, 0.6), 0.03);
  return l + 0.80 * smoothstep(0.80, 0.97, p.y);
}
`;

/** Un neurone est un point ; les plus gros sont des sphères calculées au pixel, donc toujours nettes. */
export const NEURON_VERTEX = /* glsl */ `${CELL}
uniform float uRatio;
uniform float uAlpha;
uniform float uExact;
flat out float vInk;
flat out float vAlpha;
flat out float vRadius;
flat out float vReach;
flat out float vRipple;
flat out float vSoft;
flat out float vNear;
void main() {
  Cell cell = cellOf(gl_VertexID);
  float level = 0.0;
  float ripple = -1.0;
  int latest = int(floor(uSignal / ${glsl(PASS_SECONDS)}));
  for (int pass = latest - 1; pass <= latest; pass += 1) {
    if (!responds(gl_VertexID, cell.depth, pass)) continue;
    float since = frontOf(pass) - cell.depth;
    level = max(level, smoothstep(-0.02, 0.03, since) * exp(-max(0.0, since) * 4.2));
    if (since > 0.0 && since < 0.3) ripple = since / 0.3;
  }
  level = max(level * uLive, cell.touch);

  gl_Position = project(cell.place);
  float scale = uProjection[3][3] / gl_Position.w;
  float crisp = cell.radius * uUnit * scale * uRatio * (1.0 + level * 0.75);
  bool sphere = crisp > 3.2 * uRatio;
  // Profondeur de champ : net au premier plan de l'objet, doux derrière et tout devant.
  float near = cell.place.z + cell.lift;
  vSoft = clamp(max(0.15 - near, near - 1.15) * 0.75, 0.0, 1.0);
  vRadius = max(crisp + vSoft * uRatio * 1.6, 0.75);
  vRipple = sphere && cell.radius > 0.0115 && uLive > 0.5 && ripple >= 0.0 ? ripple : -1.0;
  vReach = vRipple >= 0.0 ? 3.0 : 1.0 + 1.5 / vRadius;
  vNear = smoothstep(-1.1, 0.7, near);
  vInk = clamp(cell.ink + level, 0.0, 1.0);
  float seen = mix(0.07, 1.0, cell.facing);
  vAlpha = uAlpha * cell.presence * mix(0.16, 1.0, vNear * vNear) * mix(1.0, 0.45, vSoft) * seen;
  vAlpha = max(vAlpha, level * uAlpha * mix(0.35, 1.0, vNear) * mix(0.2, 1.0, cell.facing) * min(1.0, cell.presence * 2.0));
  // Les gros neurones lointains restent pleins : c'est leur teinte qui pâlit.
  if (sphere && cell.facing > 0.5) vAlpha = uAlpha * clamp(cell.presence, 0.0, 1.0);
  else gl_Position.z = gl_Position.w * 0.9995;
  // Portrait : un neurone plus petit qu'un pixel pâlit au lieu de grossir, le ton reste juste.
  vAlpha *= mix(1.0, min(1.0, pow(crisp / 0.75, 2.0)), uExact);
  gl_PointSize = 2.0 * vRadius * vReach;
  if (vAlpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const NEURON_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
flat in float vInk;
flat in float vAlpha;
flat in float vRadius;
flat in float vReach;
flat in float vRipple;
flat in float vSoft;
flat in float vNear;
uniform float uRatio;
out vec4 outColor;
${STUDIO}
void main() {
  vec2 at = (gl_PointCoord * 2.0 - 1.0) * vReach * vec2(1.0, -1.0);
  float q = length(at);
  float pixel = 1.0 / vRadius;
  float body = 1.0 - smoothstep(1.0 - pixel - vSoft * 0.55, 1.0 + pixel * 0.35, q);
  if (body < 0.02) {
    // Onde de l'activation : un cercle fin qui s'écarte et s'efface.
    if (vRipple < 0.0) discard;
    float ring = (1.0 - smoothstep(0.0, pixel * 1.4, abs(q - 1.15 - vRipple * 1.7))) * (1.0 - vRipple) * 0.6 * vAlpha * vNear;
    if (ring < 0.01) discard;
    outColor = vec4(vec3(0.05) * ring, ring);
    return;
  }
  // Un point : encre ou graphite. Une sphère : chrome au repos, noir laqué quand elle s'active.
  vec3 color = mix(vec3(0.52, 0.55, 0.60), vec3(0.045, 0.048, 0.055), vInk);
  float detail = smoothstep(2.6, 4.2, vRadius / uRatio);
  if (detail > 0.0) {
    float z = sqrt(max(0.0, 1.0 - q * q));
    vec3 n = vec3(at, z);
    float light = studio(reflect(vec3(0.0, 0.0, -1.0), n));
    float rim = pow(1.0 - z, 3.0);
    vec3 chrome = vec3(0.93, 0.95, 0.98) * (0.10 + 0.80 * light) * (1.0 - 0.55 * smoothstep(0.7, 1.0, q));
    vec3 lacquer = vec3(0.02, 0.021, 0.025) + vec3(0.95, 0.97, 1.0) * (light * (0.05 + 0.5 * rim) + pow(light * 0.55, 5.0) * 0.9);
    vec3 solid = mix(1.0 - exp(-chrome * 1.9), 1.0 - exp(-lacquer * 1.7), vInk);
    solid = mix(vec3(0.925, 0.933, 0.941), solid, mix(0.5, 1.0, vNear));
    color = mix(color, solid, detail);
  }
  float alpha = body * vAlpha;
  outColor = vec4(color * alpha, alpha);
}
`;

/** Fibre courbe entre deux neurones : place le long de la courbe et avancée du signal. */
const FIBRE = /* glsl */ `
layout(location = 0) in uvec2 aEnds;
layout(location = 1) in vec4 aBend;
vec3 along(Cell from, Cell to, float t) {
  vec3 bend = vec3(aBend.x, aBend.y * uTwist.y - aBend.z * uTwist.x, aBend.y * uTwist.x + aBend.z * uTwist.y);
  return mix(from.place, to.place, t) + uRotation * bend * 4.0 * t * (1.0 - t);
}
/** Position de l'impulsion (0 : source, 1 : cible ; au-delà, la traîne finit sa course), ou −1. */
float pulseOf(Cell from, Cell to) {
  int latest = int(floor(uSignal / ${glsl(PASS_SECONDS)}));
  for (int pass = latest; pass >= latest - 1; pass -= 1) {
    float travel = (frontOf(pass) - from.depth) / max(0.06, to.depth - from.depth);
    if (travel < 0.0 || travel > 2.4) continue;
    if (responds(int(aEnds.x), from.depth, pass) && responds(int(aEnds.y), to.depth, pass)) return travel;
  }
  return -1.0;
}
`;

/** Points d'une fibre courbe. */
export const FIBRE_POINTS = 11;

export const EDGE_VERTEX = /* glsl */ `${CELL}${FIBRE}
uniform float uDrawn;
uniform float uDetail;
uniform float uShown;
out float vAlong;
out float vNear;
flat out float vPulse;
flat out float vDrawn;
flat out float vPresence;
void main() {
  Cell from = cellOf(int(aEnds.x));
  Cell to = cellOf(int(aEnds.y));
  float t = float(gl_VertexID) / uDetail;
  vec3 place = along(from, to, t);
  vAlong = t;
  vNear = smoothstep(-0.95, 0.75, place.z + mix(from.lift, to.lift, t)) * mix(0.25, 1.0, mix(from.facing, to.facing, t));
  vPulse = uLive > 0.02 ? pulseOf(from, to) : -1.0;
  // Tissage : de l'entrée du réseau vers la sortie.
  float drawn = clamp(uDrawn * 1.8 - from.depth * 0.8, 0.0, 1.0);
  vDrawn = 1.0 - pow(1.0 - drawn, 3.0);
  vPresence = aBend.w * uShown * (int(aEnds.y) < ${NODE_COUNT} ? 1.0 : from.bond * to.bond) + max(from.touch, to.touch) * 0.35 * to.bond;
  gl_Position = project(place);
}
`;

export const EDGE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in float vAlong;
in float vNear;
flat in float vPulse;
flat in float vDrawn;
flat in float vPresence;
uniform float uAlpha;
uniform float uLive;
out vec4 outColor;
void main() {
  if (vDrawn <= 0.0 || vAlong > vDrawn) discard;
  // Comète : tête nette, traîne qui s'efface derrière elle.
  float behind = vPulse - vAlong;
  float comet = vPulse >= 0.0 && behind >= 0.0 ? exp(-behind * 2.6) * uLive : 0.0;
  float alpha = min(1.0, uAlpha * vPresence * max(mix(0.05, 0.62, vNear * vNear), comet * mix(0.25, 1.35, vNear)));
  if (alpha < 0.004) discard;
  outColor = vec4(mix(vec3(0.24, 0.26, 0.30), vec3(0.02, 0.02, 0.03), comet) * alpha, alpha);
}
`;

/** Impulsion : un grain d'encre qui court le long de la fibre. */
export const PULSE_VERTEX = /* glsl */ `${CELL}${FIBRE}
uniform float uRatio;
uniform float uAlpha;
uniform float uShown;
flat out float vAlpha;
void main() {
  Cell from = cellOf(int(aEnds.x));
  Cell to = cellOf(int(aEnds.y));
  float t = pulseOf(from, to);
  if (t < 0.0 || t > 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    vAlpha = 0.0;
    return;
  }
  vec3 place = along(from, to, t);
  float near = smoothstep(-0.8, 0.7, place.z + mix(from.lift, to.lift, t));
  gl_Position = project(place);
  gl_PointSize = uRatio * mix(2.0, 4.4, near) * clamp(uUnit / 300.0, 0.7, 1.4);
  vAlpha = uAlpha * uShown * uLive * near * smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.88, t) * to.bond * clamp(aBend.w * 1.8, 0.3, 1.0);
}
`;

export const PULSE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
flat in float vAlpha;
out vec4 outColor;
void main() {
  float alpha = (1.0 - smoothstep(0.55, 1.0, length(gl_PointCoord * 2.0 - 1.0))) * vAlpha;
  if (alpha < 0.01) discard;
  outColor = vec4(vec3(0.02, 0.02, 0.03) * alpha, alpha);
}
`;

/** Fond des lettres : il efface le réseau derrière elles, puis les teinte. Encre pleine au départ, il s'éclaircit et l'encre revient avec chaque passage du signal. */
export const PLATE_VERTEX = /* glsl */ `${CELL}
uniform vec4 uArea;
uniform int uNumber;
out vec2 vAt;
out float vAcross;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 at = vec3(uArea.xy + vAt * uArea.zw, 0.0);
  vAcross = at.x;
  vec3 seen = onPage(uBlock[uNumber], at);
  vec4 clip = project(vec3(seen.xy / uUnit, 0.0));
  // La perspective est celle de la page : la texture doit la suivre.
  float w = 1.0 / seen.z;
  gl_Position = vec4(clip.xy / clip.w * w, 0.0, w);
}
`;

export const PLATE_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vAt;
in float vAcross;
uniform sampler2D uField;
uniform float uWide;
/** Bord d'où vient le signal : 0 à gauche, 1 à droite, 2 au milieu. */
uniform int uFrom;
uniform float uSignal;
uniform float uLive;
uniform float uBirth;
uniform float uLeave;
uniform float uAlpha;
uniform bool uErase;
out vec4 outColor;
void main() {
  float field = texture(uField, vAt).r;
  float edge = max(fwidth(field) * 0.75, 0.001);
  float inside = smoothstep(0.5 - edge, 0.5 + edge, field);
  if (inside < 0.004) discard;
  float across = clamp(vAcross / uWide, 0.0, 1.0);
  if (uFrom == 1) across = 1.0 - across;
  else if (uFrom == 2) across = abs(across * 2.0 - 1.0);
  float solid = 1.0 - smoothstep(0.05, 0.75, uBirth * 1.9 - across * 0.6);
  float stay = 1.0 - smoothstep(0.0, 0.45, uLeave);
  if (uErase) {
    outColor = vec4(0.0, 0.0, 0.0, inside * max(solid, 0.94) * stay);
    return;
  }
  float level = 0.0;
  int latest = int(floor(uSignal / ${glsl(PASS_SECONDS)}));
  for (int pass = latest - 1; pass <= latest; pass += 1) {
    float since = (uSignal / ${glsl(PASS_SECONDS)} - float(pass)) * ${glsl(SPEED)} - ${glsl(LETTER_DEPTH)} - across * ${glsl(LETTER_SPAN)};
    level = max(level, smoothstep(-0.05, 0.05, since) * exp(-max(0.0, since) * 3.4));
  }
  float tint = inside * max(solid, mix(0.12, 0.94, level * level * uLive) * stay) * uAlpha;
  outColor = vec4(vec3(0.039, 0.043, 0.051) * tint, tint);
}
`;
