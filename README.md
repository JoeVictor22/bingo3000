# bingo3000

Um app para bingar: um globo de bingo que roda no navegador, pensado para ser projetado numa TV.

- Sorteio manual (**Espaço**) ou automático a cada X segundos (**A**, **P** para pausar).
- A cartela inteira fica na tela: o número recém-chamado pisca na cor dele e vai apagando aos poucos conforme novos números saem.
- Botão **BINGO** (**B**) com confirmação, continuação ou alarme falso.
- O jogo em andamento e o histórico das cartelas anteriores ficam salvos no navegador (localStorage).
- Sem servidor, sem build, sem dependências.

## Jogar

- **Online:** https://joevictor22.github.io/bingo3000/ (depois de ativar o Pages, veja abaixo)
- **Local:** abra o `index.html` com duplo clique, ou rode:

  ```bash
  npm start            # python3 -m http.server 8000  →  http://localhost:8000
  ```

Pressione **?** dentro do app para ver todos os atalhos.

## Desenvolvimento

```bash
npm test             # testes da lógica (Node, sem dependências)
```

- Requisitos: [docs/REQUISITOS.md](docs/REQUISITOS.md)
- Guia para agentes de código (Claude Code etc.): [AGENTS.md](AGENTS.md)

## Publicação (GitHub Pages)

Configuração única: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Depois disso, cada push na `main` roda os testes e publica o site pelo workflow `.github/workflows/pages.yml`.
