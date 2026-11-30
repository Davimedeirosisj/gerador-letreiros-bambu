# PalavraLume - Cantinho com Jesus / SolidCraft V3

Este projeto foi aberto, modelado e medido no SolidCraft 0.52.0. O programa
foi instalado em formato portátil no disco E:. Não é necessário usar o
aplicativo web ou criar uma conta para abrir os arquivos locais.

## Abrir e editar

Abra `Cantinho-com-Jesus-SolidCraft.sc` no SolidCraft. O conjunto contém
64 corpos, agrupando as peças e suas cores. As sete estruturas abaixo têm
histórico de modelagem nativo, esboços restritos e operações editáveis:

- B01: bandeja oca, rebaixo da tampa e cinco furos.
- B02: tampa inferior.
- C01/C02: laterais da cadeira de balanço.
- C03: assento com linguetas e furos de registro.
- C04: encosto.
- E01: estante, prateleiras, pinos e cavidades das letras JESUS.

Os livros, as letras coloridas e a figura conservam as malhas revisadas da
edição anterior. Importar uma malha não cria retroativamente um histórico
de esboços; o arquivo identifica esses componentes como malhas.

Em Parâmetros, use `escala` para ampliar/reduzir proporcionalmente todo o
conjunto. O valor 1 corresponde a 195 × 175 × 95 mm. Os testes em 0,9 e 1,1
preservaram a proporção de todos os 64 corpos. `largura`, `profundidade` e
`altura` são dimensões derivadas. `folga` controla a folga radial dos furos
estruturais nativos; o valor nominal é 0,25 mm.

Após mudar um parâmetro, exporte e fatie novamente. Não reutilize o G-code
anterior nem diminua as letras abaixo do resultado validado por amostra.

## Arquivos

- `CAD/Estruturas-parametricas.sc`: somente as sete estruturas nativas.
- `CAD/Estruturas-parametricas.step`: sólidos estruturais para intercâmbio CAD.
- `CAD/Base-e-tampa-parametricas.sc` e `.step`: subconjunto da base.
- `CAD/*-solidcraft.stl`: exportações estruturais em coordenadas de montagem.
- `stl/`: conjuntos completos e volumes por cor, orientados para impressão.
- `3mf-a1-fatiado/`: dez mesas fatiadas no perfil Bambu Lab A1.
- `3mf-geometria/`: malhas organizadas por mesa para refatiar.
- `malhas-montagem/`: componentes coloridos usados pela montagem SolidCraft.
- `cantinho-solidcraft-reproduzir.json`: receita portátil do projeto.
- `manual-de-impressao-e-montagem.pdf`: ordem dos componentes, cores e mesas.
- `verificacao-solidcraft.json`: medidas, testes de escala e fatiamento.

O STEP contém os sólidos estruturais nativos. As figuras e os livros em malha
estão na montagem `.sc` e nos arquivos de impressão, não nesse STEP estrutural.

Para reproduzir a montagem, preserve as pastas do pacote e execute no
diretório principal, usando o CLI fornecido com o SolidCraft:

```text
solidcraft-cli run cantinho-solidcraft-reproduzir.json --script-relative --save Cantinho-com-Jesus-SolidCraft.sc
```

Exemplo de escala proporcional, gerando uma nova cópia:

```text
solidcraft-cli run Cantinho-com-Jesus-SolidCraft.sc --param escala=1.1 --save Cantinho-110.sc
```

## Imprimir

Confirme bico de 0,4 mm nas estruturas e de 0,2 mm nos livros, rosto, mãos e
amostras de texto. Confira os filamentos indicados em cada mesa antes de enviar.
Comece pela mesa 9 (folgas) e pela mesa 10 (nomes), depois produza as mesas 1–8.

Validação digital: corpos fechados, volumes da base/tampa conferidos por
cálculo independente, testes proporcionais, zero colisões na montagem e dez
mesas refatiadas na A1 sem avisos. Ainda falta a amostra física de encaixe,
leitura e montagem. Esta versão não contém LED ou instalação elétrica.

## Procedência

Programa: https://solidcraft.io/
Repositório: https://github.com/tangency-labs/solidcraft
Versão utilizada: https://github.com/tangency-labs/solidcraft/releases/tag/v0.52.0
Checksum SHA-256 do ZIP portátil oficial baixado:
`f994c8b452f05cfb56569765ef3074c953f01b21260301d7944c1ca995ba04da`.

O programa não é redistribuído neste pacote de modelos. A fonte Barlow
utilizada nos nomes está acompanhada da licença SIL Open Font License.
