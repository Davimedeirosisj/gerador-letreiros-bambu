export const BED = 240;
const PACK_GAP = 3;
const CUT_SIZE = BED - 2 * PACK_GAP - 0.2;
const EPS = 0.03;

export const materials = {
  'PLA Matte · Preto': { type: 'PLA', color: '#292929', density: 1.24, fit: 0.2 },
  'PLA Basic · Branco': { type: 'PLA', color: '#F1F1EB', density: 1.24, fit: 0.2 },
  'PLA Matte · Terracota': { type: 'PLA', color: '#A94E2B', density: 1.24, fit: 0.2 },
  'PLA Basic · Bege': { type: 'PLA', color: '#E8D1B2', density: 1.24, fit: 0.2 },
  'PLA Basic · Amarelo': { type: 'PLA', color: '#E3B23C', density: 1.24, fit: 0.2 },
  'PLA Basic · Verde': { type: 'PLA', color: '#4A7A52', density: 1.24, fit: 0.2 },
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
  if (options.model === 'book-nook') return 110;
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

function roundedRect(scope, api, width, depth, radius) {
  const r = Math.max(1, Math.min(radius, width / 2 - 0.1, depth / 2 - 0.1));
  const parts = [
    scope.keep(api.CrossSection.square([width - 2 * r, depth]).translate([r, 0])),
    scope.keep(api.CrossSection.square([width, depth - 2 * r]).translate([0, r]))
  ];
  for (const [x, y] of [[r, r], [width - r, r], [r, depth - r], [width - r, depth - r]]) {
    parts.push(scope.keep(api.CrossSection.circle(r, 24).translate([x, y])));
  }
  return scope.keep(api.CrossSection.union(parts));
}

function bookTextSection(scope, api, input, width, height) {
  const bounds = sourceBounds(input);
  const scaleX = width / bounds.w;
  const scaleY = height / bounds.h;
  const rings = input.flatMap(item => item.rings).map(ring =>
    ring.map(([x, y]) => [(x - bounds.x0) * scaleX, (y - bounds.y0) * scaleY])
  );
  return scope.keep(api.CrossSection.ofPolygons(rings, input[0]?.fillRule || 'NonZero'));
}

function bookBox(scope, api, size, position) {
  const raw = scope.keep(api.Manifold.cube(size));
  return scope.keep(raw.translate(position));
}

function bookCylinder(scope, api, height, radius, position, segments = 24) {
  const raw = scope.keep(api.Manifold.cylinder(height, radius, radius, segments));
  return scope.keep(raw.translate(position));
}

function bookSphere(scope, api, radius, position) {
  const raw = scope.keep(api.Manifold.sphere(radius, 24));
  return scope.keep(raw.translate(position));
}

function bookPiece(scope, api, pieces, segments, solid, label, material, role, id, warnings, assembly = null) {
  if (!solid || solid.isEmpty()) return;
  if (solid.status() !== 'NoError') throw new Error(`A peça “${label}” ficou inválida.`);
  const bounds = solid.boundingBox();
  const [x0, y0, z0] = bounds.min;
  const [w, h, d] = bounds.max.map((value, i) => value - bounds.min[i]);
  if (![w, h, d].every(Number.isFinite) || w > CUT_SIZE + EPS || h > CUT_SIZE + EPS || d > 256 || d <= 0) {
    throw new Error(`A peça “${label}” excedeu a mesa de 240 mm da A1.`);
  }
  if (Math.min(w, h) < 0.8 || solid.volume() < 0.05) {
    throw new Error(`A peça “${label}” ficou pequena demais para impressão segura.`);
  }
  const footprint = scope.keep(solid.project());
  const origin = assembly || [x0, y0, z0];
  const local = scope.keep(solid.translate([-x0, -y0, -z0]));
  const mesh = local.getMesh();
  pieces.push({ id, label, part: 1, total: 1, role, material, w, h, d,
    outline: footprint.toPolygons(), origin: [x0, y0], origin3: origin,
    mirror: false, mass: solid.volume() / 1000 * materials[material].density, mesh });
  const points = footprint.toPolygons();
  if (points.length) segments.push({ id, label, part: 1, total: 1, outline: points });
}

function makeBookNookPlan(api, input, o, withMeshes = false) {
  const width = o.width || 195;
  const height = o.height || 175;
  const depth = o.depth || 95;
  if (width < 120 || height < 110 || depth < 60) {
    throw new Error('Para o Cantinho com Jesus, use pelo menos 120 × 110 × 60 mm.');
  }
  if (width > CUT_SIZE || depth > CUT_SIZE) {
    throw new Error('A bandeja do Cantinho com Jesus precisa caber em uma mesa de 240 × 240 mm. Reduza a largura ou a profundidade.');
  }
  const scope = scopeFor(api);
  try {
    const warnings = new Set();
    const pieces = [], segments = [], holes = [];
    const body = o.bookBody || 'PLA Matte · Terracota';
    const light = o.bookLight || 'PLA Basic · Bege';
    const accent = o.bookAccent || 'PLA Basic · Amarelo';
    const green = o.bookGreen || 'PLA Basic · Verde';
    const id = { value: 0 };
    const next = () => ++id.value;
    const box = (size, pos) => bookBox(scope, api, size, pos);
    const add = (solid, label, material, role, assembly) => bookPiece(scope, api, pieces, segments, solid, label, material, role, next(), warnings, assembly);

    const baseShape = roundedRect(scope, api, width, depth, 10);
    let base = scope.keep(baseShape.extrude(8));
    if (o.led !== 'Sem iluminação') {
      const holeRaw = scope.keep(api.Manifold.cylinder(24, Math.max(0.8, o.wire / 2), Math.max(0.8, o.wire / 2), 24));
      const hole = scope.keep(holeRaw.rotate([90, 0, 0]).translate([width * 0.52, depth + 8, 4]));
      base = scope.keep(base.subtract(hole));
      if ((o.ledWidth || 10) > 10) warnings.add(`A fita LED de ${o.ledWidth} mm é mais larga que o canal recomendado de 10 mm; confira o encaixe antes de imprimir.`);
      if (!/Translucent|Translúcido/i.test(o.bookLight || '')) warnings.add('Para o difusor traseiro, prefira PLA Translucent · Branco; a geração continua liberada para teste com o filamento claro escolhido.');
      holes.push({ id: 1, label: 'passagem de fio', x: width * 0.52, y: depth - 4, radius: Math.max(0.8, o.wire / 2) });
    }
    add(base, 'Bandeja base', body, 'book-body');

    const shelfX = width * 0.08;
    const shelfW = width * 0.52;
    const shelfY = depth * 0.22;
    const shelfD = Math.min(42, depth * 0.46);
    const backZ = 8;
    const backH = height - 18;
    let back;
    if (o.led !== 'Sem iluminação') {
      const frame = box([shelfW, 6, backH], [shelfX, shelfY + shelfD - 6, backZ]);
      const window = box([shelfW * 0.62, 8, Math.min(48, backH * 0.42)], [shelfX + shelfW * 0.19, shelfY + shelfD - 7, backZ + backH * 0.42]);
      back = scope.keep(frame.subtract(window));
      const diffuser = box([shelfW * 0.62 - 1, 2, Math.min(48, backH * 0.42) - 1], [shelfX + shelfW * 0.19 + 0.5, shelfY + shelfD - 2, backZ + backH * 0.42 + 0.5]);
      add(diffuser, 'Difusor LED traseiro', light, 'book-diffuser');
    } else {
      back = box([shelfW, 6, backH], [shelfX, shelfY + shelfD - 6, backZ]);
    }
    add(back, 'Fundo da estante', body, 'book-body');
    add(box([6, shelfD, backH], [shelfX, shelfY, backZ]), 'Lateral esquerda', body, 'book-body');
    add(box([6, shelfD, backH], [shelfX + shelfW - 6, shelfY, backZ]), 'Lateral direita', body, 'book-body');
    const shelfLevels = [28, 58, 88, 118];
    shelfLevels.forEach((z, index) => add(box([shelfW - 12, shelfD - 2, 4], [shelfX + 6, shelfY + 1, z]), `Prateleira ${index + 1}`, body, 'book-body'));
    add(box([shelfW + 10, shelfD + 8, 10], [shelfX - 5, shelfY - 4, height - 18]), 'Cabeçalho Jesus', body, 'book-body');

    const bookRows = [
      { z: 32, items: [[10, 18], [9, 21], [11, 17], [8, 22], [12, 18], [9, 20]] },
      { z: 62, items: [[12, 19], [8, 22], [10, 20], [9, 18], [11, 21]] },
      { z: 92, items: [[9, 21], [12, 18], [8, 23], [10, 19], [11, 20]] },
      { z: 122, items: [[11, 20], [9, 18], [12, 22], [8, 19], [10, 21]] }
    ];
    bookRows.forEach((row, rowIndex) => {
      let cursor = shelfX + 9;
      row.items.forEach(([bookW, bookH], bookIndex) => {
        const material = (rowIndex + bookIndex) % 4 === 0 ? accent : light;
        const book = box([bookW, shelfD * 0.62, bookH], [cursor, shelfY + 4, row.z]);
        add(book, `Livro ${rowIndex + 1}.${bookIndex + 1}`, material, material === accent ? 'book-accent' : 'book-light');
        cursor += bookW + 1.2;
      });
    });

    const labelWidth = shelfW * 0.58;
    const labelSection = bookTextSection(scope, api, input, labelWidth, 7);
    // Use a solid plaque with recessed lettering instead of floating raised glyphs.
    // This keeps the word legible while avoiding unsupported islands in Bambu Studio.
    let labelText = scope.keep(labelSection.extrude(0.9));
    labelText = scope.keep(labelText.rotate([90, 0, 0]).translate([shelfX + shelfW * 0.21, shelfY - 5.6, height - 15.5]));
    let label = box([labelWidth, 5, 10], [shelfX + shelfW * 0.21, shelfY - 6, height - 17]);
    label = scope.keep(label.subtract(labelText));
    add(label, o.name || 'Jesus', accent, 'book-accent');

    const chairX = width * 0.66;
    const chairY = depth * 0.36;
    add(box([34, 28, 5], [chairX, chairY, 17]), 'Cadeira assento', body, 'book-body');
    add(box([5, 28, 32], [chairX + 29, chairY, 20]), 'Cadeira encosto', body, 'book-body');
    add(box([4, 24, 4], [chairX - 3, chairY + 1, 29]), 'Cadeira braço esquerdo', body, 'book-body');
    add(box([4, 24, 4], [chairX + 33, chairY + 1, 29]), 'Cadeira braço direito', body, 'book-body');
    add(box([43, 5, 3], [chairX - 5, chairY + 9, 10]), 'Cadeira balanço frontal', body, 'book-body');
    add(box([43, 5, 3], [chairX - 5, chairY + 9, 7]), 'Cadeira balanço traseiro', body, 'book-body');

    const figureX = chairX + 15;
    const figureY = chairY + 11;
    add(bookCylinder(scope, api, 35, 12, [figureX, figureY, 22], 24), 'Jesus túnica', light, 'book-light');
    add(bookSphere(scope, api, 9, [figureX, figureY, 64]), 'Jesus cabeça', light, 'book-light');
    add(bookSphere(scope, api, 9.6, [figureX, figureY, 66]), 'Jesus cabelo', body, 'book-body');
    add(bookBox(scope, api, [8, 6, 5], [figureX - 12, figureY - 1, 44]), 'Jesus braço esquerdo', light, 'book-light');
    add(bookBox(scope, api, [8, 6, 5], [figureX + 4, figureY - 1, 44]), 'Jesus braço direito', light, 'book-light');
    add(bookBox(scope, api, [14, 4, 3], [figureX - 7, figureY - 3, 49]), 'Jesus Bíblia', accent, 'book-accent');
    add(bookBox(scope, api, [8, 8, 4], [width * 0.52, depth * 0.14, 14]), 'Vaso', green, 'book-green');
    add(bookCylinder(scope, api, 14, 3, [width * 0.52 + 4, depth * 0.14 + 4, 18], 16), 'Planta', green, 'book-green');

    pieces.forEach((piece, index) => { piece.key = String(index + 1).padStart(3, '0'); });
    const plates = pack(pieces);
    if (new Set(pieces.map(piece => piece.material)).size > 4) warnings.add('O projeto usa mais de quatro filamentos e foi separado em mesas por material. A A1 Combo trabalha com até quatro cores no AMS Lite.');
    warnings.add('Peça autoral inspirada na referência enviada. Faça uma amostra para validar encaixes e a posição do LED.');
    return { options: { ...o, width, height, depth, model: 'book-nook', bookMaterials: [body, light, accent, green] }, rules: { model: 'book-nook' }, warnings: [...warnings], segments, holes, plates };
  } finally {
    scope.dispose();
  }
}

export function makePlan(api, input, o, withMeshes = false) {
  if (o.model === 'book-nook') return makeBookNookPlan(api, input, o, withMeshes);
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
