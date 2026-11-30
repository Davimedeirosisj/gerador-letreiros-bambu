"""Build the illustrated assembly manual from the same manifest as the 3MFs."""
import json,sys,html,math
from pathlib import Path
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Image,Table,TableStyle,PageBreak,Flowable,KeepTogether
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4

folder=Path(sys.argv[1]);p=json.loads((folder/'projeto.json').read_text(encoding='utf-8'))
edition='V3 / SolidCraft' if str(p.get('version','')).startswith('3') else 'V2'
reports=[]
for plate in p['plates']:
    file=folder/f"relatorio-fatiamento-mesa-{plate['number']:02d}.json"
    if file.exists(): reports.append(json.loads(file.read_text(encoding='utf-8')))
report={r['mesa']:r for r in reports}
pdfmetrics.registerFont(TTFont('Arial','C:/Windows/Fonts/arial.ttf'));pdfmetrics.registerFont(TTFont('Arial-Bold','C:/Windows/Fonts/arialbd.ttf'))
pdfmetrics.registerFontFamily('Arial',normal='Arial',bold='Arial-Bold')
dark=colors.HexColor('#163c36');gold=colors.HexColor('#D9A42E');gray=colors.HexColor('#eef1ec')
styles=getSampleStyleSheet()
for name in ['Normal','BodyText','Heading1','Heading2','Heading3']:
    styles[name].fontName='Arial';styles[name].textColor=dark
styles['Normal'].fontSize=10;styles['Normal'].leading=14
styles['Heading1'].fontName='Arial-Bold';styles['Heading1'].fontSize=23;styles['Heading1'].leading=28
styles['Heading2'].fontName='Arial-Bold';styles['Heading2'].fontSize=15;styles['Heading2'].leading=19
styles.add(ParagraphStyle('Small',fontName='Arial',fontSize=8,leading=11,textColor=dark))
styles.add(ParagraphStyle('TitleBig',fontName='Arial-Bold',fontSize=30,leading=35,textColor=dark,spaceAfter=15))
styles.add(ParagraphStyle('TH',parent=styles['Small'],textColor=colors.white,fontName='Arial-Bold'))
E=lambda s:html.escape(str(s))
def para(s,style='Normal'):
    if edition.startswith('V3'):
        s=s.replace('parâmetro fit no código-fonte','parâmetro folga no SolidCraft')
        if s.startswith('cantinho-com-jesus-editavel.blend:'):
            s='Cantinho-com-Jesus-SolidCraft.sc: montagem editável no SolidCraft. CAD: estruturas nativas e STEP. cantinho-solidcraft-reproduzir.json: receita para reconstruir o projeto. projeto.json: dimensões, encaixes, nomes, cores e posições.'
    return Paragraph(s,styles[style])
def image(file,w,h):
    img=Image(str(folder/file));s=min(w/img.imageWidth,h/img.imageHeight);img.drawWidth=img.imageWidth*s;img.drawHeight=img.imageHeight*s;return img
def table(rows,widths,padding=6):
    data=[[para(E(c),'TH' if i==0 else 'Small') for c in row] for i,row in enumerate(rows)]
    t=Table(data,colWidths=widths,repeatRows=1,hAlign='LEFT')
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),dark),('TEXTCOLOR',(0,0),(-1,0),colors.white),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),7),('RIGHTPADDING',(0,0),(-1,-1),7),('TOPPADDING',(0,0),(-1,-1),padding),('BOTTOMPADDING',(0,0),(-1,-1),padding),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,gray]),('LINEBELOW',(0,0),(-1,0),.5,gold)]))
    return t
class PlateMap(Flowable):
    def __init__(self,plate,size=370):self.plate=plate;self.width=size;self.height=size
    def draw(self):
        c=self.canv;s=self.width/256
        c.setFillColor(colors.HexColor('#f3f4ef'));c.setStrokeColor(dark);c.rect(0,0,self.width,self.height,fill=1)
        for n in range(0,257,32):
            c.setStrokeColor(colors.HexColor('#d5dcd4'));c.setLineWidth(.3);c.line(n*s,0,n*s,self.height);c.line(0,n*s,self.width,n*s)
        for id in self.plate['parts']:
            part=next(x for x in p['parts'] if x['id']==id);x,y=part['position']
            c.setFillColor(colors.HexColor(p['palette'][part['components'][0]['color']]));c.setStrokeColor(dark);c.setLineWidth(.35)
            path=c.beginPath()
            for ring in part['outline']:
                if not ring:continue
                path.moveTo((x+ring[0][0])*s,(y+ring[0][1])*s)
                for vx,vy in ring[1:]:path.lineTo((x+vx)*s,(y+vy)*s)
                path.close()
            c.drawPath(path,fill=1,stroke=1,fillMode=0)
            tx=(x+part['size'][0]/2)*s;ty=(y+part['size'][1]/2)*s
            c.setFillColor(colors.white);c.roundRect(tx-13,ty-6,26,12,3,fill=1,stroke=0);c.setFillColor(dark);c.setFont('Arial-Bold',8);c.drawCentredString(tx,ty-2.5,id)
        if len(self.plate['colors'])>1:
            c.setStrokeColor(gold);c.setFillColor(colors.HexColor('#f5e2ab'));c.rect(190*s,190*s,25*s,25*s,fill=1);c.setFillColor(dark);c.setFont('Arial',7);c.drawCentredString(202.5*s,202*s,'PURGA')
