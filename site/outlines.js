import svgpath from 'svgpath';

export function ringsFromPath(data) {
  const path = svgpath(data).abs().unshort().unarc();
  if (path.err) throw new Error('O SVG contém um caminho inválido.');
  const rings = [];
  let ring = [];
  const add = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Contorno com coordenadas inválidas.');
    if (!ring.length || x !== ring.at(-1)[0] || -y !== ring.at(-1)[1]) ring.push([x, -y]);
  };
  const finish = () => {
    if (ring.length >= 3) rings.push(ring);
    ring = [];
  };
  path.iterate(([type, ...a], _, x, y) => {
    if (type === 'M') { finish(); add(a[0], a[1]); }
    if (type === 'Z') finish();
    if (type === 'L') add(a[0], a[1]);
    if (type === 'H') add(a[0], y);
    if (type === 'V') add(x, a[0]);
    if (type !== 'C' && type !== 'Q') return;
    const points = [[x, y]];
    for (let i = 0; i < a.length; i += 2) points.push([a[i], a[i + 1]]);
    const chord = Math.hypot(points.at(-1)[0] - x, points.at(-1)[1] - y);
    const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);
    const steps = Math.min(72, Math.max(6, Math.ceil(24 * Math.sqrt((length - chord) / (length || 1)))));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      let level = points;
      while (level.length > 1) {
        level = level.slice(1).map((p, j) => [level[j][0] * (1 - t) + p[0] * t, level[j][1] * (1 - t) + p[1] * t]);
      }
      add(...level[0]);
    }
  });
  finish();
  return rings;
}

export function textOutlines(font, value, tracking = 0) {
  const source = [];
  let index = 0;
  font.forEachGlyph(value, 0, 0, 1000, { kerning: true, features: [], tracking }, (glyph, x, y, size) => {
    if (!glyph.index) throw new Error('A fonte escolhida não tem um dos caracteres. Escolha outra fonte ou importe um SVG.');
    const commandData = glyph.getPath(x, y, size).toPathData(4);
    const rings = ringsFromPath(commandData);
    index++;
    if (rings.length) source.push({ label: glyph.unicode ? String.fromCodePoint(glyph.unicode) : `Letra ${index}`, rings });
  });
  return source;
}

export async function readLogo(file) {
  if (file.size > 512_000) throw new Error('O SVG deve ter até 500 KB. Simplifique o logo e exporte novamente.');
  const markup = await file.text();
  if (/<!doctype|<!entity/i.test(markup)) throw new Error('Exporte o SVG novamente sem declarações externas.');
  const root = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg') throw new Error('Escolha um SVG vetorial válido.');
  const rings = [];
  let total = 0;
  function visit(node, transform = '', fill = '#000', rule = 'nonzero') {
    const a = (key, fallback = 0) => {
      const value = node.getAttribute(key);
      if (value === null) return fallback;
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:px)?$/i.test(value.trim())) {
        throw new Error('Converta as formas do SVG em caminhos antes de importar.');
      }
      return Number.parseFloat(value);
    };
    if (node.getAttribute('display') === 'none' || node.getAttribute('visibility') === 'hidden') return;
    if (['title', 'desc', 'metadata', 'defs'].includes(node.localName)) return;
    const style = Object.fromEntries((node.getAttribute('style') || '').split(';').map((pair) => pair.split(':').map(s => s.trim())).filter(pair => pair.length === 2));
    if (style.display === 'none' || style.visibility === 'hidden' || (style.opacity ?? node.getAttribute('opacity')) === '0') return;
    if (['clip-path', 'mask', 'filter'].some(key => node.hasAttribute(key) || style[key]) || node.hasAttribute('class')) {
      throw new Error('Exporte o logo como caminhos preenchidos, sem classes, máscaras, filtros ou recortes.');
    }
    const next = `${transform} ${node.getAttribute('transform') || ''}`;
    fill = style.fill ?? node.getAttribute('fill') ?? fill;
    rule = style['fill-rule'] ?? node.getAttribute('fill-rule') ?? rule;
    const tag = node.localName;
    if (tag === 'g' || node === root) {
      for (const child of node.children) visit(child, next, fill, rule);
      return;
    }
    const supported = ['path', 'rect', 'polygon', 'polyline', 'circle', 'ellipse'];
    if (!supported.includes(tag) || fill === 'none' || /^url\(/i.test(fill)) {
      throw new Error('Converta textos, traços e efeitos em caminhos preenchidos no editor do logo.');
    }
    let d = node.getAttribute('d');
    if (tag === 'polygon' || tag === 'polyline') d = `M${node.getAttribute('points')}Z`;
    if (tag === 'rect') {
      const x = a('x'), y = a('y'), w = a('width'), h = a('height');
      const rx = Math.min(w / 2, a('rx', a('ry'))), ry = Math.min(h / 2, a('ry', rx));
      d = rx && ry ? `M${x+rx} ${y}H${x+w-rx}A${rx} ${ry} 0 0 1 ${x+w} ${y+ry}V${y+h-ry}A${rx} ${ry} 0 0 1 ${x+w-rx} ${y+h}H${x+rx}A${rx} ${ry} 0 0 1 ${x} ${y+h-ry}V${y+ry}A${rx} ${ry} 0 0 1 ${x+rx} ${y}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`;
    }
    if (tag === 'ellipse' || tag === 'circle') {
      const x = a('cx'), y = a('cy'), rx = a(tag === 'circle' ? 'r' : 'rx'), ry = a(tag === 'circle' ? 'r' : 'ry');
      d = `M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`;
    }
    const path = svgpath(d || '').unarc().transform(next);
    if (path.err) throw new Error('O SVG tem um caminho inválido.');
    const contours = ringsFromPath(path.toString());
    total += contours.reduce((sum, ring) => sum + ring.length, 0);
    if (total > 18_000 || rings.length >= 256) throw new Error('Simplifique o SVG para reduzir a quantidade de nós.');
    if (contours.length) rings.push({ rings: contours, fillRule: rule === 'evenodd' ? 'EvenOdd' : 'NonZero' });
  }
  visit(root);
  if (!rings.length) throw new Error('O SVG está sem contornos preenchidos.');
  return rings;
}

