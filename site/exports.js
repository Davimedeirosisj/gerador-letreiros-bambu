import { strToU8, zipSync } from 'fflate';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { BED, materials } from './geometry.js';

export const round = (n) => Number(n.toFixed(3));
export const xml = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
export const slug = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'letreiro';
export const plateName = (plate) => `mesa-${String(plate.number).padStart(2, '0')}`;
export const pieceName = (p) => `${p.key}-${slug(p.label)}-${p.role}${p.total > 1 ? `-${p.part}-de-${p.total}` : ''}`;

export function pathData(rings, transform = (x,y) => [x,y]) {
  return rings.map(ring => `M${ring.map(([x,y]) => transform(x,y).map(round).join(',')).join('L')}Z`).join('');
}

export function stl(mesh) {
  const { numProp, vertProperties: vertices, triVerts: triangles } = mesh;
  const buffer = new ArrayBuffer(84 + 50 * triangles.length / 3);
  const data = new DataView(buffer);
  new Uint8Array(buffer).set(strToU8('Bambu - letreiro em milimetros'));
  data.setUint32(80, triangles.length / 3, true);
  for (let i = 0; i < triangles.length; i += 3) {
    let offset = 84 + i / 3 * 50;
    const [a,b,c] = [0,1,2].map(k => Array.from(vertices.subarray(triangles[i+k] * numProp, triangles[i+k] * numProp + 3)));
    const u = b.map((v,j) => v - a[j]), v = c.map((x,j) => x - a[j]);
    const normal = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const length = Math.hypot(...normal);
    for (const coordinate of [...normal.map(n => length ? n/length : 0), ...a, ...b, ...c]) {
      data.setFloat32(offset, coordinate, true);
      offset += 4;
    }
  }
  return new Uint8Array(buffer);
}

export function plate3mf(plate) {
  const material = materials[plate.material];
  const resources = plate.pieces.map((piece, i) => {
    const { numProp, vertProperties, triVerts } = piece.mesh;
    const vertices = [];
    const triangles = [];
    for (let i = 0; i < vertProperties.length; i += numProp) {
      const [x,y,z] = vertProperties.subarray(i, i+3);
      vertices.push(`<vertex x="${x}" y="${y}" z="${z}"/>`);
    }
    for (let i = 0; i < triVerts.length; i += 3) {
      triangles.push(`<triangle v1="${triVerts[i]}" v2="${triVerts[i+1]}" v3="${triVerts[i+2]}"/>`);
    }
    return `<object id="${i+2}" type="model" name="${xml(pieceName(piece))}" pid="1" pindex="0"><mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh></object>`;
  }).join('');
  const items = plate.pieces.map((p,i) => `<item objectid="${i+2}" transform="1 0 0 0 1 0 0 0 1 ${round(p.x+8)} ${round(p.y+8)} 0"/>`).join('');
  return zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': strToU8(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1"><base name="${xml(plate.material)}" displaycolor="${material.color.toUpperCase()}FF"/></basematerials>${resources}</resources><build>${items}</build></model>`)
  });
}

export const segmentPath = (segment, height) => pathData(segment.outline, (x,y) => [x,height-y]);
export const piecePath = (piece) => pathData(piece.outline, (x,y) => [x-piece.origin[0]+piece.x, BED-(y-piece.origin[1]+piece.y)]);

export function guideSvg(plan) {
  const { width, height } = plan.options;
  // Keep the outline at 1:1. Use an extra margin for labels and the scale check.
  const guides = plan.segments.map(s => {
    const p = plan.plates.flatMap(plate => plate.pieces).filter(p => p.id === s.id && p.part === s.part && p.role !== 'emenda');
    const code = [...new Set(p.map(p => p.plate))].join('/');
    const label = `${s.label} ${s.total > 1 ? s.part+'/'+s.total : ''} · M${code}`;
    const points = s.outline.flat();
    const cx = (Math.min(...points.map(p=>p[0])) + Math.max(...points.map(p=>p[0]))) / 2;
    const cy = height - (Math.min(...points.map(p=>p[1])) + Math.max(...points.map(p=>p[1]))) / 2;
    return `<g><title>${xml(label)}</title><path d="${segmentPath(s,height)}" fill="none" stroke="#203d3a" stroke-width=".25"/><text x="${round(cx)}" y="${round(cy)}" text-anchor="middle" font-size="3">${xml(label)}</text></g>`;
  }).join('');
  const holes = plan.holes.map(hole => `<circle cx="${round(hole.x)}" cy="${round(height-hole.y)}" r="${round(hole.radius)}" fill="none" stroke="#b04b32" stroke-width=".25"/>`).join('');
  const pageWidth = Math.max(width + 16, 84);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}mm" height="${height+26}mm" viewBox="0 0 ${pageWidth} ${height+26}"><g font-family="sans-serif"><g transform="translate(8 8)">${guides}${holes}</g><path d="M8 ${height+16}h50" stroke="#222" stroke-width=".3"/><text x="8" y="${height+21}" font-size="3">Confira a escala: esta linha mede 50 mm</text></g></svg>`;
}

