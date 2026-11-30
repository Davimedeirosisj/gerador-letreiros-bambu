# PalavraLume — Gerador de Letreiros 3D

**Dê forma ao que ilumina.** Identidade aprovada: Sinal (direção A). [Guia e kit da marca](https://davimedeirosisj.github.io/gerador-letreiros-bambu/marca/).

[Abra o configurador](https://davimedeirosisj.github.io/gerador-letreiros-bambu/#configurador).

O configurador processa texto, SVG e PNG monocromático no navegador. Ele mede os contornos, mantém a proporção quando ativada e traduz milímetros para centímetros ou metros. Dá para ajustar as medidas nos campos, pelo controle de largura, arrastando o canto ou usando uma pinça de dois dedos na prévia.

As predefinições rápidas servem como ponto de partida para fachada, painel luminoso,
halo, canal de LED e relevo. Depois de escolher uma delas, todos os campos continuam
editáveis. A legenda de camadas identifica no resultado o corpo, a tampa/difusor, o
relevo e as emendas. A análise funcional que orientou essas melhorias está em
[`docs/analise-letramaker.md`](docs/analise-letramaker.md).

## Produção

1. Escolha letra-caixa frontal, halo, painel, canal para neon ou relevo. Ajuste o bico, os filamentos e a folga.
2. Veja as peças no mapa de mesas. O planejador usa 240 × 240 mm dentro do volume nominal da A1 de 256 × 256 × 256 mm. A divisão é feita sobre os contornos e as malhas. Chapas traseiras são incluídas onde a emenda oferece espaço.
3. Gere e baixe o ZIP. Abra um 3MF por mesa no Bambu Studio, selecione o perfil da A1 e do filamento, confira as camadas e fatie.

O ZIP traz STL por peça, 3MF geométrico por mesa e filamento, gabarito SVG 1:1, manual PDF, configuração JSON e uma montagem SCAD que referencia os STL do pacote. O 3MF geométrico guarda modelos, material visual e posições e precisa ser fatiado. Para letra-caixa iluminada, o corpo deve usar material opaco (por exemplo, PETG preto) e a face/tampa deve usar material translúcido (por exemplo, PETG translúcido branco); eles são exportados em mesas e filamentos separados. O fatiamento local aplica também a cor visual de cada filamento no projeto do Bambu Studio, mas a cor real depende do carretel escolhido. A tampa, a folga e as emendas devem ser conferidas em uma amostra física. O gabarito inclui uma linha de 50 mm para conferir a escala.

Para SVG, converta traços e textos em caminhos preenchidos no editor de vetores. Para PNG, use fundo transparente ou desenho escuro sobre fundo branco. O traçado do PNG é uma aproximação. O software não dimensiona as fixações estruturais de fachadas nem certifica a vedação do letreiro.

Na iluminação, informe a largura real da fita LED. O configurador oferece 5, 8, 10 e 12 mm como referências comuns e aceita outra medida. Se uma letra for estreita demais, o mapa e o briefing mostram o aviso em vermelho; use a peça menor como teste de encaixe e não como medida final sem conferir a fita física.

## Fatiamento local opcional no Windows

É possível fatiar todas as mesas PLA ou PETG com o Bambu Studio via linha de comando para placa **PEI texturizada**. Use o executável da instalação ou o da distribuição ZIP oficial, junto da sua pasta `resources`. O script aplica os perfis herdados de máquina, bico, qualidade e filamento, conserva o arranjo da mesa e confere o perfil resultante. O relatório JSON traz os valores estimados pelo fatiador. Revise o perfil genérico conforme a marca do material e confirme a placa física antes de imprimir. Para outra placa, ABS, ASA ou TPU, escolha os perfis no aplicativo.

```powershell
npm ci
npm run fatiar -- "E:\projetos\letreiro-fabricacao.zip" "E:\projetos\fatiado" "C:\Program Files\Bambu Studio\bambu-studio.exe"
```

Adicione o número da mesa como último argumento para fatiar somente aquela mesa. Use uma pasta de saída diferente ao repetir um teste. Cada mesa ganha um 3MF fatiado e uma pasta de trabalho com os perfis e o diagnóstico da CLI. O envio para a impressora é feito pelo usuário no Bambu Studio. [Documentação da CLI do Bambu Studio](https://github.com/bambulab/BambuStudio/wiki/Command-Line-Usage).

## Desenvolvimento

`npm ci`, `npm run dev`, `npm test` e `npm run build`. Os testes verificam o pacote pequeno, divisão real de GLOW com 900 × 260 mm, encaixe no espaço da mesa, malhas fechadas, traço estreito e estilos. GitHub Actions roda os testes e publica o build estático em `dist/`.