story=[para('PalavraLume','Heading2'),para('Cantinho<br/>com Jesus','TitleBig'),para('Guia de impressão e montagem - edição de produção '+edition),Spacer(1,12),image('montagem-real-frente.png',490,480),Spacer(1,10),para('195 × 175 × 95 mm | 66 livros | Bambu Lab A1 Combo','Heading2'),para('A imagem acima foi renderizada a partir das malhas deste pacote. Encaixes, acabamento e leitura dos nomes ainda precisam de uma amostra física.','Small'),PageBreak()]
story += [para('Comece pelas amostras','Heading1'),para('1. Confirme o bico instalado. Use 0,4 mm para as estruturas e 0,2 mm para livros, rosto e mãos. O perfil do arquivo precisa corresponder ao bico físico.'),Spacer(1,9),para('2. Imprima primeiro a mesa 9: T01 é a régua de folgas e T02 é o pino de teste. Da esquerda para a direita, os furos têm 3,3 / 3,4 / 3,5 / 3,6 mm. O projeto usa pino de 3 mm e furo de 3,5 mm (folga de 0,25 mm por lado).'),Spacer(1,9),para('3. Imprima a mesa 10 para conferir nomes curtos, acentos e títulos longos. Os módulos incluem Gênesis, Êxodo, Deuteronômio, Jó e 1/2 Tessalonicenses. Confira a leitura com a peça na mão, não somente na tela.'),Spacer(1,9),para('4. Se os encaixes exigirem força ou ficarem soltos, ajuste o parâmetro fit no código-fonte e regenere o projeto. Não diminua o conjunto no fatiador: isso também reduz letras, pinos e folgas.'),Spacer(1,9),para('5. Só depois produza as mesas 1 a 8. Mantenha os IDs nas bandejas até concluir a montagem.'),Spacer(1,16),para('Materiais e carregamento','Heading2'),table([['Filamento PLA','Aplicação'],['Terracota','Bandeja, tampa, estante e cadeira'],['Bege','Livros, túnica, páginas e placa'],['Amarelo','Lombadas destacadas, faixa e cruz'],['Marrom','Nomes dos livros, cabelo, barba, Bíblia e sandálias'],['Tom de pele','Rosto, mãos e pés'],['Verde','Vaso e folhagem']],[120,390]),Spacer(1,10),para('As seis cores são utilizadas em rodadas diferentes; cada mesa exige no máximo quatro cores. Confira a ordem dos slots indicada na página da mesa. A cor amarela dos livros é uma camada de lombada, reduzindo as trocas de filamento.'),PageBreak()]
story += [para('Montagem passo a passo','Heading1'),image('montagem-explodida-real.png',500,265),Spacer(1,7)]
steps=[
('1 - Base e estante','B01 fica apoiada com a cavidade para baixo. Faça a montagem a seco dos dois pinos de E01 nos furos traseiros de B01. B02 fecha a cavidade inferior; o recorte frontal permite remover a tampa.'),
('2 - Cadeira','Encaixe as linguetas de C03 nas laterais C01/C02. Cole C04 nas faces internas dos montantes traseiros. Posicione C05/C06 sob os balanços; os pinos das sapatas entram na base. Confira o assento horizontal antes de colar.'),
('3 - Livros','L11 a L14 ficam na prateleira superior; L21 a L24 na segunda; L31 a L34 na terceira; L41 a L44 na inferior. Em cada linha, a sequência dos módulos vai da esquerda para a direita.'),
('4 - Jesus','Encaixe os dois pinos de J01 nos furos de C03. Posicione J05 sob a túnica. Encaixe o pino do pescoço J02 no furo superior de J01. Ajuste J03/J04 nas cavidades das mangas e junto à Bíblia J06.'),
('5 - Vaso e finalização','O pino de V01 entra no furo frontal esquerdo de B01. V02 encaixa no fundo do vaso. Use pequenas quantidades de adesivo adequado a PLA somente após confirmar todos os encaixes e a posição das peças.')]
for title,body in steps:story += [KeepTogether([para(title,'Heading2'),para(body),Spacer(1,7)])]
story += [PageBreak(),para('Arquivos e verificações','Heading1'),para('3mf-a1-fatiado: projetos com perfil A1, cores atribuídas, orientação e fatiamento. Antes de enviar à impressora, confira bico, filamentos, placa e suportes.'),Spacer(1,8),para('3mf-geometria: cópia das malhas organizadas por mesa para refatiar. stl: uma malha completa por conjunto e arquivos separados por cor. STL não armazena cores. Preserve a posição relativa dos arquivos por cor; abra juntos como partes do mesmo objeto.'),Spacer(1,8),para('cantinho-com-jesus-editavel.blend: montagem editável, com coleção por ID e materiais. fontes-editaveis: gerador paramétrico e dependências declaradas. projeto.json: dimensões, encaixes, nomes, cores e posições.'),Spacer(1,8),para('Validação digital: malhas fechadas e orientadas, 66 nomes únicos, limites das mesas, colisões entre peças e perfil/cores do G-code. Validação física: pendente. Esta versão decorativa não contém LED, fonte ou instalação elétrica.'),Spacer(1,12),para('Resumo do fatiamento','Heading2')]
if edition.startswith('V3'):
    story.insert(len(story)-2,para('SolidCraft: abra Cantinho-com-Jesus-SolidCraft.sc. As sete estruturas em CAD/Estruturas-parametricas.sc são corpos nativos editáveis e também estão em STEP. Livros e figura conservam as malhas revisadas. Altere o parâmetro escala para redimensionamento proporcional; a folga dos furos é controlada por folga.','Small'))
