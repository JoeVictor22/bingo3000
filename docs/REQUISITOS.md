# Bingo 3000 — Documento de Requisitos

| | |
|---|---|
| **Produto** | Bingo 3000: globo de bingo digital que roda no navegador |
| **Repositório** | `JoeVictor22/bingo3000` (GitHub, conta pessoal) |
| **Versão do documento** | 1.1 — 21/12/2026 |
| **Status** | v1.1 implementada (aguardando validação local antes do commit). |

**Legenda de status:** ✅ implementado · 📋 planejado · 🔄 substituído por um requisito da v1.1

## 1. Visão geral

O Bingo 3000 substitui o globo físico de bingo. Quem conduz o jogo (o "locutor") abre a página no computador, de preferência ligado a uma TV ou projetor, e sorteia as pedras pelo teclado ou automaticamente. A tela mostra a cartela inteira com todos os números, destacando o último sorteado e apagando aos poucos os anteriores. Cada jogo fica guardado no navegador para consulta posterior.

### 1.1 Público
- **Locutor**: opera o app. Precisa de atalhos rápidos e de não errar comandos sob pressão.
- **Jogadores**: só olham para a tela. Precisam identificar o número chamado de longe.

### 1.2 Fora do escopo (v1.0)
- Cartelas individuais dos jogadores (gerar, imprimir ou conferir automaticamente).
- Multiplayer, contas de usuário ou qualquer servidor/back-end.
- Sincronização do histórico entre dispositivos.

### 1.3 Glossário
| Termo | Significado |
|---|---|
| Pedra | Um número sorteável (1 até N). |
| Cartela | No app, o painel com **todos** os números de 1 a N, marcando os já sorteados. |
| Jogo | Uma sessão de sorteio, do "Começar" até o encerramento. |
| Modo automático | Sorteia uma nova pedra a cada X segundos sem intervenção. |
| Alarme falso | Alguém gritou bingo, mas a cartela do jogador não fechou. |

## 2. Requisitos técnicos e não funcionais

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RNF-01 | Aplicação **web**, executada no navegador. | Abre e funciona em Chrome, Edge e Firefox atuais. | ✅ |
| RNF-02 | **Execução local** sem instalar nada. | Abrir `index.html` com duplo clique (`file://`) funciona por completo. Alternativa: `python3 -m http.server`. | ✅ |
| RNF-03 | **Sem back-end**; estado guardado no cliente. | Dados em `localStorage` (prefixo `bingo3000:`). Cookies foram descartados: limite de ~4 KB e são enviados em toda requisição. | ✅ |
| RNF-04 | Se o storage estiver indisponível, o app continua funcionando. | Cai para memória e mostra aviso na tela de configuração. | ✅ |
| RNF-05 | **Hospedagem gratuita** com ferramentas do GitHub. | GitHub Pages publicado por GitHub Actions (`.github/workflows/pages.yml`) a cada push na `main`. | ✅ |
| RNF-06 | Sem etapa de build e sem dependências de runtime. | HTML + CSS + JavaScript puro, carregado por `<script>` clássico. | ✅ |
| RNF-07 | Sorteio justo. | `crypto.getRandomValues` com rejeição de viés de módulo; sem repetição de pedras. | ✅ |
| RNF-08 | Legível de longe (TV/projetor). | Tema escuro, número atual grande, cartela ocupa o resto da tela e se ajusta ao tamanho dela. | ✅ |
| RNF-09 | Responsivo. | Em telas < 820 px o painel fica acima da cartela, sem sobreposição. | ✅ |
| RNF-10 | Acessibilidade básica. | Número atual em região `aria-live`; foco visível; respeita `prefers-reduced-motion`. | ✅ |
| RNF-11 | Testes automatizados da lógica. | `npm test` (Node, sem dependências) roda no CI antes do deploy. | ✅ |
| RNF-12 | Dados corrompidos no storage não quebram o app. | Leituras validadas; JSON inválido é ignorado. | ✅ |
| RNF-13 | Sons com **licença livre** e que funcionem em `file://`. | Os efeitos são **sintetizados** com Web Audio em `js/sounds.js` (osciladores e ruído gerados no código): são originais, não há arquivo de áudio, nada de `fetch`/`decodeAudioData` e funcionam em `file://`. Nunca usar o "Tada" do Windows nem outro áudio de terceiros com copyright. Se um dia houver arquivos, eles vão em `assets/sounds/` (CC0/domínio público, ≤ ~200 KB, tocados com `new Audio()`, origem em `assets/sounds/CREDITOS.md`, pasta incluída no `cp` do workflow). Sem suporte a áudio, o app segue em silêncio, sem erro. | ✅ |
| RNF-14 | Legível em **projetor**. | No tema claro: fundo branco, contraste de texto ≥ 4,5:1 (WCAG AA) em todas as células, fontes em negrito e nenhuma informação transmitida só por tons claros (amarelo-claro, pastéis). | ✅ |

