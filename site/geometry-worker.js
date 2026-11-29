import ManifoldModule from 'manifold-3d/manifold';
import wasm from 'manifold-3d/manifold.wasm?url';
import { makePlan, minimumHeight } from './geometry.js';

const engine = ManifoldModule({ locateFile: () => wasm }).then(api => { api.setup(); return api; });
let lastMinimum;

self.onmessage = async ({ data }) => {
  const { input, options, request, exportFiles, minimumKey } = data;
  const send = (type, value, transfer) => self.postMessage({ request, type, value }, transfer || []);
  try {
    const api = await engine;
    if (lastMinimum?.key !== minimumKey) {
      lastMinimum = { key: minimumKey, value: minimumHeight(api, input, options) };
    }
    send('minimum', lastMinimum.value);
    const plan = makePlan(api, input, options, exportFiles);
    const summary = {
      ...plan,
      plates: plan.plates.map(p => ({ ...p, pieces: p.pieces.map(({ mesh, ...piece }) => piece) }))
    };
    send('plan', summary);
    if (exportFiles) {
      const { makeFiles } = await import('./exports.js');
      const files = await makeFiles(plan, progress => send('progress', progress));
      send('files', files, [files.zip, files.svg, files.pdf, files.json, ...files.sheets].map(f => f.bytes.buffer));
    }
  } catch (error) {
    console.error(error);
    send('error', error.message || 'Falha ao calcular a peça. Simplifique o contorno e tente novamente.');
  }
};
