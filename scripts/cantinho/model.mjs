import { textOutlines } from '../../site/outlines.js';

export const PALETTE = {
  terracota: '#A94E2B', bege: '#E8D1B2', amarelo: '#D9A42E',
  verde: '#476D3D', marrom: '#543024', pele: '#DCA878'
};
export const BOOKS = [
  'Gênesis','Êxodo','Levítico','Números','Deuteronômio','Josué','Juízes','Rute',
  '1 Samuel','2 Samuel','1 Reis','2 Reis','1 Crônicas','2 Crônicas','Esdras','Neemias','Ester',
  'Jó','Salmos','Provérbios','Eclesiastes','Cantares','Isaías','Jeremias','Lamentações','Ezequiel',
  'Daniel','Oseias','Joel','Amós','Obadias','Jonas','Miqueias','Naum',
  'Habacuque','Sofonias','Ageu','Zacarias','Malaquias','Mateus','Marcos','Lucas','João','Atos',
  'Romanos','1 Coríntios','2 Coríntios','Gálatas','Efésios','Filipenses',
  'Colossenses','1 Tessalonicenses','2 Tessalonicenses','1 Timóteo','2 Timóteo','Tito','Filemom',
  'Hebreus','Tiago','1 Pedro','2 Pedro','1 João','2 João','3 João','Judas','Apocalipse'
];

