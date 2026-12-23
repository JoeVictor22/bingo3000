# AGENTS.md — guia para agentes de código (Claude Code, Codex, Copilot etc.)

Este arquivo diz a um agente o que ele precisa saber para trabalhar neste repositório sem quebrar nada. Os requisitos do produto estão em [docs/REQUISITOS.md](docs/REQUISITOS.md): leia antes de mudar um comportamento e atualize-o quando mudar.

## O projeto em uma frase

Globo de bingo digital, 100% estático (HTML + CSS + JS puro), que roda abrindo `index.html` no navegador e é publicado no GitHub Pages. Não há back-end, build, bundler, framework nem dependências de runtime.

## Comandos

| Objetivo | Comando |
|---|---|
| Rodar os testes | `npm test` (equivale a `node tests/run.js`; funciona do Node 13 em diante) |
| Servir localmente | `npm start` (equivale a `python3 -m http.server 8000`) e abrir http://localhost:8000, **ou** abrir `index.html` direto |
| Checar a sintaxe do JS de UI | `node --check js/app.js` |

Não há `npm install`: o `package.json` só existe para os scripts.

## Mapa do código

```
index.html            Marcação: tela de configuração, tela de jogo e <dialog>s (conferência, desempate, bingo, histórico, tutorial, ajuda, confirmação)
css/style.css         Todo o visual. Cores dos números = hsl(var(--h) ...), idade do sorteio = var(--age)
js/game.js            REGRAS do jogo. Lógica pura, sem DOM. Exporta window.BingoGame / module.exports
js/storage.js         PERSISTÊNCIA em localStorage (prefixo "bingo3000:"). Exporta window.BingoStorage / module.exports
js/sounds.js          EFEITOS SONOROS sintetizados (Web Audio): beep, tada, money, sad. Exporta window.BingoSounds
js/app.js             INTERFACE: DOM, teclado, timer do automático, som/voz, histórico. IIFE, sem exports
tests/run.js          Testes de game.js e storage.js (assert do Node, sem framework)
docs/REQUISITOS.md    Requisitos funcionais e não funcionais, com IDs (RF-xx, RNF-xx)
.github/workflows/pages.yml   CI: testa e publica (index.html, css/, js/) no GitHub Pages
```

Ordem de carregamento em `index.html`: `game.js` → `storage.js` → `sounds.js` → `app.js`. O `app.js` depende dos três globais.

## Regras invioláveis

1. **Precisa funcionar em `file://`.** Por isso:
   - use `<script src>` **clássico**: nada de `type="module"`, `import`/`export` nem `fetch()` de arquivos locais (o Chrome bloqueia tudo isso em `file://`);
   - não adicione dependência de CDN que o app precise para funcionar.
2. **Sem build e sem dependências.** Não introduza npm packages, TypeScript, bundler ou framework sem o dono pedir explicitamente.
3. **`game.js` e `storage.js` rodam no Node 13+.** Nesses dois arquivos, nada de `?.`, `??`, `structuredClone`, `crypto` global do Node e nada que toque no DOM. Eles usam o padrão UMD (`module.exports` ou global). `app.js` só roda no navegador e pode usar JS moderno com moderação.
4. **Lógica nova vai para `game.js`, com teste.** `app.js` só orquestra a UI. Se algo é testável sem DOM, pertence a `game.js` (ou `storage.js`) e ganha um caso em `tests/run.js`.
5. **Formato salvo é contrato.** Os objetos em `localStorage` (ver a seção 4 de `docs/REQUISITOS.md`) precisam continuar legíveis por versões novas. Se mudar o formato, suba `version` e trate dados antigos em `isValidGame`/no carregamento, nunca apague o histórico do usuário.
6. **Texto da interface em português do Brasil.** O código e os identificadores ficam em inglês; os comentários podem ser em português.
7. **Áudio só original ou com licença livre, e funcionando em `file://`.** Hoje os efeitos são sintetizados com Web Audio em `js/sounds.js` (sem arquivos). Nunca use áudio de terceiros com copyright (ex.: o "Tada" do Windows) nem `fetch`/`decodeAudioData` (quebra em `file://`). Se adicionar arquivos, eles vão em `assets/sounds/` (CC0/domínio público, tocados com `new Audio()`, origem em `assets/sounds/CREDITOS.md`) e a pasta entra no `cp` do workflow de deploy. Detalhes no RNF-13.
8. **Atalhos de teclado são parte do produto.** Ao adicionar ou mudar um atalho, atualize todos os quatro lugares: o mapa `SHORTCUTS` em `app.js` (e `GAME_ONLY` se depender de jogo ativo), o `<kbd>` do botão em `index.html`, a tabela do `#dlg-help` e a seção 3.9 de `docs/REQUISITOS.md`.

