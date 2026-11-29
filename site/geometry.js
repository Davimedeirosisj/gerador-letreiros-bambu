export const BED = 240;
const PACK_GAP = 3;
const CUT_SIZE = BED - 2 * PACK_GAP - 0.2;
const EPS = 0.03;

export const materials = {
  'PLA Matte · Preto': { type: 'PLA', color: '#292929', density: 1.24, fit: 0.2 },
  'PLA Basic · Branco': { type: 'PLA', color: '#F1F1EB', density: 1.24, fit: 0.2 },
  'PETG · Preto': { type: 'PETG', color: '#252C34', density: 1.27, fit: 0.3 },
  'ASA · Preto': { type: 'ASA', color: '#292929', density: 1.07, fit: 0.3 },
  'ABS · Branco': { type: 'ABS', color: '#E8E8DD', density: 1.04, fit: 0.3 },
  'TPU · Preto': { type: 'TPU', color: '#303030', density: 1.21, fit: 0.4 },
  'PLA Translucent · Branco': { type: 'PLA', color: '#DCF2E8', density: 1.24, fit: 0.2 },
  'PETG Translucent · Branco': { type: 'PETG', color: '#C9E8F0', density: 1.27, fit: 0.3 },
  'TPU · Translúcido': { type: 'TPU', color: '#CADDC5', density: 1.21, fit: 0.4 }
};

export function designRules(options) {
  const wall = Math.max(options.nozzle * 3, options.usage === 'outdoor' ? 1.6 : 1.2);
  const fit = options.fit ?? Math.max(...[options.body, options.face].map(name => materials[name]?.fit ?? 0));
  const base = Math.max(wall, 1.4);
  const cover = Math.max(1.2, options.nozzle * 2);
  const lip = Math.max(fit + 0.45, options.nozzle);
  const hollow = options.style !== 'flat';
  const seated = ['front', 'panel', 'halo'].includes(options.style) && Boolean(materials[options.face]);
  const inner = wall + (seated ? lip : 0);
  const minDepth = hollow ? Math.ceil(base + (seated ? cover : 0) + 4) : 2;
  return { wall, fit, base, cover, lip, hollow, seated, inner, minDepth };
}