function manifestFor(plan) {
  const { options: o, rules, segments, plates, holes, warnings } = plan;
  return {
    versao: 3, modelo: o.model || 'letreiro', texto: o.name, estilo: o.style,
    dimensoes_mm: { largura: o.width, altura: o.height, profundidade: o.depth },
    proporcao_travada: o.locked, fonte: o.font,
    impressora: 'Bambu Lab A1 Combo', area_planejada_mm: BED, bico_mm: o.nozzle, qualidade: o.quality, led: o.led,
    largura_fita_led_mm: o.ledWidth,
    filamentos_modelo: o.bookMaterials || null,
    uso: o.usage, filamento_corpo: o.body, filamento_face: o.face, regras_mm: rules, avisos: warnings,
    status: 'Malhas exportadas. Confira perfis e fatie no Bambu Studio.',
    furos_fio_mm: holes,
    divisoes_por_letra: segments.filter(s => s.total > 1).map(s => ({
      letra: s.label, id: s.id, parte: `${s.part}/${s.total}`,
      mesas: plates.filter(p => p.pieces.some(k => k.id === s.id && k.part === s.part)).map(p => p.number)
    })),
    mesas: plates.map(p => ({
      mesa: p.number, modelo: `3mf/${plateName(p)}.3mf`, filamento: p.material, material: materials[p.material].type,
      pecas: p.pieces.map(k => ({
        id: k.key, letra: k.label, parte: `${k.part}/${k.total}`, funcao: k.role, uniao: k.joins,
        tamanho_mm: [k.w,k.h,k.d].map(round), posicao_na_mesa_mm: [k.x+8,k.y+8].map(round), virar_para_montar: k.mirror,
        origem_na_montagem_mm: k.origin.map(round), massa_solida_g: round(k.mass),
        arquivo: `stl/${plateName(p)}/${pieceName(k)}.stl`
      }))
    }))
  };
}

async function manual(plan) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('PalavraLume - Guia de produção');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = 595, height = 842, margin = 42;
  const dark = rgb(22/255, 60/255, 54/255), teal = rgb(22/255, 60/255, 54/255);
  const text = (s) => [...String(s).replace(/[–—]/g, '-')].map(c => {
    try { regular.encodeText(c); return c; } catch { return '?'; }
  }).join('');
  let page, y;
  function next(title) {
    page = pdf.addPage([width, height]);
    page.drawRectangle({ x: margin, y: height-59, width: 27, height: 3, color: teal });
    page.drawText(title, { x: margin, y: height-86, size: 21, font: bold, color: dark });
    page.drawText(`PalavraLume  /  ${pdf.getPageCount()}`, { x: margin, y: 24, size: 9, font: regular, color: teal });
    page.drawText('palavralume@gmail.com  |  Instagram: @palavralume3d', { x: margin, y: 12, size: 8, font: regular, color: dark });
    y = height - 115;
  }
  function line(s, font = regular, size = 11) {
    const words = text(s).split(' ');
    let row = '';
    const draw = (value) => {
      if (y < 58) next('Guia de produção');
      page.drawText(value, { x: margin, y, size, font, color: dark });
      y -= size + 5;
    };
    for (const word of words) {
      const candidate = row ? row + ' ' + word : word;
      if (row && font.widthOfTextAtSize(candidate, size) > width - 2 * margin) { draw(row); row = word; }
      else row = candidate;
    }
    draw(row);
  }
  const o = plan.options;
  next('Guia de produção');
  line(o.name, bold, 17);
  line(`${o.width} × ${o.height} × ${o.depth} mm  |  A1 Combo  |  Bico ${o.nozzle} mm  |  ${plan.plates.length} mesa(s)`);
  y -= 12;
  line('Impressão', bold, 14);
  line('Abra um 3MF por vez no Bambu Studio. Confirme a A1, bico, placa e filamento indicado na lista. Ajuste o perfil da marca do filamento. Fatie e confira a prévia de todas as camadas.');
  line(`Qualidade selecionada: ${o.quality}. Escolha o perfil equivalente ao fatiar.`);
  line('Os STL de cada mesa estão na pasta stl. A escala de importação é em milímetros.');
  if (o.model === 'book-nook') {
    line('Este pacote é o Cantinho com Jesus: bandeja, estante, livros, cadeira, figura, placa, vaso e planta foram separados por função e filamento.');
    line('As peças da cadeira e da figura são encaixadas visualmente sobre a bandeja. Faça a montagem a seco antes de colar.');
    line('A palavra no cabeçalho é uma peça elevada. Confirme a orientação da placa e faça um teste de encaixe antes do acabamento.');
  }
  y -= 12;
  line('Montagem', bold, 14);
  line('Use o SVG em tamanho real. Meça a linha de 50 mm antes de marcar o local. Os círculos no gabarito indicam a passagem de fios quando há espaço.');
  line('Alinhe as partes numeradas a seco. Cole as emendas retas com adesivo compatível e use as chapas de união nos pontos indicados no JSON quando fornecidas. Reserve espaço atrás para a espessura das chapas.');
  if (o.style !== 'flat') {
    line(`Fita LED selecionada: ${o.ledWidth} mm de largura. Confira a medida da fita real, incluindo a proteção de silicone, antes de imprimir.`);
    line('Confira o espaço para o LED escolhido. Passe os fios, teste a iluminação e monte a tampa. Onde indicado, confira a folga em uma amostra antes de imprimir o conjunto.');
  }
  if (o.style === 'halo') line('Vire o corpo impresso para deixar a face opaca na frente. Use afastadores entre a tampa traseira e a parede para criar o halo.');
  if (o.style === 'panel') line('Use o SVG para alinhar os relevos sobre a face do painel. Monte os módulos antes de fixar o conjunto.');
  if (plan.warnings.length) {
    y -= 12;
    line('Pontos de revisão', bold, 14);
    for (const warning of plan.warnings) line(`- ${warning}`);
  }
  next('Lista de mesas e peças');
  for (const plate of plan.plates) {
    if (y < 100) next('Lista de mesas e peças');
    line(`Mesa ${plate.number}  /  ${plate.material}`, bold, 13);
    for (const p of plate.pieces) {
      line(`${p.key}  ${p.label}  |  ${p.role.replaceAll('-', ' ')}  |  parte ${p.part}/${p.total}${p.joins ? `  |  une ${p.joins.join(' e ')}` : ''}`);
    }
    y -= 7;
  }
  return pdf.save();
}