## Como as peças conversam

- **Estado** (em `app.js`): `game` (objeto de `BingoGame.createGame`, ou `null` na tela de configuração), `settings` (persistido) e `auto` (`mode`: `off` | `running` | `paused`, `nextAt`, `remainingMs`, `cycleMs`).
- **Fluxo de uma ação:** a ação muta `game` usando uma função de `BingoGame`, depois chama `persistGame()` e `render()`. O `render()` é idempotente e redesenha tudo a partir do estado; não guarde estado só no DOM.
- **Cartela:** `buildBoard()` cria as células uma vez por jogo; `updateBoard()` só troca as classes `latest` / `recent` (idade 1..5, `RECENT_WINDOW`) / `called` e a variável `--age`. A classe só é reatribuída quando muda, senão a animação `just-called` reinicia.
- **Automático:** `setTimeout` para o próximo sorteio, mais `requestAnimationFrame` só para desenhar a barra de progresso. Pausar guarda `remainingMs`; retomar reagenda com ele.
- **Diálogos:** `<dialog>` nativo com `openDialog(dlg)`, que devolve uma Promise com o `returnValue`. Com um diálogo aberto, o `keydown` global ignora tudo e faz `preventDefault` no Espaço, para ninguém confirmar um bingo sem querer.
- **BINGO:** `bingo()` abre `#dlg-check` (conferência, números em `checkNums`); ao fechar, `confirmBingo` grava `callBingo(..., check)` e abre `#dlg-bingo`, ou `falseAlarm` grava o alarme falso.
- **Desempate:** `openTie()` abre `#dlg-tie` por cima da conferência. O estado fica em `tie`, zerado a cada `bingo()`; nunca toca em `game.drawn`. O último resultado (`lastTie`) é gravado em `bingos[].tiebreak` por `callBingo`.
- **Tema e faixa:** `settings.theme` vira `data-theme` no `<html>` (o script no `<head>` aplica antes de desenhar); `settings.stripPosition` vira `data-strip` em `#stage`. No tema claro, cada número leva `--ink` (de `G.inkLightness`) para o CSS usar cores com contraste garantido.
- **Encerrar um jogo:** `endGame(status)` chama `finishGame`, depois `store.archive` (só se tiver pedras) e `store.clearCurrent`.

## Como verificar uma mudança

1. `npm test` precisa passar.
2. `node --check js/app.js`.
3. Abra `index.html` direto no navegador (via `file://`, não só pelo servidor) e confira no console que não há erros. Roteiro mínimo:
   - Enter para começar e Espaço algumas vezes: o número aparece grande, a célula pisca e as anteriores vão apagando;
   - `-` até 1 s, `A` para ligar o automático, `P` para pausar: a contagem para;
   - `B` abre "Conferir cartela" (com o som de fanfarra); digitar números sorteados e um não sorteado mostra ✓/✗; Espaço com o campo vazio **não** fecha nada; Enter pede confirmação extra por causa do faltante; confirmar abre o pop-up BINGO! e Enter encerra o jogo;
   - na conferência, `D` abre o desempate: com dois nomes (um com espaço), `Enter` com o campo vazio sorteia uma pedra para cada e destaca a maior; `Esc` volta à conferência e a cartela do jogo não muda; após confirmar, o vencedor aparece no pop-up e no histórico;
   - `B` de novo num jogo novo e `Esc`: alarme falso, sem pop-up;
   - `T` troca o tema e `L` move a faixa de anteriores; o anterior mais recente aparece maior;
   - `G` abre o tutorial "Como ganhar";
   - recarregar a página leva à configuração; `H` mostra o jogo no histórico, e "Ver cartela" mostra a ordem do sorteio;
   - começar um jogo, sortear, recarregar: o jogo é restaurado;
   - largura de 390 px: o painel fica acima da cartela, sem sobreposição.
4. Se houver Playwright disponível, automatize o roteiro acima (não é dependência do projeto; use um ambiente temporário).

## Deploy

Todo push na `main` roda `.github/workflows/pages.yml`: o job `test` roda `npm test`, e o job `deploy` copia só `index.html`, `css/` e `js/` para `_site` e publica. Configuração única no GitHub: **Settings → Pages → Source: GitHub Actions**. URL esperada: `https://joevictor22.github.io/bingo3000/`.

Se criar uma pasta nova que o site precise servir (ex.: `assets/`), acrescente-a ao `cp` do workflow.

## Convenções de git

- Commits pequenos, com mensagem no imperativo, em português ou inglês (mantenha o padrão do histórico).
- Não faça commit nem push sem o dono pedir.
- Mudou um comportamento? Atualize o requisito correspondente em `docs/REQUISITOS.md` (status e critério) no mesmo commit.
