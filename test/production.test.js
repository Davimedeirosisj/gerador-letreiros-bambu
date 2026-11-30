import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import ManifoldModule from 'manifold-3d/manifold';
import opentype from 'opentype.js';
import { makePlan, minimumHeight, sourceBounds } from '../site/geometry.js';
import { makeFiles } from '../site/exports.js';
import { ringsFromPath, textOutlines } from '../site/outlines.js';

const api = await ManifoldModule();
api.setup();
const fontBytes = await readFile(new URL('../node_modules/@fontsource/manrope/files/manrope-latin-800-normal.woff', import.meta.url));
const font = opentype.parse(Uint8Array.from(fontBytes).buffer);
const glow = textOutlines(font, 'GLOW', 35);
const b = sourceBounds(glow);
const options = {
  name: 'GLOW', width: 138, height: 40, depth: 48, font: 'Manrope ExtraBold', logo: false, locked: false, style: 'front',
  join: 'bridge', nozzle: 0.4, fit: null, wire: 3, channel: 5, body: 'PETG · Preto', face: 'PETG Translucent · Branco',
  led: '12 V · branco 4000 K', usage: 'outdoor', quality: 'Equilibrada'
};

test('GLOW pequeno produz STL, 3MF por material, gabarito e manual', async () => {
  const plan = makePlan(api, glow, options, true);
  assert.equal(plan.plates.length, 2);
  assert.equal(plan.segments.length, 4);
  assert.equal(plan.plates.flatMap(p => p.pieces).length, 8);
  const bundle = await makeFiles(plan, () => {});
  const zip = unzipSync(bundle.zip.bytes);
  const job = JSON.parse(strFromU8(zip['glow-projeto.json']));
  for (const plate of job.mesas) {
    const model = strFromU8(unzipSync(zip[plate.modelo])['3D/3dmodel.model']);
    assert.equal([...model.matchAll(/<item /g)].length, plate.pecas.length);
    assert.match(model, /unit="millimeter"/);
    for (const p of plate.pecas) {
      const file = zip[p.arquivo];
      const triangleCount = new DataView(file.buffer, file.byteOffset, file.byteLength).getUint32(80, true);
      assert.ok(triangleCount > 0);
      assert.equal(file.byteLength, 84 + 50 * triangleCount);
    }
  }
  assert.match(strFromU8(zip['glow-gabarito.svg']), /linha mede 50 mm/);
  assert.equal((await PDFDocument.load(zip['glow-manual.pdf'])).getPageCount(), 2);
});

test('GLOW de 900 x 260 tem divisões reais, malhas fechadas e mesas sem sobreposição', () => {
  const plan = makePlan(api, glow, { ...options, width: 900, height: 260 }, true);
  assert.ok(plan.plates.length > 2);
  assert.ok(plan.segments.some(s => s.total > 1));
  assert.ok(plan.plates.some(plate => plate.pieces.some(p => p.joins)));
  for (const plate of plan.plates) for (const [i,p] of plate.pieces.entries()) {
    assert.ok(p.w + p.x <= 240 && p.h + p.y <= 240 && p.d <= 256);
    assert.ok(p.mass > 0);
    assert.ok(p.mesh.triVerts.length > 0);
    const edges = new Map();
    const vertices = p.mesh.triVerts;
    for (let i = 0; i < vertices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = vertices[i + j], b = vertices[i + (j+1)%3];
        const key = `${Math.min(a,b)}:${Math.max(a,b)}`;
        edges.set(key, (edges.get(key) ?? 0) + Math.sign(a-b));
      }
    }
    assert.ok(edges.size > 0 && [...edges.values()].every(n => n === 0), p.role);
    for (const q of plate.pieces.slice(i+1)) {
      assert.ok(p.x+p.w <= q.x || q.x+q.w <= p.x || p.y+p.h <= q.y || q.y+q.h <= p.y);
    }
  }
});

test('traço pequeno com cavidade retorna erro claro', () => {
  const min = minimumHeight(api, glow, options);
  assert.ok(min > 10 && min < 45);
  assert.throws(() => makePlan(api, glow, { ...options, width: b.w/b.h * 9, height: 9 }), /traço|fino/);
});

test('fita LED estreita gera aviso de encaixe para letras pequenas', () => {
  const plan = makePlan(api, glow, { ...options, ledWidth: 12 }, false);
  assert.ok(plan.warnings.some(warning => /fita LED de 12 mm não cabe/.test(warning)));
});

test('SVG com furo e demais modelos fabricam as peças esperadas', () => {
  const input = [{ rings: ringsFromPath('M0 0H100V70H0Z M25 20H75V50H25Z'), fillRule: 'EvenOdd' }];
  const build = (style) => makePlan(api, input, { ...options, width: 190, height: 130, logo: true, style });
  const flat = build('flat');
  assert.equal(flat.segments[0].outline.length, 2);
  assert.equal(flat.plates.flatMap(p => p.pieces).length, 1);
  assert.ok(build('halo').plates.some(p => p.pieces.some(k => k.role === 'tampa-traseira')));
  assert.ok(build('panel').segments.some(s => s.label === 'Painel'));
  assert.ok(build('neon').plates.every(p => p.material === options.body));
});

test('Cantinho com Jesus gera componentes separados e cabe na A1', async () => {
  const input = textOutlines(font, 'JESUS', 35);
  const book = {
    ...options,
    model: 'book-nook', name: 'JESUS', width: 195, height: 175, depth: 95,
    style: 'flat', led: 'Sem iluminação', ledWidth: 10,
    bookBody: 'PLA Matte · Terracota', bookLight: 'PLA Basic · Bege',
    bookAccent: 'PLA Basic · Amarelo', bookGreen: 'PLA Basic · Verde'
  };
  const plan = makePlan(api, input, book, true);
  const pieces = plan.plates.flatMap(plate => plate.pieces);
  assert.ok(plan.plates.length >= 4);
  assert.equal(new Set(pieces.map(piece => piece.material)).size, 4);
  assert.ok(pieces.some(piece => piece.label === 'Bandeja base'));
  assert.ok(pieces.some(piece => piece.label === 'Jesus túnica'));
  assert.ok(pieces.some(piece => piece.label.startsWith('Livro')));
  assert.ok(pieces.every(piece => piece.x + piece.w <= 240 && piece.y + piece.h <= 240));
  assert.ok(pieces.every(piece => piece.mesh.triVerts.length > 0));
  const bundle = await makeFiles(plan, () => {});
  const zip = unzipSync(bundle.zip.bytes);
  const job = JSON.parse(strFromU8(zip['jesus-projeto.json']));
  assert.equal(job.modelo, 'book-nook');
  assert.equal(job.filamentos_modelo.length, 4);
  assert.equal(job.mesas.length, plan.plates.length);
  assert.ok(Object.keys(zip).some(name => name.endsWith('.3mf')));
  assert.ok(Object.keys(zip).some(name => name.endsWith('.pdf')));
});