export async function makeFiles(plan, progress) {
  const name = slug(plan.options.name);
  const json = strToU8(JSON.stringify(manifestFor(plan), null, 2));
  const svg = strToU8(guideSvg(plan));
  const sheets = [];
  const entries = { [`${name}-projeto.json`]: json, [`${name}-gabarito.svg`]: svg };
  const scad = ['// Modelo de montagem, em mm. Descompacte mantendo as pastas.', '// Edite o projeto pelo configurador para regenerar as malhas.'];
  for (const plate of plan.plates) {
    progress(`Exportando mesa ${plate.number} de ${plan.plates.length}…`);
    const filename = `${plateName(plate)}.3mf`;
    const bytes = plate3mf(plate);
    sheets.push({ name: filename, type: 'model/3mf', bytes });
    entries[`3mf/${filename}`] = [bytes, { level: 0 }];
    for (const p of plate.pieces) {
      const file = `stl/${plateName(plate)}/${pieceName(p)}.stl`;
      entries[file] = stl(p.mesh);
      const depth = plan.options.depth;
      const z = p.role === 'face' ? depth - p.d :
        (p.role === 'emenda' ? -p.d : plan.options.style === 'panel' && p.role === 'relevo' ? depth : 0);
      const [x,y] = p.origin;
      const assembly = plan.options.model === 'book-nook' && p.origin3
        ? `translate([${p.origin3.map(round).join(', ')}])`
        : p.mirror ? `translate([${[x+p.w,y,p.d].map(round).join(', ')}]) rotate([0,180,0])`
          : `translate([${[x,y,z].map(round).join(', ')}])`;
      scad.push(`${assembly} import("${file}");`);
    }
  }
  progress('Montando o manual e compactando os arquivos…');
  const pdf = await manual(plan);
  entries[`${name}-manual.pdf`] = pdf;
  entries[`${name}-montagem.scad`] = strToU8(scad.join('\n'));
  return {
    zip: { name: `${name}-fabricacao.zip`, type: 'application/zip', bytes: zipSync(entries, { level: 4 }) },
    svg: { name: `${name}-gabarito.svg`, type: 'image/svg+xml', bytes: svg },
    pdf: { name: `${name}-manual.pdf`, type: 'application/pdf', bytes: pdf },
    json: { name: `${name}-projeto.json`, type: 'application/json', bytes: json },
    sheets
  };
}