export async function readPng(file) {
  if (file.size > 5_000_000) throw new Error('O PNG deve ter até 5 MB.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 20_000_000) throw new Error('Reduza a resolução do PNG.');
    const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    const transparent = pixels.some((value, i) => i % 4 === 3 && value < 64);
    const filled = (x,y) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return false;
      const at = (y * width + x) * 4;
      return pixels[at+3] >= 128 && (transparent || .2126*pixels[at] + .7152*pixels[at+1] + .0722*pixels[at+2] < 150);
    };
    const edges = new Map();
    const stride = width + 1;
    function edge(x, y, tx, ty) {
      const from = y*stride+x, to = ty*stride+tx;
      if (!edges.has(from)) edges.set(from, []);
      edges.get(from).push(to);
    }
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (!filled(x,y)) continue;
      if (!filled(x,y-1)) edge(x,y,x+1,y);
      if (!filled(x+1,y)) edge(x+1,y,x+1,y+1);
      if (!filled(x,y+1)) edge(x+1,y+1,x,y+1);
      if (!filled(x-1,y)) edge(x,y+1,x,y);
    }
    if (edges.size > 14_000) throw new Error('Use uma imagem com pouco ruído ou converta o logo para SVG.');
    const rings = [];
    while (edges.size) {
      const ring = [];
      let point = edges.keys().next().value;
      const first = point;
      do {
        const next = edges.get(point);
        if (!next?.length) throw new Error('O PNG tem um contorno aberto. Use um logo com mais contraste.');
        ring.push([point % stride, -Math.floor(point / stride)]);
        const target = next.pop();
        if (!next.length) edges.delete(point);
        point = target;
      } while (point !== first);
      const reduced = ring.filter(([x,y], i) => {
        const [ax,ay] = ring.at(i-1);
        const [bx,by] = ring[(i+1)%ring.length];
        return (x-ax)*(by-y) !== (y-ay)*(bx-x);
      });
      const area = reduced.reduce((sum, [x,y], i) => {
        const [px,py] = reduced.at(i-1);
        return sum + px*y - py*x;
      }, 0);
      if (Math.abs(area) >= 12) rings.push(reduced);
    }
    if (!rings.length) throw new Error('Não encontrei o logo no PNG. Use fundo transparente ou logo escuro sobre fundo branco.');
    if (rings.length > 80) throw new Error('Use um logo com menos detalhes ou importe um SVG simplificado.');
    return [{ rings, fillRule: 'NonZero' }];
  } finally {
    URL.revokeObjectURL(url);
  }
}
