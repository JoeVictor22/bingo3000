# Bingo 3000 — Documento de Requisitos

| | |
|---|---|
| **Produto** | Bingo 3000: globo de bingo digital que roda no navegador |
| **Repositório** | `JoeVictor22/bingo3000` (GitHub, conta pessoal) |
| **Versão do documento** | 1.0 — 21/12/2026 |
| **Status** | Implementado na v1.0 (ver coluna "Status" em cada requisito) |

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

## 3. Requisitos funcionais

### 3.1 Configuração do jogo

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-01 | O usuário informa a **quantidade de pedras**. | Inteiro de 10 a 200; padrão **75**. Botões de atalho para 75, 90 e 100. | ✅ |
| RF-02 | O usuário informa o **intervalo do modo automático**. | 1 a 120 s, passos de 0,5 s; padrão **5 s**. | ✅ |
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
| RF-17 | Anúncio sonoro opcional. | Bipe a cada sorteio (tecla **S**, padrão ligado) e voz pt-BR anunciando o número (tecla **V**, padrão desligado). | ✅ |

### 3.3 Exibição

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-20 | Mostrar **toda a cartela** (1..N) durante o jogo. | Todos os números visíveis sem rolagem em tela de desktop. Com 75 pedras, as linhas são rotuladas B-I-N-G-O. | ✅ |
| RF-21 | Destacar o **número recém-chamado**. | Aparece em tamanho grande no painel e na cartela, com animação de entrada (flash branco que vira a cor do número), borda branca e brilho. | ✅ |
| RF-22 | **Cor muda gradualmente** conforme novos números saem. | Os 5 números anteriores ao atual ficam "recentes" e perdem saturação e brilho a cada sorteio, com transição suave de 1,6 s. Os mais antigos ficam num tom apagado da mesma cor. | ✅ |
| RF-23 | **Tonalidade de acordo com o número**. | Cor = `hsl(matiz)`, com matiz = `(n−1)/N × 360`: números próximos têm cores parecidas, e a cartela percorre o arco-íris. | ✅ |
| RF-24 | Lista dos números anteriores. | Até 12 anteriores, do mais novo para o mais velho, coloridos. | ✅ |
| RF-25 | Contador de pedras. | "X de N pedras". | ✅ |
| RF-26 | Tela cheia. | Tecla **F**. | ✅ |

### 3.4 BINGO

| ID | Requisito | Critério de aceite | Status |
|---|---|---|---|
| RF-30 | Existe um **botão BINGO** na tela. | Botão grande e vermelho no painel; tecla **B**. | ✅ |
| RF-31 | Acionar o BINGO pausa o automático. | O automático fica pausado até o locutor decidir. | ✅ |
| RF-32 | O locutor decide o resultado. | Opções: **Enter** confirmado e encerrar; **C** confirmado e continuar (prêmios múltiplos); **Esc** alarme falso. | ✅ |
| RF-33 | Espaço não confirma o bingo por engano. | Com qualquer janela aberta, Espaço é ignorado. | ✅ |
| RF-34 | Cada pedido de bingo é registrado. | Guarda a pedra nº, o último número, o resultado e o horário. | ✅ |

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

### 3.6 Atalhos de teclado (resumo)

| Tecla | Ação |
|---|---|
| `Espaço` / `→` | Próximo número |
| `B` | BINGO |
| `A` | Liga/desliga o automático |
| `P` | Pausa/retoma o automático |
| `+` / `−` | Intervalo ±1 s |
| `U` / `Backspace` | Desfazer |
| `S` / `V` | Som / voz |
| `N` | Novo jogo |
| `H` | Histórico |
| `F` | Tela cheia |
| `?` | Ajuda |
| `Esc` | Fecha a janela aberta |

Regras: atalhos são ignorados enquanto se digita em um campo e quando há Ctrl/Alt/Cmd pressionado. Com uma janela aberta, só valem as teclas da própria janela.

## 4. Modelo de dados (localStorage)

```jsonc
// bingo3000:settings
{ "totalBalls": 75, "intervalSec": 5, "autoStart": false, "sound": true, "voice": false }

// bingo3000:current  (jogo em andamento) e cada item de bingo3000:history
{
  "version": 1,
  "id": "lq2k3a-1x9f0",
  "totalBalls": 75,
  "intervalSec": 5,
  "drawn":   [42, 7, 61],                 // ordem do sorteio
  "drawnAt": [1766340000000, 1766340005000, 1766340010000],
  "bingos":  [{ "atBall": 3, "lastNumber": 61, "outcome": "confirmed", "at": 1766340012000 }],
  "status": "finished",                   // playing | finished | interrupted
  "startedAt": 1766339990000,
  "endedAt": 1766340013000
}
```

## 5. Backlog (ideias para próximas versões)

- Importar o JSON exportado (restaurar o histórico em outro navegador).
- Gerar e imprimir cartelas de jogadores e conferir um bingo pelo número da cartela.
- Tipos de prêmio nomeados (linha, quadra, quina, cartela cheia).
- Tema claro e alto contraste; escolha de paleta.
- PWA (instalável e offline com service worker).
- Voz com sotaques/velocidade configuráveis e "frases" tradicionais de bingo.
