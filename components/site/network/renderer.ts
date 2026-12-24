import { LAYERS, NODE_COUNT, TABLE_HEIGHT, TABLE_WIDTH, type FormationName, type Network } from "./formations";
import type { Title } from "./lettering";
import { EDGE_FRAGMENT, EDGE_VERTEX, FIBRE_POINTS, NEURON_FRAGMENT, NEURON_VERTEX, PLATE_FRAGMENT, PLATE_VERTEX, PULSE_FRAGMENT, PULSE_VERTEX } from "./shaders";

// Rendu WebGL 2 du réseau, sans bibliothèque. Les formations sont envoyées une
// fois pour toutes à la carte graphique ; chaque image n'envoie ensuite que
// quelques nombres. L'unité du monde est le pixel CSS, l'origine est le centre
// du canevas : un emplacement de la page se place par ses coordonnées à l'écran.

/** Matrice 3 × 3 en colonnes. */
export type Mat3 = Float32Array;

/** Une formation, ou le passage de `from` à `to`. */
export type Pose = { from: FormationName; to: FormationName; mix: number };
/** Liaisons à tracer : `drawn` va de 0 (rien) à 1 (tout est tissé), `shown` est l'opacité. */
export type Wire = { name: FormationName; drawn: number; shown: number };

/** Le titre dans la page. */
export type TitlePose = {
  /** Deux matrices 4 × 4 : d'un bloc (en cadratins) aux pixels, depuis le point de fuite. */
  blocks: Float32Array;
  /** Point de fuite à l'écran depuis le centre du canevas (y vers le haut), et distance de la perspective. */
  vanish: [number, number];
  focus: number;
  /** De l'encre pleine (0) aux neurones (1). */
  birth: number;
  /** Des lettres formées (0) aux neurones rentrés dans le cerveau (1). */
  leave: number;
};

export type Scene = {
  origin: [number, number];
  unit: number;
  rotation: Mat3;
  /** Rotation autour de l'axe horizontal du réseau, en radians. */
  twist: number;
  alpha: number;
  time: number;
  signal: number;
  /** Force du signal : 0 tant que le réseau se construit. */
  live: number;
  wander: number;
  pose: Pose;
  /** Pose de la page quittée, et avancement du trajet. */
  old: Pose;
  arrive: number;
  /** Pointeur dans le repère du réseau, et son influence. */
  pointer: [number, number, number];
  wires: Wire[];
  /** 1 : la taille des neurones est rendue exactement, même sous le pixel (portrait). */
  exact: number;
  /** Les fibres du titre tiennent au cerveau ; faux quand une image fixe montre autre chose. */
  moored: boolean;
  title: TitlePose | null;
};

export type NetworkRenderer = {
  /** `false` tant que le pilote compile, `null` s'il a échoué. */
  ready(): boolean | null;
  load(name: FormationName, network: Network): void;
  /** Lettres du titre, et fibres qui les relient au réseau. */
  loadTitle(title: Title, axons: Strands): void;
  resize(width: number, height: number, ratio: number): void;
  clear(): void;
  draw(scene: Scene): void;
  dispose(): void;
};

/** Liaisons prêtes pour la carte graphique. */
export type Strands = Pick<Network, "edges" | "bends">;
type Fibre = { array: WebGLVertexArrayObject; buffers: WebGLBuffer[]; count: number; straight: number; detail: number };
/** Points d'une fibre qui va jusqu'au titre : elle est longue. */
const AXON_POINTS = 28;
const NO_BLOCKS = new Float32Array(32);

const FIELD_OF_VIEW = (26 * Math.PI) / 180;

