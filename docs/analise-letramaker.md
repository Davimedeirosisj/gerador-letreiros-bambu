# Análise funcional do LetraMaker

Esta análise foi feita sobre a página pública `https://letramaker.comunicacao3d.com/`
com o Reverse Engineer Anything, em uma reprodução controlada no Chromium.

## Observações

- A página apresenta um fluxo de editor: carregar SVG, digitar texto, escolher estilo,
  editar parâmetros, revisar camadas, usar predefinições e exportar.
- O site informa que aceita SVG e oferece um editor vetorial separado para vetorizar
  ou preparar o logo antes de enviá-lo ao editor.
- A captura em 390 × 844 px exibiu o aviso de melhor experiência em computador. Isso
  foi tratado como uma oportunidade de produto: no nosso sistema o fluxo principal
  continua acessível no celular, com campos grandes e geração no navegador.
- A estrutura observada inclui uma cena 3D e módulos de contorno/exportação. A captura
  não prova quais parâmetros internos são usados para cada malha, portanto esses
  detalhes foram considerados desconhecidos e não foram copiados.

Evidence do REA: `ev_69a9446063de6d9d672e0ffdb138c533555cf40632d378ac7609547d8039b0fa`.

## Implementação própria no Gerador de Letreiros Bambu

O nosso fluxo agora organiza as ideias equivalentes em uma implementação independente:

- entrada por texto, SVG ou PNG vetorizado;
- predefinições rápidas para fachada, painel luminoso, halo, canal de LED e relevo;
- parâmetros de profundidade, proporção, folga, bico, materiais, tampa/difusor e fita LED;
- mapa visual das mesas da A1 com letra, parte e função de cada peça;
- legenda de camadas para separar corpo, tampa/difusor, relevo e emendas;
- exportação local de ZIP, 3MF por mesa, STL, SVG, PDF e JSON;
- avisos não bloqueantes quando o LED, a folga ou o uso externo exigirem revisão.

As predefinições são decisões do nosso produto, não uma cópia da interface ou do código
do LetraMaker. O objetivo é reduzir o número de decisões que um usuário iniciante precisa
tomar sem esconder os ajustes técnicos.

## Limites conhecidos

A observação pública não confirma o comportamento de áreas autenticadas, nem todos os
formatos de arquivo e regras comerciais do serviço. O motor do nosso sistema continua
precisando de conferência no Bambu Studio antes da impressão, especialmente para fita LED,
passagem de fios, folga real e montagem da tampa.