rows=[['Mesa','Grupo','Bico','Estimativa','Filamento total']]
for plate in p['plates']:
    r=report.get(plate['number'],{});seconds=r.get('tempo_segundos',0) or 0;grams=sum(f.get('total_used_g',0) for f in r.get('filamentos',[]) or [])
    rows.append([str(plate['number']),plate['batch'],str(plate['nozzle'])+' mm',f'{int(seconds//3600)}h {int(seconds%3600//60):02d}min' if seconds else 'Pendente',f'{grams:.1f} g' if grams else 'Pendente'])
story.append(table(rows,[38,150,60,120,142]));story += [Spacer(1,8),para('As estimativas são do Bambu Studio e incluem as condições do perfil fornecido. A duração e o consumo reais variam com calibração, purga, filamento e ajustes.','Small')]
for plate in p['plates']:
    support='normal automático ajustado' if plate['batch']=='figura' else 'orgânico automático'
    story += [PageBreak(),para(f"Mesa {plate['number']:02d} - {E(plate['batch'])}",'Heading1'),para(f"A1 | bico {plate['nozzle']} mm | camada {plate['layer']} mm | suporte {support if plate['support'] else 'desligado'}"),Spacer(1,7)]
    for i,color in enumerate(plate['colors']):story.append(para(f"Slot {i+1}: PLA {E(color)} ({p['palette'][color]})",'Small'))
    story += [Spacer(1,10),PlateMap(plate,190 if len(plate['parts'])>10 else 370),Spacer(1,10)]
    rows=[['ID','Peça / conjunto']]
    for id in plate['parts']:
        part=next(x for x in p['parts'] if x['id']==id)
        label=part['label']
        if part.get('titles'):label=f"Módulo {id}: {part['titles'][0]} a {part['titles'][-1]}"
        rows.append([id,label])
    story.append(table(rows,[45,465]))
story += [PageBreak(),para('Livros e ordem de montagem','Heading1'),para('66 livros do cânon protestante. Prateleiras numeradas de cima para baixo. Cada nome está modelado na lombada correspondente.'),Spacer(1,10)]
story.append(table([['Nº','Livro','Prateleira','Módulo']]+[[b['numero'],b['nome'],b['prateleira'],b['modulo']] for b in p['books']],[35,280,100,95],4))
def footer(c,doc):
    c.setStrokeColor(gold);c.setLineWidth(.5);c.line(42,35,553,35);c.setFont('Arial',8);c.setFillColor(dark);c.drawString(42,23,'PalavraLume | palavralume@gmail.com | @palavralume3d');c.drawRightString(553,23,str(doc.page))
doc=SimpleDocTemplate(str(folder/'manual-de-impressao-e-montagem.pdf'),pagesize=A4,rightMargin=42,leftMargin=42,topMargin=38,bottomMargin=45,title='PalavraLume - Cantinho com Jesus '+edition,author='PalavraLume')
doc.build(story,onFirstPage=footer,onLaterPages=footer)
print('PDF gravado:',folder/'manual-de-impressao-e-montagem.pdf')
