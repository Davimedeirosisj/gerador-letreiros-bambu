# Cantinho com Jesus - edição de produção V2

Projeto autoral da PalavraLume: bandeja 195 × 95 mm, altura total 175 mm,
estante com os 66 livros do cânon protestante, cadeira, Jesus, Bíblia e vaso.
A arte conceitual e a renderização técnica têm funções diferentes. As imagens
`montagem-real-frente.png` e `montagem-explodida-real.png` mostram as malhas
efetivamente fornecidas, não uma previsão gerada por IA.

## Antes de produzir

1. Leia o manual e confira os bicos físicos: 0,4 mm para estruturas; 0,2 mm
   para livros, rosto, mãos e amostras de texto.
2. Imprima primeiro as mesas 9 e 10. Teste os furos de folga e leia os títulos.
3. Só depois imprima as mesas 1 a 8. Remova suportes e monte a seco.
4. Cole os contatos sem pinos somente após conferir alinhamento e estabilidade.

O arquivo não foi impresso fisicamente neste trabalho. A validação digital
não comprova tolerância, aparência ou resistência da peça real.

## Conteúdo

- `3mf-a1-fatiado`: dez projetos A1 com cores, posicionamento e G-code.
- `3mf-geometria`: malhas organizadas para refatiar.
- `stl/<ID>-completa.stl`: conjunto sem informação de cor.
- `stl/<ID>/<ID>-<cor>.stl`: volumes por cor, na posição relativa de impressão.
  Importe os arquivos por cor juntos como partes de um único objeto.
- `projeto.json`: dimensões, cores, IDs, encaixes, títulos e arranjo das mesas.
- `livros.csv`: ordem dos 66 nomes e localização de cada módulo.
- `cantinho-com-jesus-editavel.blend`: montagem editável com coleções por ID.
- `fontes-editaveis`: gerador e scripts de verificação/renderização/manual.
- `relatorio-fatiamento.json` e `validacao-malhas.json`: evidências dos testes.

Esta edição não contém LED, componentes elétricos nem canal de iluminação.

## Gerar novamente

No diretório `fontes-editaveis`, instale Node.js 24 ou superior e execute:

```text
npm install
node scripts/cantinho/build.mjs <pasta-de-saida> [escala] [folga-por-lado]
```

Exemplo: escala `1` e folga `0.25` reproduzem a geometria nominal. A escala
permitida é de 0,9 a 1,15. A alteração exige novo fatiamento e nova amostra.

Para fatiar, forneça o executável de uma instalação local do Bambu Studio:

```text
node scripts/cantinho/slice.mjs <pasta-de-saida> <bambu-studio.exe>
```

O executável precisa incluir os perfis da Bambu Lab A1. Os relatórios conferem
modelo da impressora, bico, área de 256 mm e ferramentas de cor no G-code.

Para renderizar e salvar a fonte Blender:

```text
blender --background --python scripts/cantinho/render.py -- <pasta-de-saida>
```

O manual usa Python, ReportLab e Arial. Ajuste o caminho da fonte em sistemas
que não sejam Windows. A fonte Barlow Semi Condensed usada nos livros está
acompanhada da licença SIL Open Font License.