## 3. Requisitos funcionais

### 3.1 Configuração do jogo

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-01 | O usuário informa a **quantidade de pedras**. | Inteiro de 10 a 200; padrão **75**. Botões de atalho para 75, 90 e 100. | ✅ |
| RF-02 | O usuário informa o **intervalo do modo automático**. | 1 a 120 s, passos de 0,5 s; padrão **7 s**. | ✅ |
| RF-03 | Opção de já começar no modo automático. | Checkbox "Começar já no modo automático". | ✅ |
| RF-04 | As últimas configurações são lembradas. | Ao abrir de novo, o formulário vem preenchido com os valores usados por último. | ✅ |
| RF-05 | Valores inválidos são recusados com mensagem clara. | Mensagem em português abaixo do formulário; o jogo não começa. | ✅ |

### 3.2 Sorteio

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-10 | Sortear o próximo número manualmente. | Botão "Próximo número" ou tecla **Espaço** / **→**. Segurar a tecla **não** dispara vários sorteios. | ✅ |
| RF-11 | **Modo automático**: sorteia a cada X segundos. | Tecla **A** liga/desliga; barra de progresso e contagem regressiva visíveis. | ✅ |
| RF-12 | **Pausar/retomar** o automático. | Tecla **P**; ao retomar, continua do tempo que faltava. Com o automático desligado, P o inicia. | ✅ |
| RF-13 | Ajustar o intervalo durante o jogo. | Teclas **+**/**−** (±1 s) ou botões; vale imediatamente. | ✅ |
| RF-14 | Desfazer o último número. | Tecla **U** ou **Backspace**; o número volta a ficar disponível. | ✅ |
| RF-15 | Fim das pedras. | Após a última pedra, o automático para e o app avisa. | ✅ |
| RF-16 | Sorteio manual com o automático ligado. | Sorteia na hora e reinicia a contagem. | ✅ |
| RF-17 | Anúncio sonoro opcional. | Bipe a cada sorteio (tecla **S**) e voz pt-BR anunciando o número (tecla **V**). Na primeira abertura o **som vem ligado** e a **voz desligada**; depois valem as últimas escolhas do usuário. | ✅ |

### 3.3 Exibição

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-20 | Mostrar **toda a cartela** (1..N) durante o jogo. | Todos os números visíveis sem rolagem em tela de desktop. Com 75 pedras, as linhas são rotuladas B-I-N-G-O, e **cada letra tem a cor dominante da sua fileira** (o matiz do número do meio: B=8, I=23, N=38, G=53, O=68). | ✅ |
| RF-21 | Destacar o **número recém-chamado**. | Aparece em tamanho grande no painel e na cartela, com animação de entrada (flash branco que vira a cor do número), borda branca e brilho. | ✅ |
| RF-22 | **Cor muda gradualmente** conforme novos números saem. | Os 5 números anteriores ao atual ficam "recentes" e perdem saturação e brilho a cada sorteio, com transição suave de 1,6 s. Os mais antigos ficam num tom apagado da mesma cor. | ✅ |
| RF-23 | **Tonalidade de acordo com o número**. | Cor = `hsl(matiz)`, com matiz = `(n−1)/N × 360`: números próximos têm cores parecidas, e a cartela percorre o arco-íris. | ✅ |
| RF-24 | Lista dos números anteriores. | Até 12 anteriores, do mais novo para o mais velho, coloridos. | 🔄 RF-27 |
| RF-25 | Contador de pedras. | "X de N pedras". | ✅ |
| RF-26 | Tela cheia. | Tecla **F**. | ✅ |
| RF-27 | **Faixa de últimos números**, maior e acima ou abaixo da cartela. | Faixa horizontal com os **10** números anteriores ao atual, do mais novo (à esquerda) para o mais velho, que sai do painel lateral. Cada bola tem pelo menos o dobro do tamanho atual (~2,4 rem) e mantém a cor do número e o esmaecimento por idade. Com a faixa visível, a cartela de 75 continua cabendo na tela sem rolagem em 1280×720. | ✅ |
| RF-28 | Escolher a posição da faixa. | **Superior** (padrão: o público enxerga melhor, sem cabeças na frente) ou **inferior**. Troca pela tecla **L** ou pelo botão na própria faixa (não é perguntada na tela de novo jogo); fica salva nas configurações. | ✅ |
| RF-29 | **Destaque do número anterior mais recente.** | Na lista/faixa de anteriores, o primeiro (o que saiu logo antes do atual) aparece **maior** (~1,4× as outras bolas da faixa), com a cor cheia, sem esmaecer, e contorno branco (preto no tema claro). Os demais seguem o RF-22/RF-27. | ✅ |

### 3.4 BINGO

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-30 | Existe um **botão BINGO** na tela. | Botão grande e vermelho no painel; tecla **B**. | ✅ |
| RF-31 | Acionar o BINGO pausa o automático. | O automático fica pausado até o locutor decidir. | ✅ |
| RF-32 | O locutor decide o resultado. | Opções: **Enter** confirmado e encerrar; **C** confirmado e continuar (prêmios múltiplos); **Esc** alarme falso. | 🔄 RF-35 a RF-38 |
| RF-33 | Espaço não confirma o bingo por engano. | Com qualquer janela aberta, Espaço é ignorado. | ✅ |
| RF-34 | Cada pedido de bingo é registrado. | Guarda a pedra nº, o último número, o resultado e o horário. | ✅ |
| RF-35 | **Conferência da cartela** antes da celebração. | **B** (ou o botão BINGO) abre primeiro a janela "Conferir cartela", não o pop-up de BINGO. O locutor digita os números da cartela do jogador, separados por Enter, Espaço ou vírgula (ou clica neles numa cartela 1..N dentro da janela). Cada número aparece como ✓ **sorteado** ou ✗ **não sorteado**. Números fora de 1..N são recusados com aviso, repetidos são ignorados, e há como remover um número digitado errado. Um contador mostra "X de Y sorteados". Enquanto se digita, os atalhos globais ficam desligados. | ✅ |
| RF-36 | Resultado da conferência. | Se todos os números conferidos saíram, aparece "Tudo certo!" em destaque e **Confirmar bingo** (Enter com o campo vazio) fica como ação principal. Se algum não saiu, os faltantes aparecem em vermelho e **Alarme falso** (Esc) vira a ação principal. Confirmar mesmo com faltantes (ex.: prêmio de linha) continua possível, mas pede uma confirmação extra. Confirmar sem digitar nenhum número também é permitido, para conferência manual. | ✅ |
| RF-37 | **Pop-up de BINGO só depois de confirmar.** | O pop-up de celebração ("BINGO!" animado) abre apenas após a confirmação do RF-36 e oferece **Enter** encerrar o jogo e **C** continuar sorteando. Alarme falso fecha a conferência e volta ao jogo sem celebração (o automático continua pausado). | ✅ |
| RF-38 | Conferência registrada no histórico. | O evento de bingo também guarda os números conferidos e os faltantes. "Ver cartela" no histórico mostra essa conferência. | ✅ |
| RF-39 | **Desempate** quando mais de uma pessoa faz bingo. | A janela "Conferir cartela" tem o botão **Desempate** (tecla **D**). O locutor informa os nomes de quem empatou (de 2 pessoas até a quantidade de pedras do jogo; nomes repetidos são recusados com aviso) e o app sorteia **uma pedra para cada**, de 1 a N (N = pedras do jogo), revelando uma por vez. **A maior pedra vence**, e o vencedor aparece em destaque. As pedras não se repetem entre as pessoas, então não há novo empate; números já chamados no jogo também podem sair. O desempate é à parte: **não marca a cartela e não entra na ordem do sorteio**. Ao confirmar o bingo (ou marcar alarme falso), o último desempate sorteado na conferência é **salvo no histórico** com a pedra de cada pessoa: o vencedor aparece no pop-up BINGO!, na lista de jogos e em "Ver cartela". Ao fechar, volta para a conferência, que segue normalmente (RF-36). Se for reaberto na mesma conferência, mostra o resultado já sorteado; "Novo desempate" começa outro. | ✅ |

### 3.5 Persistência e histórico

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-40 | O jogo em andamento sobrevive a recarregar/fechar a aba. | Ao reabrir, o jogo é restaurado (o automático volta desligado). | ✅ |
| RF-41 | **Guardar as cartelas de jogos anteriores.** | Ao encerrar, o jogo vai para o histórico (até 100 jogos, o mais recente primeiro). | ✅ |
| RF-42 | Novo jogo com outro em andamento. | Tecla **N** pede confirmação e salva o jogo atual como "Interrompido" (ou "Encerrado", se já teve bingo confirmado). Jogos sem nenhuma pedra são descartados. | ✅ |
| RF-43 | Consultar o histórico. | Tecla **H**: data, status, pedras sorteadas, bingos e duração de cada jogo. | ✅ |
| RF-44 | Ver a cartela de um jogo anterior. | Cartela com os números sorteados coloridos, a ordem (1º, 2º…) em cada um e a sequência completa. | ✅ |
| RF-45 | Excluir um jogo ou limpar o histórico. | Limpar tudo pede confirmação. | ✅ |
| RF-46 | Exportar os dados. | "Exportar JSON" baixa configurações, jogo atual e histórico. | ✅ |

### 3.6 Sons e música

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-50 | Som de **fanfarra** ao acionar o BINGO. | Um "ta-da!" curto e festivo (no espírito do som do Windows, mas com áudio livre, ver RNF-13) toca quando a conferência abre (RF-35). | ✅ |
| RF-51 | Som de **dinheiro** ao confirmar o bingo. | Um som de caixa registradora ou moedas ("ka-ching!") toca quando o bingo é confirmado, junto com o pop-up do RF-37. | ✅ |
| RF-52 | Som de **plateia triste** no alarme falso. | Um "aaaww" de plateia decepcionada toca quando o locutor escolhe "Alarme falso". | ✅ |
| RF-53 | Os sons respeitam o controle de som. | Com o som desligado (tecla **S**) nenhum toca. Um som novo interrompe o anterior, o volume é parecido com o do bipe de sorteio e nenhum passa de ~3 s. | ✅ |
| RF-54 | **Música de fundo** durante o jogo. | Composição original em loop (sintetizada, ver RNF-13), animada e em volume baixo. Toca enquanto há um jogo em andamento na tela; para ao encerrar o jogo ou voltar à configuração e recomeça no jogo seguinte. Abaixa sozinha enquanto um efeito (bipe, fanfarra, moedas, plateia) toca. | ✅ |
| RF-55 | Ligar/desligar a música. | Botão **Música** no painel e tecla **M**. Vem **desligada** na primeira visita; a escolha fica salva (`settings.music`). É independente do controle de som (RF-53). Se o navegador bloquear áudio sem interação, a música começa no primeiro clique ou tecla. | ✅ |

### 3.7 Aparência e projetor

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-60 | **Dois temas: noturno e claro.** | **Noturno** é o visual escuro atual (bom para TV e ambiente escuro). **Claro** tem fundo branco e é o recomendado para projetor. Troca pela tecla **T** ou por um botão no topo (não é perguntado na tela de novo jogo), na hora e sem recarregar. | ✅ |
| RF-61 | Tema padrão e memória. | Na primeira visita, segue `prefers-color-scheme` do sistema; depois, usa o último tema escolhido (salvo em `settings.theme`). | ✅ |
| RF-62 | Tema claro adequado a projetor. | Números não sorteados em cinza-escuro sobre cinza-claro. Sorteados em cores saturadas e escuras (luminosidade ≤ 45%) com texto branco, sempre com contraste ≥ 4,5:1 (RNF-14). O número atual ganha uma borda preta grossa em vez de brilho, já que *glow* some no projetor. O esmaecimento por idade (RF-22) vai em direção a um tom claro e dessaturado da mesma cor, sem escurecer. As letras B-I-N-G-O mantêm a cor da fileira (RF-20), mas escurecidas o bastante para ter contraste ≥ 4,5:1 com o branco. | ✅ |
| RF-63 | Os dois temas preservam o significado das cores. | Mesmo matiz por número (RF-23) e mesma lógica de "recente → antigo" (RF-22). A faixa de últimos números, os diálogos e o histórico seguem o tema ativo. | ✅ |

### 3.8 Tutorial "Como ganhar"

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-70 | Botão **Como ganhar** abre um tutorial de vitória. | Botão no topo (visível na configuração e no jogo) e tecla **G**. Abre uma janela que fecha com **Esc**, pelo ✕ ou clicando fora. Se o automático estiver rodando, ele pausa enquanto o tutorial está aberto e retoma ao fechar. | ✅ |
| RF-71 | Mostrar as quatro formas de ganhar. | Uma mini cartela 5×5 de exemplo (colunas B-I-N-G-O, números nas faixas de cada letra) para cada padrão, com as casas do padrão destacadas na cor do número: **horizontal** (uma linha), **vertical** (uma coluna), **diagonal** (canto a canto) e **cartela cheia**. Cada uma diz quantos números é preciso marcar. | ✅ |
| RF-72 | Destacar a **casa livre do centro**. | Na cartela de exemplo o centro aparece como ★ **LIVRE**, e um aviso em destaque explica: se o meio da cartela não tem número, ele já vale como marcado e **não precisa ser preenchido**. Vertical e diagonal passam pelo centro e mostram "Marque 4 números + o LIVRE"; cartela cheia, 24 números. | ✅ |

### 3.9 Atalhos de teclado (resumo)

| Tecla | Ação |
|---|---|
| `Espaço` / `→` | Próximo número |
| `B` | BINGO |
| `A` | Liga/desliga o automático |
| `P` | Pausa/retoma o automático |
| `+` / `−` | Intervalo ±1 s |
| `U` / `Backspace` | Desfazer |
| `S` / `V` | Som / voz |
| `M` | Música de fundo *(v1.1)* |
| `T` | Alterna tema noturno/claro *(v1.1)* |
| `L` | Faixa de últimos números em cima/embaixo *(v1.1)* |
| `N` | Novo jogo |
| `H` | Histórico |
| `G` | Tutorial "Como ganhar" *(v1.1)* |
| `F` | Tela cheia |
| `?` | Ajuda |
| `Esc` | Fecha a janela aberta |

Regras: atalhos são ignorados enquanto se digita em um campo e quando há Ctrl/Alt/Cmd pressionado. Com uma janela aberta, só valem as teclas da própria janela.

Teclas na janela **Conferir cartela** *(v1.1)*: números + `Enter`/`Espaço`/`,` adicionam; `Backspace` com o campo vazio remove o último; `Enter` com o campo vazio confirma o bingo; `D` abre o desempate; `Esc` é alarme falso.
Teclas na janela **Desempate**: `Enter`/`,` adicionam o nome; `Backspace` com o campo vazio remove o último; `Enter` com o campo vazio sorteia; `Esc` volta à conferência.
Teclas no pop-up **BINGO!** *(v1.1)*: `Enter` encerra o jogo; `C` continua sorteando.

## 4. Modelo de dados (localStorage)

```jsonc
// bingo3000:settings
{ "totalBalls": 75, "intervalSec": 7, "autoStart": false, "sound": true, "voice": false,
  "music": false,             // v1.1: música de fundo
  "theme": "light",          // v1.1: "dark" | "light"
  "stripPosition": "top" }   // v1.1: "top" | "bottom"

// bingo3000:current  (jogo em andamento) e cada item de bingo3000:history
{
  "version": 1,
  "id": "lq2k3a-1x9f0",
  "totalBalls": 75,
  "intervalSec": 7,
  "drawn":   [42, 7, 61],                 // ordem do sorteio
  "drawnAt": [1766340000000, 1766340005000, 1766340010000],
  "bingos":  [{ "atBall": 3, "lastNumber": 61, "outcome": "confirmed", "at": 1766340012000,
               "checked": [42, 7, 61], "missing": [] }],   // v1.1: conferência (opcionais; ausentes em jogos da v1.0)
                                            // "tiebreak" (opcional, RF-39): [{ "name": "Ana", "number": 62 }, ...]; a maior pedra venceu
  "status": "finished",                   // playing | finished | interrupted
  "startedAt": 1766339990000,
  "endedAt": 1766340013000
}
```

## 5. Backlog (ideias para próximas versões)

- Importar o JSON exportado (restaurar o histórico em outro navegador).
- Gerar e imprimir cartelas de jogadores e conferir um bingo pelo número da cartela.
- Tipos de prêmio nomeados (linha, quadra, quina, cartela cheia).
- Tema de alto contraste extra e escolha de paleta.
- PWA (instalável e offline com service worker).
- Voz com sotaques/velocidade configuráveis e "frases" tradicionais de bingo.