/** All design coordinates are millimetres; front is -Y, Z is up. */
export function buildCantinho(api, font, { scale = 1, fit = 0.25 } = {}) {
  if (scale < 0.9 || scale > 1.15) throw new Error('Escala de produção permitida: 90% a 115%. Revalidar textos para tamanhos menores.');
  const owned = new Set();
  const K = v => { owned.add(v); return v; };
  const U = a => K(api.Manifold.union(a));
  const box = (s,p=[0,0,0]) => K(K(api.Manifold.cube(s)).translate(p));
  const ball = (p,r) => K(K(K(api.Manifold.sphere(1,40)).scale(r)).translate(p));
  const cylinder = (p,r,h,rTop=r) => K(K(api.Manifold.cylinder(h,r,rTop,40)).translate(p));
  const poly = points => K(api.CrossSection.ofPolygons([points]));
  const rod = (a,b,r) => K(api.Manifold.hull([ball(a,[r,r,r]),ball(b,[r,r,r])]));
  const stroke = (points,r) => U(points.slice(1).map((p,i)=>rod(points[i],p,r)));
  const rr = (w,h,r) => {
    const shapes=[K(K(api.CrossSection.square([w-2*r,h])).translate([r,0])),K(K(api.CrossSection.square([w,h-2*r])).translate([0,r]))];
    for(const x of [r,w-r]) for(const y of [r,h-r]) shapes.push(K(K(api.CrossSection.circle(r,32)).translate([x,y])));
    return K(api.CrossSection.union(shapes));
  };
  const roundedBox = (s,p,r=0.7) => K(K(rr(s[0],s[1],r).extrude(s[2])).translate(p));
  function text(value, height, maxLength=Infinity) {
    const paths=textOutlines(font,value,0).flatMap(g=>g.rings);
    const xy=paths.flat(), xs=xy.map(p=>p[0]), ys=xy.map(p=>p[1]);
    const x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0,h=Math.max(...ys)-y0;
    const s=Math.min(height/h,maxLength/w);
    return {section:K(api.CrossSection.ofPolygons(paths.map(r=>r.map(([x,y])=>[(x-x0)*s,(y-y0)*s])),'NonZero')),w:w*s,h:h*s};
  }
  function frontText(value,h,maxW,p,depth=0.48) {
    const t=text(value,h,maxW);
    return {solid:K(K(K(t.section.extrude(depth)).rotate([90,0,0])).translate(p)),w:t.w,h:t.h};
  }
  const parts=[], joints=[], bookIndex=[], tests=[], assemblySolids=new Map();
  const socketR=1.5+fit;
  const baseFeet=[[28,65],[106,65],[133,48],[173,48],[23,22]];
  const supportNotes='Suporte orgânico apenas onde necessário; inspecionar a prévia. Teste físico pendente.';
  function add(id,label,components,rotation=[0,0,0],batch='estrutura',extra={}) {
    components=components.filter(c=>!c.solid.isEmpty());
    const union=U(components.map(c=>c.solid));
    assemblySolids.set(id,union);
    if(union.status()!=='NoError') throw new Error(`${id}: malha inválida ${union.status()}`);
    const total=K(union.scale(scale)),bounds=total.boundingBox();
    const printTotal=K(total.rotate(rotation)),pb=printTotal.boundingBox();
    const size=pb.max.map((v,i)=>v-pb.min[i]);
    if(size[0]>224||size[1]>224||size[2]>240) throw new Error(`${id}: ultrapassa área de produção: ${size}`);
    const pc=components.map(c=>{
      if(c.solid.status()!=='NoError') throw new Error(`${id}/${c.color}: malha inválida`);
      const assembled=K(c.solid.scale(scale));
      const printed=K(K(K(assembled.rotate(rotation)).translate(pb.min.map(n=>-n))).simplify(0.002));
      return {color:c.color,mesh:printed.getMesh(),assemblyMesh:assembled.getMesh(),volume:assembled.volume(),shells:printed.decompose().map(K).length};
    });
    const printUnion=K(K(printTotal.translate(pb.min.map(n=>-n))).simplify(0.002));
    const part={id,label,rotation,offset:pb.min.map(n=>-n),size,assemblyBounds:bounds,components:pc,batch,
      mesh:printUnion.getMesh(),outline:K(printUnion.project()).toPolygons(),
      nozzle: batch==='livros'||batch==='rosto'||batch==='amostras'?0.2:0.4,
      layer:batch==='livros'||batch==='rosto'||batch==='amostras'?0.1:0.16,
      support:false,connectedSolids:union.decompose().map(K).filter(s=>s.volume()>0.001).length,
      islands:union.decompose().map(K).filter(s=>Math.abs(s.volume())>0.001).map(s=>({volume:s.volume(),bounds:s.boundingBox()})),...extra};
    parts.push(part);return part;
  }
  const C=(color,solid)=>({color,solid});
  const markJoint=(id,male,female,description)=>joints.push({id,male,female,description,diametro_pino_mm:3*scale,diametro_furo_mm:2*socketR*scale,folga_radial_mm:fit*scale});
  try {
    // Hollow tray, floor 3 mm, underside press-fit cover with positive retention lip.
    let base=K(rr(195,95,22).extrude(8));
    base=K(base.subtract(K(K(rr(181,81,15).extrude(5.2)).translate([7,7,-0.2]))));
    base=K(base.subtract(K(K(rr(183,83,16).extrude(1.9)).translate([6,6,-0.2]))));
    for(const p of baseFeet) base=K(base.subtract(cylinder([p[0],p[1],4.4],socketR,4.1)));
    // A fingernail recess opens the service cover without tools.
    base=K(base.subtract(box([12,10,1.8],[91.5,0,-0.1])));
    add('B01','Bandeja oval oca', [C('terracota',base)],[180,0,0]);
    const cover=K(K(rr(182.5,82.5,15.75).extrude(1.6)).translate([6.25,6.25,0.1]));
    add('B02','Tampa inferior por encaixe',[C('terracota',cover)]);

    // Shelves printed with the continuous back on the bed. No horizontal bridges.
    let shelf=U([box([108,3,145],[12,67,8]),box([108,28,3],[12,42,8]),box([3,28,145],[12,42,8]),box([3,28,145],[117,42,8]),
      ...[11,44,77,110,143].map(z=>box([102,28,3],[15,42,z]))]);
    const archPoints=[[10,145],[122,145],[122,155],[119,159],[113,159],[110,164],[100,164],
      [95,169],[85,169],[80,174.9],[52,174.9],[46,169],[35,169],[30,164],[20,164],[17,159],[10,159]];
    const header=K(K(K(poly(archPoints).extrude(4)).rotate([90,0,0])).translate([0,46,0]));
    shelf=U([shelf,header,box([108,8,6],[12,44,144])]);
    for(const [x,y] of baseFeet.slice(0,2)) {shelf=U([shelf,cylinder([x,y,5],1.5,3.4)]);markJoint(`F-${x}`,'E01','B01',`Estante / pino em X=${x}`);}
    // Header letters are co-printed in a shallow pocket; not floating loose glyphs.
    const ht=frontText('JESUS',11,77,[28,42.5,153],0.55);
    shelf=K(shelf.subtract(ht.solid));
    add('E01','Estante com prateleiras e placa JESUS',[C('terracota',shelf),C('bege',ht.solid)],[-90,0,0],'estante',{support:true,supportNotes:'Apoio localizado sob os dois pinos da base; preservar as letras voltadas para cima.'});

    // 66 exact titles in 16 rigid modules; rear rails join adjacent books.
    const rows=[BOOKS.slice(0,17),BOOKS.slice(17,34),BOOKS.slice(34,50),BOOKS.slice(50)];
    const bottom=[113,80,47,14];
    let seq=0;
    rows.forEach((names,row)=>{
      const pitch=101/names.length;
      let start=0;
      [4,4,4,names.length-12].forEach((count,module)=>{
        const xStart=15.5+start*pitch, bodies=[],gold=[],letters=[];
        const rail=box([count*pitch-0.4,1.4,6],[xStart,57.6,bottom[row]+2]);
        bodies.push(rail);
        const moduleNames=[];
        for(let j=0;j<count;j++) {
          const title=names[start+j],index=seq++,x=15.5+(start+j)*pitch,bz=bottom[row],bw=pitch-0.4;
          const bh=28+((start+j)%3)*0.7;
          let book=roundedBox([bw,16,bh],[x,43,bz],0.55);
          // Long titles retain their aspect ratio, fitted inside a 26 mm spine.
          const t=text(title,2.65,26);
          const glyphs=K(K(K(K(t.section.extrude(0.5)).rotate([0,0,90])).rotate([90,0,0])).translate([x+bw/2+t.h/2,43.48,bz+(bh-t.w)/2]));
          book=K(book.subtract(glyphs));
          if(index%7===4) {
            // The gold is a spine inlay, not an entire full-depth book: colour
            // changes are limited to the last 0.8 mm of this face-up print.
            const spine=K(book.intersect(box([bw+0.2,0.9,bh+0.2],[x-0.1,42.9,bz-0.1])));
            gold.push(spine);bodies.push(K(book.subtract(spine)));
          } else bodies.push(book);
          letters.push(glyphs);
          moduleNames.push(title);
          bookIndex.push({numero:index+1,nome:title,prateleira:row+1,modulo:`L${row+1}${module+1}`,altura_letra_mm:t.h*scale,comprimento_texto_mm:t.w*scale});
        }
        add(`L${row+1}${module+1}`,`Livros P${row+1} M${module+1}: ${moduleNames.join(' / ')}`,
          [C('bege',U(bodies)),...(gold.length?[C('amarelo',U(gold))]:[]),C('marrom',U(letters))],[-90,0,0],'livros',{titles:moduleNames});
        start+=count;
      });
    });

    // Rocker sides: continuously connected profiles, not separate unjoined sticks.
    const rocker=[];
    for(let i=0;i<=32;i++){const y=17+49*i/32;rocker.push([y,10+0.009*(y-41.5)**2]);}
    const sideProfile=[...rocker,...rocker.slice().reverse().map(([y,z])=>[y,z+3.2])];
    const side=(x)=>{
      let s=K(K(K(poly(sideProfile).extrude(3.2)).rotate([90,0,90])).translate([x,0,0]));
      // Extruded YZ panels with the same thickness direction as the rockers.
      const yz=(points)=>K(K(K(poly(points).extrude(3.2)).rotate([90,0,90])).translate([x,0,0]));
      s=U([s,yz([[23,13],[27,13],[34,39],[30,42]]),yz([[54,13],[59,14],[56,39],[52,39]]),
        yz([[51,37],[55,37],[62,102],[58,103]]),yz([[27,39],[55,39],[55,43],[27,43]]),
        yz([[28,42],[31,42],[31,57],[28,57]]),yz([[27,55],[57,55],[57,59],[27,59]])]);
      // Registered slots in the upright sides for seat/back cross panels.
      s=K(s.subtract(box([4.2,14.5,3.6],[x-0.5,33.75,38.7])));
      return s;
    };
    add('C01','Cadeira lateral esquerda',[C('terracota',side(128))],[0,90,0],'cadeira');
    add('C02','Cadeira lateral direita',[C('terracota',side(171))],[0,90,0],'cadeira');
    let seat=roundedBox([39.8,25,3.2],[131.2,28,39],1);
    seat=U([seat,box([3.2,14,3.0],[128.4,34,39]),box([3.2,14,3.0],[170.6,34,39])]);
    // Seat has two figure registration holes, inserted from above.
    for(const x of [143,159]) seat=K(seat.subtract(cylinder([x,43,38.8],socketR,4)));
    add('C03','Cadeira assento com linguetas',[C('terracota',seat)]);
    const back=K(K(roundedBox([39.6,3.2,62],[131.4,54.6,40],1.2)).rotate([0,0,0]));
    add('C04','Cadeira encosto',[C('terracota',back)],[-90,0,0],'cadeira');
    const chairPins=baseFeet.slice(2,4);
    // Crossbar blocks engage the base and underside of each rocker side.
    for(let i=0;i<2;i++) {
      const [x,y]=chairPins[i];
      const foot=K(U([box([8,11,3.5],[x-4,y-5.5,8]),cylinder([x,y,5],1.5,3.4)]).subtract(side(i===0?128:171)));
      add(`C0${i+5}`,`Cadeira sapata de fixação ${i+1}`,[C('terracota',foot)],[0,0,0],'estrutura',{support:true,supportNotes:'Suporte sob a sapata ao redor do pino; remover antes da montagem.'});
      markJoint(`C-${i}`,'C0'+(i+5),'B01','Sapata da cadeira / base; colar a face superior sob o balanço.');
    }
    joints.push({id:'C-assento',male:'C03',female:['C01','C02'],folga_total_mm:0.6*scale,description:'Linguetas do assento nas laterais. Encosto colado nas faces internas dos montantes.'});

    // Hands have actual matching sockets in the sleeves and relieved pockets
    // around the Bible, instead of intersecting neighbouring printed parts.
    const bibleEnvelope=roundedBox([26.2,3.2,18.2],[137.9,19.2,51.9],0.7);
    const palms=[137,165].map((x,i)=>K(U([ball([x,22,57],[3.4,3,4.5]),rod([x,25,58],[x+(i?-1:1)*2,27,59],2.7)]).subtract(bibleEnvelope)));
    // Figure sculpt: connected sitting robe, folds, sleeves and keyed joints.
    let robe=U([K(api.Manifold.hull([ball([151,40,61],[13.2,10.5,18]),ball([151,33,39],[17,16,12])])),
      K(api.Manifold.hull([ball([151,31,40],[17,15,11]),ball([151,24,23],[20,16,5])])),
      ball([151,40,79],[8,7,5]),
      rod([139,38,69],[136,27,61],4.4),rod([163,38,69],[166,27,61],4.4)]);
    // Flat hidden seat contact (sitting at Z=42.2); the skirt hangs in front.
    robe=K(robe.subtract(box([70,30,45],[118,36,0])));
    robe=K(robe.subtract(box([45.8,25.2,3.5],[128.2,27.9,38.8])));
    // Sculpted fold channels, conservative widths for FDM.
    for(const x of [137,143,150,157,164]) robe=K(robe.subtract(stroke([[x,7.8,23],[x+0.5,10,29],[x+1,12,34],[x+1,14,38]],0.65)));
    robe=U([robe,box([25,10,4.5],[138.5,38,42.2]),cylinder([143,43,39.3],1.5,3.2),cylinder([159,43,39.3],1.5,3.2)]);
    const neckHole=cylinder([151,40,74],socketR,10);
    robe=K(robe.subtract(neckHole));
    // Gold sash follows the outer chest and skirt, bonded in a shallow inlay.
    const sashBand=K(K(K(poly([[161,78],[156,78],[146,53],[146,44],[155,19],[161,19],[152,44],[152,53]]).extrude(80)).rotate([90,0,0])).translate([0,80,0]));
    const frontSkin=K(robe.subtract(K(robe.translate([0,2,0]))));
    const sash=K(frontSkin.intersect(sashBand));
    robe=K(robe.subtract(sash));
    for(const palm of palms)robe=K(robe.subtract(palm));
    add('J01','Jesus túnica sentada com faixa',[C('bege',robe),C('amarelo',sash)],[-90,0,0],'figura',{support:true,supportNotes});
    markJoint('J-assento','J01','C03','Dois pinos sob a túnica no assento da cadeira.');

    let face=U([ball([151,37,100],[12,10,14.5]),ball([151,26.5,99],[2.5,3,3.4]),
      ball([139.5,37,100],[2.3,3,4]),ball([162.5,37,100],[2.3,3,4]),cylinder([151,40,84],5,6)]);
    face=U([face,cylinder([151,40,75],1.5,9.3)]);
    // A closed hair shell; front opening exposes skin rather than overlapping it.
    let hair=U([ball([151,39,104],[14,12,15]),ball([138,41,94],[4.2,7,10]),ball([164,41,94],[4.2,7,10])]);
    hair=K(hair.subtract(box([23,30,23],[139.5,10,91])));
    hair=U([hair,ball([151,27.4,91],[9,2.7,4.8]),rod([140,29,96],[144,27.5,91],2.5),rod([162,29,96],[158,27.5,91],2.5),
      ball([145.5,30,113.5],[7,4,3]),ball([157,30,114],[7,4,3]),ball([151,28,90],[6,3.5,5]),
      stroke([[138.4,37,107],[136.4,37,100],[138,37,94]],2.7),stroke([[163.6,37,107],[165.6,37,100],[164,37,94]],2.7)]);
    // Eyelids and eyebrows follow the ellipsoid surface and sink into it.
    for(const side of [-1,1]) {
      const cx=151+side*4.5;
      hair=U([hair,stroke([[cx-1.9,28.4,103],[cx,27.8,104],[cx+1.9,28.4,103]],0.55),
        stroke([[cx-2.2,30,108],[cx,29.4,109],[cx+2.2,30,108]],0.7)]);
    }
    // Carve fine, printable grooves into the scalp instead of unsupported hair strands.
    for(const sign of [-1,1]) for(let i=0;i<3;i++) hair=K(hair.subtract(stroke([[151+sign*(3+i*2),33,117-i],[151+sign*(8+i),35,114-i],[151+sign*(12+i*0.3),38,108-i*2]],0.5)));
    const smile=stroke([[147.5,25.6,94],[151,24.7,92.8],[154.5,25.6,94]],0.65);
    hair=K(hair.subtract(smile));
    const faceKeep=U([K(face.subtract(hair)),smile]);
    add('J02','Jesus rosto cabelo barba e pescoço',[C('pele',faceKeep),C('marrom',hair)],[-90,0,0],'rosto',{support:true,supportNotes});
    markJoint('J-pescoco','J02','J01','Pino no pescoço / furo no topo da túnica.');
    for(const [i,x] of [137,165].entries()) {
      const palm=palms[i];
      add(`J0${i+3}`,`Jesus mão ${i===0?'esquerda':'direita'}`,[C('pele',palm)],[-90,0,0],'rosto',{support:true,supportNotes:'Colar o punho na manga e a palma na Bíblia; apoio removível pode ser necessário.'});
    }
    const feet=U([roundedBox([8,13,2.5],[140,14,14],2),roundedBox([8,13,2.5],[154,14,14],2)]);
    const toes=K(U([ball([144,17,17],[3.6,5,2]),ball([158,17,17],[3.6,5,2])]).subtract(U([robe,sash])));
    add('J05','Jesus pés e sandálias',[C('marrom',K(feet.subtract(toes))),C('pele',toes)],[0,0,0],'rosto');
    let bible=roundedBox([26,3,18],[138,19.3,52],0.7);
    const pages=box([23,1.8,15],[139.5,20.5,53.5]);
    const cross=U([box([1.6,0.6,9],[150.2,18.9,57]),box([6.8,0.6,1.6],[147.6,18.9,62])]);
    bible=K(bible.subtract(U([pages,cross])));
    add('J06','Bíblia com páginas e cruz',[C('marrom',bible),C('bege',pages),C('amarelo',cross)],[-90,0,0],'livros');

    const potPos=[23,22];
    let pot=U([cylinder([23,22,8],8.5,16,10),cylinder([23,22,22],10.7,3.5)]);
    pot=K(pot.subtract(cylinder([23,22,12],7.5,16,8.3)));
    pot=U([pot,cylinder([23,22,5],1.5,3.4)]);
    pot=K(pot.subtract(cylinder([23,22,9],socketR,5)));
    add('V01','Vaso com encaixe na base',[C('verde',pot)],[0,0,0],'planta',{support:true,supportNotes});
    markJoint('V-base','V01','B01','Pino sob o vaso / base.');
    let plant=cylinder([23,22,9.2],1.5,3.2);
    plant=U([plant,cylinder([23,22,12],7.1,2),cylinder([23,22,13],2.2,22)]);
    for(let i=0;i<7;i++) {
      const ang=i*137.5*Math.PI/180,z=25+i*2.5;
      const tip=[23+Math.cos(ang)*12,22+Math.sin(ang)*10,z+9];
      const leaf=K(K(K(api.Manifold.sphere(1,32)).scale([3.8,1.5,9])).rotate([25,30,i*137.5]));
      const placed=K(leaf.translate([(23+tip[0])/2,(22+tip[1])/2,z+4]));
      plant=U([plant,rod([23,22,z-5],[(23+tip[0])/2,(22+tip[1])/2,z+4],1.2),placed]);
    }
    add('V02','Planta com folhas espessas',[C('verde',plant)],[0,0,0],'planta',{support:true,supportNotes});
    markJoint('V-folhagem','V02','V01','Pino sob a planta / furo no fundo do vaso.');

    // Physical fit coupon with four diametral clearances; printed before full production.
    let coupon=box([65,18,4]);
    [0.3,0.4,0.5,0.6].forEach((clearance,i)=>{
      coupon=K(coupon.subtract(cylinder([10+i*15,9,-0.1],(3+clearance)/2,4.2)));
      tests.push({furo:i+1,diametro_mm:3+clearance,folga_diametral_mm:clearance});
    });
    add('T01','Amostra de folgas: 0,3 / 0,4 / 0,5 / 0,6 mm',[C('terracota',coupon)],[0,0,0],'amostras',{sample:true,nozzle:0.4,layer:0.16});
    add('T02','Pino de teste de 3 mm',[C('terracota',U([cylinder([7,7,0],6,2),cylinder([7,7,1.8],1.5,8)]))],[0,0,0],'amostras',{sample:true,nozzle:0.4,layer:0.16});
    for(const [i,id] of ['L11','L12','L21','L41'].entries()) {
      const original=parts.find(p=>p.id===id);
      parts.push({...original,id:`T0${i+3}`,label:`Amostra dos nomes: ${original.titles.join(' / ')}`,batch:'amostras-livros',sample:true,sourcePart:id});
    }
    const interferences=[];
    const physical=[...assemblySolids.entries()].filter(([id])=>!id.startsWith('T'));
    for(let i=0;i<physical.length;i++)for(let j=i+1;j<physical.length;j++) {
      const [idA,a]=physical[i],[idB,b]=physical[j],ba=a.boundingBox(),bb=b.boundingBox();
      if(ba.min.some((v,k)=>v>=bb.max[k]-0.00001)||bb.min.some((v,k)=>v>=ba.max[k]-0.00001))continue;
      const overlap=K(a.intersect(b)).volume();
      if(overlap>0.01)interferences.push({parts:[idA,idB],volume_mm3:overlap});
    }
    return {version:'2.0.0',units:'mm',dimensions:[195*scale,175*scale,95*scale],scale,fit,parts,joints,books:bookIndex,fitCoupon:tests,
      interferences,
      physicalValidation:false,sourceImage:'cantinho-com-jesus-livros-nomeados-v2.png',
      notes:['Edição bíblica com 66 livros (cânon protestante).','Não há LED nem fonte elétrica nesta versão.','Encaixes, leitura dos títulos e estabilidade exigem amostra física.']};
  } finally {for(const s of owned)s.delete();}
}
