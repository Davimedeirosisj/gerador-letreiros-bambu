import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import M from 'manifold-3d/manifold';
import opentype from 'opentype.js';
import {buildCantinho,BOOKS} from '../scripts/cantinho/model.mjs';

test('Cantinho de produção: 66 nomes, encaixes e peças sem interferência',async()=>{
  const api=await M();api.setup();
  const bytes=await readFile(new URL('../node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff',import.meta.url));
  const font=opentype.parse(Uint8Array.from(bytes).buffer),model=buildCantinho(api,font);
  assert.equal(BOOKS.length,66);assert.equal(new Set(BOOKS).size,66);
  assert.deepEqual(model.books.map(b=>b.nome),BOOKS);
  assert.deepEqual(model.interferences,[]);
  assert.equal(model.physicalValidation,false);
  assert.ok(model.books.every(b=>b.altura_letra_mm>=1.8));
  assert.ok(model.parts.filter(p=>p.id.startsWith('L')).length===16);
  for(const part of model.parts){
    assert.ok(part.size[0]<=224&&part.size[1]<=224&&part.size[2]<=240,part.id);
    assert.ok(part.components.length<=4,part.id);
    assert.ok(part.connectedSolids===1||part.id==='J05',part.id+' contém ilhas desconectadas');
    for(const c of part.components){
      assert.ok(c.volume>0&&c.mesh.triVerts.length>0);
      const edges=new Map();
      for(let i=0;i<c.mesh.triVerts.length;i+=3)for(let j=0;j<3;j++){
        const a=c.mesh.triVerts[i+j],b=c.mesh.triVerts[i+(j+1)%3],key=a<b?`${a}/${b}`:`${b}/${a}`;
        const e=edges.get(key)||{n:0,b:0};e.n++;e.b+=a<b?1:-1;edges.set(key,e);
      }
      assert.ok([...edges.values()].every(e=>e.n===2&&e.b===0),part.id+'/'+c.color+' não é fechada/orientada');
    }
  }
});