/** Rotation X × Z × Y (tangage, roulis, lacet), en colonnes : le lacet tourne autour de l'axe incliné de l'objet. */
export function rotation(pitch: number, yaw: number, roll: number, out: Mat3): Mat3 {
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(pitch), Math.cos(pitch), Math.sin(yaw), Math.cos(yaw), Math.sin(roll), Math.cos(roll)];
  out[0] = cz * cy;
  out[1] = cx * sz * cy + sx * sy;
  out[2] = sx * sz * cy - cx * sy;
  out[3] = -sz;
  out[4] = cx * cz;
  out[5] = sx * cz;
  out[6] = cz * sy;
  out[7] = cx * sz * sy - sx * cy;
  out[8] = sx * sz * sy + cx * cy;
  return out;
}

type Gl = WebGL2RenderingContext;

function link(gl: Gl, vertex: string, fragment: string): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

/** `null` si WebGL 2 n'est pas disponible (l'image fixe prend alors le relais). */
export function createNetworkRenderer(canvas: HTMLCanvasElement): NetworkRenderer | null {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!context) return null;
  const gl = context;
  // Compilés à côté du fil principal quand le navigateur sait le dire : les
  // attendre tout de suite figerait la page au premier chargement.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const linked = [link(gl, NEURON_VERTEX, NEURON_FRAGMENT), link(gl, EDGE_VERTEX, EDGE_FRAGMENT), link(gl, PULSE_VERTEX, PULSE_FRAGMENT), link(gl, PLATE_VERTEX, PLATE_FRAGMENT)];
  const programs = linked.filter((program) => program !== null);
  if (programs.length < linked.length) return null;
  let state: boolean | null = false;
  const [neuronProgram, edgeProgram, pulseProgram, plateProgram] = programs;

  const uniforms = new Map(programs.map((program) => [program, new Map<string, WebGLUniformLocation | null>()]));
  const locate = (program: WebGLProgram, name: string) => {
    const cache = uniforms.get(program);
    if (!cache) return null;
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
    return cache.get(name) ?? null;
  };

  // Par formation, une couche de texture pour les places et une pour les traits.
  const table = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, table);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA32F, TABLE_WIDTH, TABLE_HEIGHT, LAYERS.length * 2);
  for (const parameter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, parameter, gl.NEAREST);

  // Neurones du titre : les places, puis les traits en dessous.
  const letters = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, letters);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, TABLE_WIDTH, TABLE_HEIGHT * 2);
  for (const parameter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);

  const points = gl.createVertexArray();
  const fibres = new Map<FormationName, Fibre>();
  let writing: { count: number; own: Fibre; axons: Fibre; plates: { texture: WebGLTexture; area: [number, number, number, number]; wide: number; from: number }[] } | null = null;

  const projection = new Float32Array(16);
  let halfWidth = 1;
  let halfHeight = 1;
  let density = 1;

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const layer = (name: FormationName) => LAYERS.indexOf(name);

  /** Lit les liaisons à partir de la numéro `first`. */
  function strands([ends, bends]: WebGLBuffer[], first: number) {
    gl.bindBuffer(gl.ARRAY_BUFFER, ends);
    gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_SHORT, 0, first * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, bends);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, first * 16);
  }

  function weave({ edges, bends }: Strands, straight: number, detail = FIBRE_POINTS): Fibre {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const buffers = [edges, bends].map((data) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return buffer;
    });
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribDivisor(0, 1);
    gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    return { array, buffers, count: edges.length / 2, straight, detail };
  }

  function unweave({ array, buffers }: Fibre) {
    gl.deleteVertexArray(array);
    buffers.forEach((buffer) => gl.deleteBuffer(buffer));
  }

  function forgetTitle() {
    if (!writing) return;
    unweave(writing.own);
    unweave(writing.axons);
    writing.plates.forEach(({ texture }) => gl.deleteTexture(texture));
    writing = null;
  }

  /** Trace des liaisons ou leurs impulsions, avec le programme en cours. */
  function trace(program: WebGLProgram, fibre: Fibre, drawn: number, shown: number) {
    if (drawn <= 0 || shown <= 0.01 || fibre.count === 0) return;
    gl.uniform1f(locate(program, "uDrawn"), drawn);
    gl.uniform1f(locate(program, "uShown"), shown);
    gl.bindVertexArray(fibre.array);
    if (program === pulseProgram) {
      strands(fibre.buffers, 0);
      gl.drawArraysInstanced(gl.POINTS, 0, 1, fibre.count);
      return;
    }
    // Deux points pour une liaison droite, davantage pour une courbe.
    for (const [first, count, detail] of [
      [0, fibre.straight, 2],
      [fibre.straight, fibre.count - fibre.straight, fibre.detail],
    ]) {
      if (count === 0) continue;
      strands(fibre.buffers, first);
      gl.uniform1f(locate(program, "uDetail"), detail - 1);
      gl.drawArraysInstanced(gl.LINE_STRIP, 0, detail, count);
    }
  }

  function activate(program: WebGLProgram, scene: Scene) {
    const at = (name: string) => locate(program, name);
    gl.useProgram(program);
    gl.uniform1i(at("uTable"), 0);
    gl.uniformMatrix4fv(at("uProjection"), false, projection);
    gl.uniformMatrix3fv(at("uRotation"), false, scene.rotation);
    gl.uniform2f(at("uShift"), scene.origin[0] / halfWidth, scene.origin[1] / halfHeight);
    gl.uniform1f(at("uUnit"), scene.unit);
    gl.uniform2f(at("uTwist"), Math.sin(scene.twist), Math.cos(scene.twist));
    gl.uniform1f(at("uTime"), scene.time);
    gl.uniform1f(at("uSignal"), scene.signal);
    gl.uniform1f(at("uLive"), scene.live);
    gl.uniform1f(at("uWander"), scene.wander);
    gl.uniform2i(at("uPair"), layer(scene.pose.from), layer(scene.pose.to));
    gl.uniform1f(at("uMix"), scene.pose.mix);
    gl.uniform2i(at("uOldPair"), layer(scene.old.from), layer(scene.old.to));
    gl.uniform1f(at("uOldMix"), scene.old.mix);
    gl.uniform1f(at("uArrive"), scene.arrive);
    gl.uniform3f(at("uPointer"), ...scene.pointer);
    gl.uniform1f(at("uRatio"), density);
    gl.uniform1f(at("uAlpha"), scene.alpha);
    gl.uniform1f(at("uExact"), scene.exact);
    const { title } = scene;
    gl.uniform1i(at("uLetters"), 1);
    gl.uniformMatrix4fv(at("uBlock"), false, title?.blocks ?? NO_BLOCKS);
    gl.uniform2f(at("uVanish"), (title?.vanish[0] ?? 0) - scene.origin[0], (title?.vanish[1] ?? 0) - scene.origin[1]);
    gl.uniform1f(at("uFocus"), title?.focus ?? 1);
    gl.uniform1f(at("uBirth"), title?.birth ?? 0);
    gl.uniform1f(at("uLeave"), title?.leave ?? 0);
  }

  return {
    ready() {
      if (state !== false) return state;
      if (parallel && !programs.every((program) => gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) === true)) return false;
      state = programs.every((program) => gl.getProgramParameter(program, gl.LINK_STATUS) === true) ? true : null;
      return state;
    },

    load(name, network) {
      [network.places, network.traits].forEach((data, index) => {
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer(name) * 2 + index, TABLE_WIDTH, TABLE_HEIGHT, 1, gl.RGBA, gl.FLOAT, data);
      });
      if (network.edges.length === 0) return;
      fibres.set(name, weave(network, network.straight));
    },

    loadTitle(title, axons) {
      forgetTitle();
      gl.activeTexture(gl.TEXTURE1);
      [title.places, title.traits].forEach((data, index) => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, TABLE_HEIGHT * index, TABLE_WIDTH, TABLE_HEIGHT, gl.RGBA, gl.FLOAT, data));
      gl.activeTexture(gl.TEXTURE2);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const plates = title.fields.map(({ left, top, width, height, columns, rows, data, wide, from }) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, columns, rows, 0, gl.RED, gl.UNSIGNED_BYTE, data);
        for (const parameter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.LINEAR);
        for (const parameter of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, parameter, gl.CLAMP_TO_EDGE);
        return { texture, area: [left, top, width, height] as [number, number, number, number], wide, from: from === "left" ? 0 : from === "right" ? 1 : 2 };
      });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.activeTexture(gl.TEXTURE0);
      writing = { count: title.count, own: weave(title, title.straight), axons: weave(axons, 0, AXON_POINTS), plates };
    },

    resize(width, height, ratio) {
      density = ratio;
      const [w, h] = [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))];
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      gl.viewport(0, 0, w, h);
      // Au plan z = 0, une unité du monde mesure exactement un pixel CSS.
      halfWidth = width / 2;
      halfHeight = height / 2;
      const distance = halfHeight / Math.tan(FIELD_OF_VIEW / 2);
      const [near, far] = [distance * 0.2, distance * 2.2];
      projection.fill(0);
      projection[0] = distance / halfWidth;
      projection[5] = distance / halfHeight;
      projection[10] = (near + far) / (near - far);
      projection[11] = -1;
      projection[14] = (2 * near * far) / (near - far) - distance * projection[10];
      projection[15] = distance;
    },

    clear() {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },

    draw(scene) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (scene.alpha <= 0.001) return;

      activate(neuronProgram, scene);
      gl.bindVertexArray(points);
      gl.drawArrays(gl.POINTS, 0, NODE_COUNT);

      // Les fibres passent après, masquées par les gros neurones placés devant.
      gl.depthMask(false);
      const { title } = scene;
      const stay = title ? 1 - Math.min(1, title.leave * 2.2) : 0;
      for (const program of [edgeProgram, pulseProgram]) {
        if (program === pulseProgram && scene.live < 0.02) continue;
        activate(program, scene);
        for (const { name, drawn, shown } of scene.wires) {
          const fibre = fibres.get(name);
          if (fibre) trace(program, fibre, drawn, shown);
        }
        if (writing && title && scene.moored) trace(program, writing.axons, title.birth * 1.8, stay);
      }

      if (writing && title) {
        // Le titre passe devant le réseau : son fond l'efface, puis les lettres s'y dessinent.
        gl.disable(gl.DEPTH_TEST);
        activate(plateProgram, scene);
        gl.bindVertexArray(points);
        gl.uniform1i(locate(plateProgram, "uField"), 2);
        gl.activeTexture(gl.TEXTURE2);
        writing.plates.forEach(({ texture, area, wide, from }, number) => {
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.uniform4f(locate(plateProgram, "uArea"), ...area);
          gl.uniform1f(locate(plateProgram, "uWide"), wide);
          gl.uniform1i(locate(plateProgram, "uFrom"), from);
          gl.uniform1i(locate(plateProgram, "uNumber"), number);
          for (const erase of [1, 0]) {
            gl.uniform1i(locate(plateProgram, "uErase"), erase);
            gl.blendFunc(erase ? gl.ZERO : gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        });
        gl.activeTexture(gl.TEXTURE0);
        if (title.birth > 0) {
          for (const program of [edgeProgram, pulseProgram]) {
            activate(program, scene);
            trace(program, writing.own, title.birth * 4, 1);
          }
          activate(neuronProgram, scene);
          gl.bindVertexArray(points);
          gl.drawArrays(gl.POINTS, NODE_COUNT, writing.count);
        }
        gl.enable(gl.DEPTH_TEST);
      }
      gl.depthMask(true);
      gl.bindVertexArray(null);
    },

    dispose() {
      fibres.forEach(unweave);
      forgetTitle();
      gl.deleteTexture(letters);
      gl.deleteVertexArray(points);
      gl.deleteTexture(table);
      programs.forEach((program) => gl.deleteProgram(program));
    },
  };
}
