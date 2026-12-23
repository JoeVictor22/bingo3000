# bingo3000

Um globo de bingo digital que roda no navegador, pensado para ser projetado numa TV ou num projetor. Quem conduz o jogo (o "locutor") sorteia as pedras pelo teclado ou no automático, e a tela mostra a cartela inteira, o número da vez em destaque e os últimos números chamados.

Sem servidor, sem build, sem dependências: é só abrir o `index.html`.

**Jogar online:** https://joevictor22.github.io/bingo3000/

## O que ele faz

- **Sorteio manual ou automático.** **Espaço** sorteia; **A** liga o automático a cada X segundos (barra de progresso e contagem na tela); **P** pausa e retoma; **+** / **−** ajustam o intervalo durante o jogo.
- **Cartela inteira na tela.** Cada número tem a sua cor (a cartela percorre o arco-íris). O número recém-chamado pisca, e os anteriores vão apagando aos poucos. Com 75 pedras, as linhas são B-I-N-G-O.
- **Faixa de anteriores.** Os 10 últimos números ficam numa faixa em cima (ou embaixo, tecla **L**) da cartela, e o anterior mais recente aparece maior, para quem perdeu a última chamada.
- **Conferência do BINGO.** Alguém gritou bingo? **B** pausa o automático e abre a conferência: digite os números da cartela do jogador e o app mostra quais saíram (✓) e quais não saíram (✗). Depois é só confirmar (com festa) ou marcar alarme falso.
- **Desempate.** Mais de uma pessoa fez bingo? Na conferência, **D** abre o desempate: digite os nomes, e o app sorteia uma pedra para cada. A maior vence, sem mexer na cartela do jogo, e o resultado fica no histórico.
- **Tutorial "Como ganhar".** Tecla **G**: mostra para os jogadores as formas de ganhar (horizontal, vertical, diagonal e cartela cheia) e lembra que a casa livre do centro já vale como marcada.
- **Tema noturno e tema claro.** **T** alterna. O claro tem fundo branco e cores com contraste alto, pensado para projetor.
- **Sons, voz e música.** Bipe a cada número, fanfarra no BINGO, "ka-ching" ao confirmar, plateia triste no alarme falso (**S** liga/desliga), voz que anuncia o número (**V**) e música de fundo durante o jogo (**M**). Todo o áudio é original, gerado no navegador.
- **Nada se perde.** O jogo em andamento sobrevive a recarregar a página, e os jogos encerrados ficam no histórico (**H**), com a ordem do sorteio e as conferências de cada bingo. Dá para exportar tudo em JSON.

## Tutorial rápido: conduzindo um jogo

1. **Abra o app** (online ou com duplo clique no `index.html`) e, se estiver num projetor, aperte **T** para o tema claro e **F** para tela cheia.
2. **Configure:** escolha a quantidade de pedras (75 é o bingo B-I-N-G-O; também há 90 e 100) e o intervalo do automático. Aperte **Enter** para começar.
3. **Mostre as regras:** aperte **G** para exibir o tutorial "Como ganhar" para os jogadores e combine qual padrão vale na rodada.
4. **Sorteie:** **Espaço** para cada número, ou **A** para o automático. Errou? **U** desfaz o último.
5. **Alguém gritou BINGO?** Aperte **B**. O automático pausa e abre a conferência:
   - digite os números da cartela do jogador separados por Espaço, vírgula ou Enter (ou clique neles na cartela da janela);
   - todos com ✓? Aparece "Tudo certo!" e **Enter** confirma. Algum com ✗? **Esc** marca alarme falso;
   - mais de uma pessoa fez bingo? **D** abre o desempate: digite os nomes e a maior pedra vence;
   - depois de confirmar: **Enter** encerra o jogo, ou **C** continua sorteando para o próximo prêmio.
6. **Novo jogo:** **N**. O jogo anterior vai para o histórico (**H**).

Dúvida sobre uma tecla? Aperte **?** dentro do app.

### Atalhos de teclado

| Tecla | Ação |
|---|---|
| `Espaço` / `→` | Sortear o próximo número |
| `B` | BINGO! Abre a conferência da cartela (pausa o automático) |
| `A` | Liga/desliga o modo automático |
| `P` | Pausa/retoma o automático |
| `+` / `−` | Intervalo do automático ±1 s |
| `U` / `Backspace` | Desfaz o último número |
| `S` | Liga/desliga o som |
| `V` | Liga/desliga a voz |
| `M` | Liga/desliga a música de fundo |
| `G` | Tutorial "Como ganhar" |
| `T` | Tema noturno / claro (projetor) |
| `L` | Faixa de últimos números em cima / embaixo |
| `N` | Novo jogo |
| `H` | Histórico de jogos |
| `F` | Tela cheia |
| `?` | Ajuda com todos os atalhos |
| `Esc` | Fecha a janela aberta |

Na janela **Conferir cartela**: números + `Enter`/`Espaço`/`,` adicionam; `Backspace` com o campo vazio remove o último; `Enter` com o campo vazio confirma; `D` abre o desempate; `Esc` é alarme falso.
Na janela **Desempate**: `Enter`/`,` adicionam o nome; `Backspace` com o campo vazio remove o último; `Enter` com o campo vazio sorteia; `Esc` volta à conferência.
No pop-up **BINGO!**: `Enter` encerra o jogo; `C` continua sorteando.

## Rodar localmente

Abra o `index.html` com duplo clique (funciona direto pelo `file://`), ou sirva a pasta:

```bash
npm start            # python3 -m http.server 8000  →  http://localhost:8000
```

Os dados ficam no `localStorage` do navegador em que você jogou. Nada é enviado para servidor nenhum.

## Desenvolvimento

```bash
npm test             # testes da lógica (Node 13+, sem dependências)
node --check js/app.js
```

| Arquivo | O que tem |
|---|---|
| `index.html` | Marcação: configuração, jogo e janelas (conferência, desempate, BINGO, histórico, tutorial, ajuda) |
| `css/style.css` | Todo o visual, incluindo os dois temas |
| `js/game.js` | Regras do jogo (lógica pura, testada) |
| `js/storage.js` | Persistência em `localStorage` |
| `js/sounds.js` | Efeitos e música sintetizados com Web Audio |
| `js/app.js` | Interface: DOM, teclado, timer do automático |
| `tests/run.js` | Testes de `game.js` e `storage.js` |

- Requisitos do produto, com IDs e critérios de aceite: [docs/REQUISITOS.md](docs/REQUISITOS.md)
- Regras para quem mexe no código (inclusive agentes como o Claude Code): [AGENTS.md](AGENTS.md)

## Publicação (GitHub Pages)

Configuração única: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

A cada push na `main`, o workflow `.github/workflows/pages.yml` roda os testes e publica o site. Pull requests só rodam os testes. As permissões de publicação ficam restritas ao job de deploy.
