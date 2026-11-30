# Validação — PalavraLume / Sinal

Direção A aprovada pelo usuário e aplicada ao site, metadados, ícones e cores do guia PDF de produção. Arte de marca entregue em SVG com texto em curvas e PNG; guia de uso em HTML imprimível. Os estudos anteriores permanecem no comparador histórico.

## Verificações executadas

- Cinco testes de produção aprovados: geração de STL/3MF, malhas, divisão/mesas, avisos de LED e entrada SVG.
- Build de produção concluído.
- Logo: auditoria heurística do símbolo 100/100, assinaturas horizontal/vertical 92/100. O aviso de complexidade das assinaturas vem do número de pontos das letras convertidas em curvas; não é certificação de corte ou impressão.
- Capturas Chrome em 1440 × 900 e 390 × 844; verificação final sem alertas de contraste/tamanho de texto, console, imagem ou transbordamento nas capturas. Não substitui auditoria completa de acessibilidade.
- Revisão visual independente: agente `01a22a4d-be81-7d03-bbbc-69ad96ac9fa0`; sem bloqueadores nas capturas. Sugestões atendidas: configurador mais próximo do topo e exemplo visual “LUME” em português.
- Fluxo no Chrome via Playwright, viewport 390 × 844: GLOW com largura 300 mm, proporção automática, geração concluída em 2 mesas. Download real `glow-fabricacao.zip`, sem falha de download. O teste verificou o fluxo do navegador; não foi feita nova impressão nem teste físico na Bambu.
- A ferramenta de captura apresentou problemas para calcular a posição do clique no formulário; o fluxo foi repetido com Playwright, com preenchimento, saída do campo e clique reais. Nenhum erro funcional foi reproduzido nessa execução.

## Evidências locais

`E:\Codex\Entregas\PalavraLume\marca-sinal\final\` — capturas e relatório automático.

`E:\Codex\Entregas\PalavraLume\marca-sinal\resultado-geracao-mobile.png` — resultado da geração.

`E:\Codex\Entregas\PalavraLume\marca-sinal\teste-producao.zip` — download de teste.

`E:\Codex\Entregas\PalavraLume\palavralume-kit-sinal.zip` — kit de marca.

Limites: cores RGB; sem prova CMYK/Pantone, teste físico de fabricação ou registro de marca. Guia de marca em `/marca/`, configurador na raiz. Os arquivos de marca não são modelos 3D.
