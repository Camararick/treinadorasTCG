# Treinadoras TCG Checklist

Checklist interativa e independente de cartas de **Treinadoras do Pokémon TCG** em **pt-BR e en-US**, com todas as variações de cada personagem agrupadas em um único espaço, sincronização própria no **Google Drive**, visualizador de fichário físico, recomendador de boosters, scanner de cartas e suporte PWA / Android APK.

## Principais funcionalidades

- **180 Treinadoras (A–Z)**: lista completa enviada pelo usuário + 51 treinadoras adicionais encontradas na auditoria completa da TCGdex (ex.: *Abílio e Onara*, *Akari*, *Anthea e Concordia*, *Bonnie*, *Brigette*, *Canari*, *Cilene*, *Criptomaníaca*, *Emcee*, *Emma*, *Expedição Subterrânea*, *Fã Clube Pokémon*, *Irmãs Infortúnio*, *Jaci*, *Moira*, *Peônia*, *Pokémon Ranger*, *Repórter de TV*, *Roseanne*, *Ryme*, *Soldadora*, *Tomila*, *Trabalhadora*, entre outras).
- **Variações em um único espaço**: ex. *Zinnia* e *Determinação da Zinnia* (*Zinnia's Resolve*) e *Confiança da Zinnia* (*Zinnia's Trust*) ocupam um único slot.
- **Idiomas restritos a `pt-BR` e `en-US`**: cadastro, importação CSV, scanner e filtros aceitam apenas Português (BR) e Inglês (US).
- **Cartas reais via TCGdex**: selecione qualquer arte oficial (pt-BR ou en-US) dentre todas as variações da treinadora e preencha coleção, idioma e raridade automaticamente.
- **100% independente**:
  - `localStorage` próprio (`treinadoras-tcg-*`)
  - Cache PWA/Service Worker próprio (`treinadoras-tcg-shell-v1` / `treinadoras-tcg-images-v1`)
  - App ID Android próprio (`br.com.treinadorastcg.checklist`)
  - Backend Google Drive próprio (`treinadoras-tcg-dados.json` e pasta `treinadoras-tcg-backups/`)
- **Fichários múltiplos**: crie coleções separadas (Principal, Full Arts, Trocas etc.).
- **Modo Pasta Física**: visualize páginas `2×2`, `3×3`, `4×3` ou `4×4`, frente/verso em telas largas, salto por letra A–Z e posição personalizada por treinadora.
- **Recomendador de Boosters & Lotes**: usa o índice real gerado a partir do banco da TCGdex (`src/data/trainer-sets-index.json`, com 114 coleções).
- **Scanner de Cartas (Híbrido)**: Google ML Kit nativo (Android offline), Tesseract.js (Web) e reforço opcional com IA gratuita (Gemini Vision), adaptado para nomes de treinadoras em pt-BR e en-US.
- **Exportação / Importação**: JSON completo, CSV compatível com Excel, lista formatada para WhatsApp e cartão visual PNG de progresso por região.

## Sincronização independente no Google Drive

1. Acesse <https://script.google.com> e clique em **Novo projeto** (crie um projeto separado do Pokédex TCG).
2. Copie todo o conteúdo de [`docs/google-apps-script.gs`](docs/google-apps-script.gs) para o editor.
3. Troque `SECRET_TOKEN` pela sua senha secreta (opcional: defina `FOLDER_ID`).
4. Clique em **Implantar → Nova implantação → App da Web** (`Executar como: Eu`, `Quem pode acessar: Qualquer pessoa`).
5. Copie a URL terminada em `/exec` e configure no ícone de nuvem do app (ou na variável `VITE_DRIVE_SYNC_URL` do repositório para GitHub Pages / APK).

O script cria e sincroniza exclusivamente `treinadoras-tcg-dados.json` e mantém até 30 backups automáticos em `treinadoras-tcg-backups/`.

## Desenvolvimento local

```bash
npm install
npm run dev
```

Para atualizar os índices reais de coleções e imagens padrão da TCGdex:

```bash
npm run update:sets-index
```

Para rodar testes e build de produção:

```bash
npm test
npm run build
```

## Deploy (GitHub Pages e Android APK)

- **GitHub Pages**: o workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) testa e publica `dist/` automaticamente em pushes na branch `main`.
- **Android APK**: o workflow [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) gera o `TreinadorasTCG-*.apk` em tags `v*` ou execução manual (`workflow_dispatch`).