export function sourceBounds(source) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const item of source) {
    for (const ring of item.rings) for (const [x, y] of ring) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (!(x1 > x0 && y1 > y0)) throw new Error('Digite um texto ou selecione um SVG com área.');
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

function rectangle(scope, x, y, w, h) {
  return scope.keep(scope.keep(scope.CrossSection.square([w, h])).translate([x, y]));
}

function scopeFor(api) {
  const owned = new Set();
  return {
    ...api,
    keep(value) { owned.add(value); return value; },
    dispose() { for (const value of owned) value.delete(); }
  };
}

function sections(scope, input, width, height, style, combine) {
  const bounds = sourceBounds(input);
  const marginX = style === 'panel' ? width * 0.08 : 0;
  const marginY = style === 'panel' ? height * 0.08 : 0;
  const scaleX = (width - 2 * marginX) / bounds.w;
  const scaleY = (height - 2 * marginY) / bounds.h;
  const shapes = input.map(({ label, rings, fillRule }, i) => ({
    label, id: i + 1,
    section: scope.keep(scope.CrossSection.ofPolygons(rings.map(ring => ring.map(([x,y]) =>
      [(x - bounds.x0) * scaleX + marginX, (y - bounds.y0) * scaleY + marginY]
    )), fillRule || 'NonZero'))
  }));
  return combine ? [{ id: 1, label: 'Logo', section: scope.keep(scope.CrossSection.union(shapes.map(shape => shape.section))) }] : shapes;
}

export function minimumHeight(api, input, options) {
  const rules = designRules(options);
  const scope = scopeFor(api);
  try {
    if (options.style === 'panel') return Math.max(24, Math.ceil((rules.inner + 4) * 2));
    const b = sourceBounds(input);
    const sectionsAt100 = sections(scope, input, b.w / b.h * 100, 100, options.style, options.logo);
    const stripWidth = Number.isFinite(options.ledWidth) && options.ledWidth > 0 ? options.ledWidth : null;
    const span = options.style === 'neon' ? Math.max(options.channel, stripWidth ?? 0) : stripWidth && options.led !== 'Sem iluminação' ? stripWidth + 1.6 : 1.8;
    const inset = rules.hollow ? rules.inner + span / 2 : options.nozzle * 1.25;
    const components = sectionsAt100.flatMap(({ section }) => section.decompose().map(scope.keep));
    let min = 0;
    for (const component of components) {
      let low = 0, high = 100;
      for (let i = 0; i < 19; i++) {
        const middle = (low + high) / 2;
        const core = component.offset(-inset / middle, 'Round', 2, 12);
        if (core.isEmpty()) low = middle;
        else high = middle;
        core.delete();
      }
      min = Math.max(min, Math.ceil(high * 100));
    }
    return Math.max(8, min);
  } finally {
    scope.dispose();
  }
}

function prism(scope, section, height, z = 0) {
  const solid = scope.keep(section.extrude(height));
  return z === 0 ? solid : scope.keep(solid.translate([0, 0, z]));
}

function circleInside(scope, section, radius) {
  const core = scope.keep(section.offset(-radius, 'Round', 2, 12));
  for (const ring of core.toPolygons()) {
    for (const [x, y] of ring) {
      const disk = scope.keep(scope.keep(scope.CrossSection.circle(radius, 24)).translate([x, y]));
      if (scope.keep(disk.subtract(section)).area() < 0.0001) return { disk, x, y, radius };
    }
  }
  return null;
}

function product(scope, outline, o, r, warnings, label) {
  const shapes = [];
  const holes = [];
  const add = (role, section, solid, material) => shapes.push({ role, section, solid, material });
  let body = prism(scope, outline, o.depth);
  if (!r.hollow) {
    add('relevo', outline, body, o.body);
    return { shapes, holes };
  }
  const cavity = scope.keep(outline.offset(-r.inner, 'Round', 2, 16));
  const stripWidth = Number.isFinite(o.ledWidth) && o.ledWidth > 0 ? o.ledWidth : null;
  const ledSpan = o.style === 'neon' ? Math.max(o.channel, stripWidth ?? 0) : stripWidth;
  const requiredCore = o.led !== 'Sem iluminação' && ledSpan ? ledSpan / 2 + 0.8 : 0.85;
  if (scope.keep(cavity.offset(-requiredCore, 'Round', 2, 12)).isEmpty() && o.led === 'Sem iluminação') {
    throw new Error(`O traço de “${label}” é estreito para a cavidade. Aumente a peça, escolha uma fonte mais grossa ou use Letra elevada.`);
  }
  if (stripWidth && scope.keep(cavity.offset(-requiredCore, 'Round', 2, 12)).isEmpty() && o.led !== 'Sem iluminação') {
    warnings.add(`A fita LED de ${stripWidth} mm não cabe em “${label}”. Aumente esta letra ou use uma fita mais estreita; peças menores servem apenas como teste de encaixe.`);
  }
  const top = o.depth - (r.seated ? r.cover : 0);
  body = scope.keep(body.subtract(prism(scope, cavity, top - r.base + EPS, r.base)));
  let face;
  if (r.seated) {
    const opening = scope.keep(outline.offset(-r.wall, 'Round', 2, 16));
    // Leave material under pockets that have no matching lower cavity/seat.
    const reachable = scope.keep(cavity.offset(r.lip + 2 * EPS, 'Round', 2, 16));
    const recess = scope.keep(opening.intersect(reachable));
    face = scope.keep(recess.offset(-r.fit, 'Round', 2, 16));
    if (face.isEmpty()) throw new Error(`O traço de “${label}” é fino demais para encaixar a tampa. Aumente o tamanho ou reduza a folga.`);
    body = scope.keep(body.subtract(prism(scope, recess, r.cover + EPS, top)));
  }
  const wire = o.led !== 'Sem iluminação' ? circleInside(scope, cavity, o.wire / 2 + r.wall) : null;
  if (wire) {
    const disk = scope.keep(scope.keep(scope.CrossSection.circle(o.wire / 2, 24)).translate([wire.x, wire.y]));
    holes.push({ x: wire.x, y: wire.y, radius: o.wire / 2 });
    if (o.style === 'halo' && face) face = scope.keep(face.subtract(disk));
    else if (o.style !== 'halo') body = scope.keep(body.subtract(prism(scope, disk, r.base + 2 * EPS)));
  } else if (o.led !== 'Sem iluminação') {
    warnings.add(`“${label}” ficou sem furo de passagem. Revise o diâmetro ou faça a passagem na montagem.`);
  }
  add(o.style === 'halo' ? 'corpo-frente-opaca' : 'corpo-fundo-integrado', outline, body, o.body);
  if (face) add(o.style === 'halo' ? 'tampa-traseira' : 'face', face, prism(scope, face, r.cover), o.face);
  if (o.style === 'halo' && !face) holes.length = 0;
  return { shapes, holes };
}

function grid(scope, section) {
  const { min, max } = section.bounds();
  // Even cuts avoid very narrow last tiles. Every glyph has its own grid.
  const nx = Math.ceil((max[0] - min[0]) / CUT_SIZE);
  const ny = Math.ceil((max[1] - min[1]) / CUT_SIZE);
  const w = (max[0] - min[0]) / nx, h = (max[1] - min[1]) / ny;
  const tiles = [];
  for (let row = 0; row < ny; row++) for (let col = 0; col < nx; col++) {
    const x = min[0] + w * col, y = min[1] + h * row;
    const rect = rectangle(scope, x, y, w, h);
    const footprint = scope.keep(section.intersect(rect));
    if (!footprint.isEmpty()) tiles.push({ x, y, w, h, row, col, rect, footprint });
  }
  return tiles;
}

function bridge(scope, outline, a, horizontal, depth) {
  const length = 20, width = 8;
  const start = horizontal ? a.x : a.y;
  const span = horizontal ? a.w : a.h;
  const cut = horizontal ? a.y + a.h : a.x + a.w;
  for (let attempt = 0; attempt <= 36; attempt++) {
    const direction = attempt % 2 ? -1 : 1;
    const mid = start + span / 2 + direction * Math.ceil(attempt / 2) * span / 40;
    if (mid - width / 2 <= start || mid + width / 2 >= start + span) continue;
    const x = horizontal ? mid - width / 2 : cut - length / 2;
    const y = horizontal ? cut - length / 2 : mid - width / 2;
    const seam = rectangle(scope, x, y, horizontal ? width : length, horizontal ? length : width);
    if (scope.keep(seam.subtract(outline)).area() < 0.001) {
      return { section: seam, solid: prism(scope, seam, depth), x, y };
    }
  }
  return null;
}

function pack(pieces) {
  const plates = [];
  const ordered = pieces.slice().sort((a, b) => a.material.localeCompare(b.material) || b.h - a.h || b.w - a.w);
  for (const piece of ordered) {
    let choice;
    for (const plate of plates.filter(p => p.material === piece.material)) {
      const row = plate.rows.find(r => r.height >= piece.h && r.next + piece.w <= BED - PACK_GAP);
      if (row) { choice = { plate, row }; break; }
    }
    if (!choice) {
      let plate = plates.find(p => p.material === piece.material && p.nextY + piece.h <= BED - PACK_GAP);
      if (!plate) {
        plate = { number: plates.length + 1, material: piece.material, nextY: PACK_GAP, rows: [], pieces: [] };
        plates.push(plate);
      }
      const row = { y: plate.nextY, height: piece.h, next: PACK_GAP };
      plate.nextY += piece.h + PACK_GAP;
      plate.rows.push(row);
      choice = { plate, row };
    }
    const { plate, row } = choice;
    piece.x = row.next;
    piece.y = row.y;
    piece.plate = plate.number;
    row.next += piece.w + PACK_GAP;
    plate.pieces.push(piece);
  }
  return plates.map(({ number, material, pieces }) => ({ number, material, pieces }));
}

export function makePlan(api, input, o, withMeshes = false) {
  const r = designRules(o);
  if (o.depth < r.minDepth) throw new Error(`Use profundidade de pelo menos ${r.minDepth} mm para este modelo.`);
  if (o.width > 10000 || o.height > 10000 || Math.ceil(o.width / CUT_SIZE) * Math.ceil(o.height / CUT_SIZE) > 180) {
    throw new Error('Este tamanho excede o limite de módulos do navegador. Divida o projeto em arquivos menores.');
  }
  const scope = scopeFor(api);
  try {
    const warnings = new Set();
    const panels = o.style === 'panel';
    const objects = sections(scope, input, o.width, o.height, o.style, o.logo);
    const labels = panels ? [{ id: 0, label: 'Painel', section: rectangle(scope, 0, 0, o.width, o.height) }, ...objects] : objects;
    const pieces = [], segments = [], holes = [];
    function add(shape, solid, footprint, id, label, part, total) {
      if (solid.isEmpty()) return;
      const bounds = solid.boundingBox();
      const [x0, y0, z0] = bounds.min;
      const [w, h, d] = bounds.max.map((value, i) => value - bounds.min[i]);
      if (![w,h,d].every(Number.isFinite) || w > BED - 2 * PACK_GAP + EPS || h > BED - 2 * PACK_GAP + EPS || d > 256 || d <= 0) {
        throw new Error('Uma peça excedeu a área reservada na A1 ou ficou inválida.');
      }
      if (Math.min(w, h) < o.nozzle * 2 || solid.volume() < 0.05) {
        throw new Error(`“${label}” gerou um detalhe fino demais. Aumente a peça ou escolha uma fonte mais grossa.`);
      }
      if (solid.status() !== 'NoError') throw new Error(`A malha de “${label}” ficou inválida.`);
      const mirror = shape.role === 'corpo-frente-opaca';
      let mesh;
      if (withMeshes) {
        let printable = scope.keep(solid.translate([-x0, -y0, -z0]));
        if (mirror) printable = scope.keep(scope.keep(printable.mirror([1, 0, 0])).translate([w, 0, 0]));
        mesh = printable.getMesh();
      }
      pieces.push({ id, label, part, total, role: shape.role, material: shape.material, w, h, d,
        outline: footprint.toPolygons(), origin: [x0, y0], mirror, mass: solid.volume() / 1000 * materials[shape.material].density, mesh });
    }
    for (const { section, label, id } of labels) {
      const tiles = grid(scope, section);
      if (!tiles.length) throw new Error(`“${label}” não tem área imprimível.`);
      const overlay = panels && id !== 0;
      const shapes = [];
      const components = section.decompose().map(scope.keep).sort((a,b) => b.area() - a.area());
      for (const [index, component] of components.entries()) {
        const tinyDetail = index > 0 && component.area() < components[0].area() * .18 &&
          scope.keep(component.offset(-r.inner - 0.85, 'Round', 2, 12)).isEmpty();
        const opts = overlay || tinyDetail ? { ...o, style: 'flat', depth: overlay ? 1.6 : o.depth } : o;
        if (tinyDetail && r.hollow && !overlay) warnings.add(`“${label}” inclui um detalhe separado impresso maciço.`);
        const b = product(scope, component, opts, overlay ? designRules(opts) : r, warnings, label);
        shapes.push(...b.shapes);
        holes.push(...b.holes.map(hole => ({ ...hole, id, label })));
      }
      tiles.forEach((tile, i) => {
        const cutter = tiles.length > 1 ? prism(scope, tile.rect, o.depth + 1) : null;
        for (const shape of shapes) {
          const footprint = cutter ? scope.keep(shape.section.intersect(tile.rect)) : shape.section;
          if (footprint.isEmpty()) continue;
          const solid = cutter ? scope.keep(shape.solid.intersect(cutter)) : shape.solid;
          const islands = solid.decompose().map(scope.keep);
          for (const island of islands) add(shape, island, islands.length === 1 ? footprint :
            scope.keep(footprint.intersect(scope.keep(island.project()))), id, label, i + 1, tiles.length);
        }
        segments.push({ id, label, part: i + 1, total: tiles.length, outline: tile.footprint.toPolygons() });
        for (const horizontal of [false, true]) {
          const neighbor = tiles.find(n => horizontal ? n.col === tile.col && n.row === tile.row + 1 :
            n.row === tile.row && n.col === tile.col + 1);
          if (!neighbor) continue;
          const seam = bridge(scope, section, tile, horizontal, r.base);
          if (!seam || o.join === 'straight' || o.style === 'halo') {
            warnings.add(`“${label}” tem emenda reta. Alinhe e una as partes conforme o manual.`);
            continue;
          }
          add({ role: 'emenda', material: o.body }, seam.solid, seam.section, id, label, i + 1, tiles.length);
          pieces.at(-1).joins = [i + 1, tiles.indexOf(neighbor) + 1];
        }
      });
    }
    if (['ASA','ABS'].some(type => [o.body,o.face].some(name => materials[name]?.type === type))) {
      warnings.add('ABS e ASA são materiais não recomendados pela Bambu para a A1. Revise o material no fatiador.');
    }
    if ([o.body,o.face].some(name => materials[name]?.type === 'TPU')) warnings.add('Use carretel externo para TPU comum.');
    if (o.usage === 'outdoor') {
      if ([o.body,o.face].some(name => materials[name]?.type === 'PLA')) warnings.add('Para sol e calor, considere PETG adequado ao uso externo.');
      warnings.add('Para fachada, valide vedação, fixação e passagem dos fios no local.');
    }
    if (o.style === 'halo') warnings.add('Use afastadores e fixações dimensionados para o local. O modelo inclui a tampa traseira quando selecionada.');
    if (o.style === 'panel') warnings.add('Aplique os relevos opacos sobre o difusor para formar o texto ou logo.');
    if (r.seated) warnings.add('Imprima uma amostra antes do lote para conferir a folga, o apoio e o encaixe da tampa.');
    if (pieces.length > 260) throw new Error('O projeto tem mais de 260 peças. Simplifique o logo ou divida em projetos menores.');
    pieces.forEach((piece, i) => { piece.key = String(i + 1).padStart(3, '0'); });
    return { options: o, rules: r, warnings: [...warnings], segments, holes, plates: pack(pieces) };
  } finally {
    scope.dispose();
  }
}
