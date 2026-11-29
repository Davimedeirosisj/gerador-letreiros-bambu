# Gerador de Letreiros Bambu

Site-protótipo e plano de implementação para um sistema que transforma texto ou logo em projetos fabricáveis para a Bambu Lab A1 Combo.

## O que existe neste MVP

- configurador de texto, estilo, dimensões e profundidade;
- cálculo demonstrativo de módulos para a área útil da A1;
- escolha de bico, qualidade, uso interno/externo, filamentos e LED;
- alertas para ASA na A1 aberta e revisão de uso externo;
- tradutor de milímetros para centímetros/meters em linguagem simples;
- redimensionamento direto na prévia por toque ou mouse, usando o puxador no canto;
- botão Gerar projeto com download do briefing em JSON;
- mapa visual de mesas, colunas e letras que atravessam emendas;
- geração de gabarito SVG e fonte paramétrica SCAD junto com o JSON;
- visualização paramétrica no navegador;
- plano de arquitetura, produção, entregáveis e roadmap;
- workflow de GitHub Pages.

## Próxima implementação do produto

1. Entrada de texto e SVG real.
2. Motor geométrico para corpo, face, traseira, LED e encaixes.
3. Divisão em módulos com pinos e placas de emenda.
4. Geração de STL/3MF multi-mesa.
5. Perfis de filamento e atribuição AMS Lite.
6. Fatiamento por Bambu Studio CLI.
7. Estimativas reais de material e tempo.
8. Manual e gabarito 1:1.

## Execução local

Abra `site/index.html` no navegador ou sirva a pasta com qualquer servidor estático.

## Publicação

O GitHub Actions em `.github/workflows/pages.yml` publica a pasta `site/` no GitHub Pages.
