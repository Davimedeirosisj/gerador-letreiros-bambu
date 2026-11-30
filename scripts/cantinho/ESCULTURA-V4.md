# Revisão de escultura V4

Referência reenviada pelo usuário em 30/11/2026. Esta revisão modifica cabeça,
cabelo, barba, olhos, sorriso e túnica, preservando estruturas e encaixes da V3.
Ainda há diferenças visuais da referência no cabeçalho, cadeira e postura.
Não há aprovação visual do usuário nem impressão física desta revisão.

Pipeline local (saída em `E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/escultura-v4`):

1. Blender: `sculpt-v4.py -- <saída>` cria superfícies orgânicas com remalhagem
   e simplificação adaptativa.
2. `node scripts/cantinho/refine-v4.mjs` recorta interfaces, particiona cores,
   exporta STL e refaz as mesas 6/7.
3. `node scripts/cantinho/check-v4.mjs` verifica volumes, Manifold e colisões.
4. `node scripts/cantinho/finish-v4.mjs` preserva mesas restantes e reconstrói
   o arquivo SolidCraft com estruturas CAD nativas e escultura importada.
5. `slice.mjs <saída> <Bambu Studio> 6` e depois `7` refatiam as mesas alteradas.
6. Blender: `render.py -- <saída> --single` e `--face` renderizam as próprias malhas.
7. `node scripts/cantinho/package-v4.mjs` confere perfis/G-code, cria receita
   portátil, integra relatórios e empacota arquivos com hashes SHA-256.

Executar por scripts, sem modificar os arquivos entregues da V3. Não confundir
render digital e checagem de malha com amostra impressa ou aprovação artística.
