import {zipSync,strToU8} from 'fflate';
import {xml} from '../../site/exports.js';

/** Standard 3MF with component hierarchy and Bambu extruder assignments. */
export function encodePlate(plate,palette){
  let next=10;const resources=[],configs=[],items=[];
  for(const part of plate.parts){
    const children=[],sub=[];
    for(const c of part.components){
      const id=next++,v=c.mesh.vertProperties,t=c.mesh.triVerts,n=c.mesh.numProp,vs=[],ts=[];
      for(let j=0;j<v.length;j+=n)vs.push(`<vertex x="${v[j]}" y="${v[j+1]}" z="${v[j+2]}"/>`);
      for(let j=0;j<t.length;j+=3)ts.push(`<triangle v1="${t[j]}" v2="${t[j+1]}" v3="${t[j+2]}"/>`);
      const color=plate.colors.indexOf(c.color);
      resources.push(`<object id="${id}" type="model" name="${xml(part.id+' '+c.color)}" pid="1" pindex="${color}"><mesh><vertices>${vs.join('')}</vertices><triangles>${ts.join('')}</triangles></mesh></object>`);
      children.push(`<component objectid="${id}"/>`);
      sub.push(`<part id="${id}" subtype="normal_part"><metadata key="name" value="${xml(part.id+' '+c.color)}"/><metadata key="extruder" value="${color+1}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><mesh_stat face_count="${t.length/3}" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/></part>`);
    }
    const id=next++;
    resources.push(`<object id="${id}" type="model" name="${xml(part.id+' '+part.label)}"><components>${children.join('')}</components></object>`);
    items.push(`<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${part.position[0]} ${part.position[1]} 0"/>`);
    configs.push(`<object id="${id}"><metadata key="name" value="${xml(part.id+' '+part.label)}"/><metadata key="extruder" value="1"/>${sub.join('')}</object>`);
  }
  const bases=plate.colors.map(c=>`<base name="PLA ${c}" displaycolor="${palette[c]}FF"/>`).join('');
  return zipSync({
    '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels':strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model':strToU8(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">PalavraLume</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">Cantinho com Jesus SolidCraft / Mesa ${plate.number}</metadata><resources><basematerials id="1">${bases}</basematerials>${resources.join('')}</resources><build>${items.join('')}</build></model>`),
    'Metadata/model_settings.config':strToU8(`<?xml version="1.0" encoding="UTF-8"?><config>${configs.join('')}<plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value="${plate.batch}"/><metadata key="locked" value="false"/></plate><assemble/></config>`),
    'Metadata/project_settings.config':strToU8(JSON.stringify({printer_model:'Bambu Lab A1',printer_variant:String(plate.nozzle),printer_settings_id:`Bambu Lab A1 ${plate.nozzle} nozzle`,nozzle_diameter:[String(plate.nozzle)],filament_colour:plate.colors.map(c=>palette[c]),extruder_colour:plate.colors.map(c=>palette[c]),filament_type:plate.colors.map(()=>'PLA'),filament_settings_id:plate.colors.map(()=>`Generic PLA @BBL A1${plate.nozzle===0.2?' 0.2 nozzle':''}`)}))
  },{level:4});
}
