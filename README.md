# Desafio Mais Orquídeas — versão pública

Jogo de cartas de cultivo de orquídeas para os clientes da Mais Orquídeas.
Fase 1 (Cattleyas): banco de 30 perguntas de cultivo (6 por planta),
sorteia 15 por partida sem repetir + 5 ataques de praga, 5 cartas.
Fase 2 (Coelogyne — cristata, ochroleuca, intermedia, flaccida; o jogador
escolhe a inicial): banco de 24 perguntas de Coelogyne (6 por espécie),
sorteia 12 por partida sem repetir + 4 ataques, 4 cartas, segundo vaso no
orquidário (2x mais água que a Cattleya, vaso marrom, floração pendente).
Cada partida vê perguntas diferentes (sorteio determinístico pelo id da
partida, em data.js buildSteps/drawQuestions).
Regra (2026-12-21): 3 acertos de cultivo = 1 carta; o ataque de praga vem
depois do bloco e NÃO conta nos 3 da próxima carta. Gabarito = todas as
perguntas certas E todas as pragas resolvidas. O cupom de 15% (código
DESAFIO15, criado na loja, válido até 25/12/2026) só vale para quem
gabaritar as DUAS fases, uma única vez. A Fase 2 é aberta pra todo
mundo (decisão 2026-12-21), sem trava das cartas da Fase 1. Depois de 25/12 a exibição desliga
sozinha (`COUPON_UNTIL` em data.js / ambiente; `off` desliga na hora) sem
apagar a lógica de gabarito. Artes da Coelogyne criadas em 2026-12-21 (`public/assets/coelogyne-*.png`,
7 por espécie, vaso marrom, floração pendente).
Status: PUBLICADO em 2026-12-21 com autorização do Felipão (push no
GitHub + deploy automático Vercel em jogo-orquideas.vercel.app, embutido
em maisorquideas.com.br/desafio-mais-orquideas). Recuperação de senha por
e-mail segue pendente (Resend) e a semente dourada foi mantida, por
decisão dele.

> Esta é a versão pública, com login, progresso salvo no servidor e ranking
> compartilhado. A versão de teste que roda dentro do Muse não tem link
> público; esta aqui é a que vai para a hospedagem.

## Rodar no seu computador

Pré-requisito: Node.js 22.5 ou mais novo. Sem `DATABASE_URL` o banco é
o SQLite embutido no Node — não precisa instalar nada além do Node.
Com `DATABASE_URL` (produção, Postgres), o `npm install` instala o
driver `pg`.

```bash
npm install   # não há dependências; só valida o projeto
npm start     # abre em http://localhost:3000
```

Abrir no navegador: http://localhost:3000

O banco de dados é criado sozinho na primeira execução, em
`data/game.db`. Ele começa vazio — nenhum jogador de teste vem junto.

Variáveis de ambiente:

| Variável | O que faz | Padrão |
|---|---|---|
| `PORT` | Porta do servidor | `3000` |
| `PUBLIC_BASE_URL` | Endereço público do jogo, usado nos links de "Indicar amigos" e de compartilhar | `http://localhost:PORT` |
| `GAME_DB` | Caminho do arquivo SQLite | `./data/game.db` |
| `DATABASE_URL` | Quando definido, o jogo usa um Postgres gerenciado (Neon/Supabase) em vez do SQLite local | — |
| `RESEND_API_KEY` | Chave do Resend, para enviar o código de recuperação de senha por e-mail. Sem ela, o "esqueci a senha" devolve erro claro em vez de quebrar | — |
| `RESEND_FROM` | Remetente do e-mail de recuperação, ex.: `Desafio Mais Orquídeas <oi@maisorquideas.com.br>` | — |

## Como o jogo funciona

- **Login:** nome completo + celular (WhatsApp com DDD) + senha. O celular
  aceita 8 ou 9 dígitos depois do DDD e é normalizado sozinho (acrescenta
  o 9 quando falta). Sem código de verificação.
- **Partida:** blocos de 3 perguntas de cultivo com um ataque de praga
  depois de cada bloco. A cada 3 acertos DE CULTIVO desbloqueia uma carta
  (a praga não conta); fase 1 na ordem Helen Brown, Sweet Anniversary,
  Irene Finney, Pastoral Innocence, Chia Lin; fase 2 começando pela
  Coelogyne escolhida. Quem erra vê a resposta certa e a explicação.
- **Ataques de praga:** a tela mostra só "Ataque de praga!" e os sintomas.
  O nome da praga nunca aparece antes da resposta — só na explicação
  depois de responder. Ordem: cochonilha, pulgão, lesma, ácaro (pegadinha:
  inseticida comum NÃO funciona) e fungo, o pior de todos.
- **Mascote:** o jogador escolhe uma das 5 plantas. 5 estágios — semente,
  mudinha, planta adulta, botão e flor. O botão aparece no estágio 4 e
  abre em flor no 5. A flor tem a cor da planta escolhida (Pastoral branca,
  Chia Lin vermelha, Sweet Anniversary rosa forte, Irene Finney rosa claro,
  Helen Brown verde).
- **Pontos:** acerto +10 (pergunta ou praga), carta desbloqueada +20, completar as cartas da fase +50,
  florescer +100. Cronômetro de tempo decorrido (não é contagem regressiva).
- **Ranking:** soma da melhor partida da fase 1 com a melhor da fase 2,
  por pontos e, empatando, pelo menor tempo total; acertos exibidos por
  fase (Fase 1 X/15 · Fase 2 X/12). Quem só terminou uma fase mantém os
  pontos dela. Botão "Ver o ranking" na tela inicial e na tela de resultado.
  O ranking é contínuo: não tem prazo nem temporada, nunca zera, e o
  reinício do servidor não apaga nada — em produção o banco é o Postgres
  externo (Supabase), então os dados sobrevivem a reinícios e deploys.
- **Mapa das fases:** um caminho sinuoso estilo Candy Crush na tela inicial:
  5 paradas, uma por carta na ordem de desbloqueio, ziguezagueando pela
  trilha pontilhada — foto da carta quando desbloqueada, 🔒 "Carta
  secreta" nas que faltam, e o marcador "📍 Você está aqui" na próxima
  carta a desbloquear. A Fase 2 é a última parada do caminho, só com "?".
- **Compartilhar:** cada carta desbloqueada tem botão de compartilhar
  ("Ganhei a carta ..."), a imagem de conquista tem nome, pontos, tempo,
  mascote florida e o cupom de 15%, e o botão "Indicar amigos" compartilha
  o link público do jogo.
- **Jogar de novo:** pode jogar de novo quando quiser, quantas vezes
  quiser — até quem já fez 100%. O ranking mostra uma linha por jogador,
  somando só a melhor partida de cada fase, então jogar de novo não
  duplica ninguém no ranking.
  O cupom DESAFIO15 (15%) só vale gabaritando as duas fases, uma vez.

## Publicar (hospedagem)

O jogo é um app Node.js com um arquivo SQLite. Qualquer hospedagem
gratuita de Node serve. Exemplos:

### Vercel (grátis, sem cartão, recomendado para começar)

1. Suba esta pasta para um repositório no GitHub.
2. Na Vercel, entre com o GitHub e clique em **Add New → Project → Import**
   no repositório.
3. Framework: **Other**. Não precisa de Build Command — a Vercel roda o
   `npm install` sozinha.
4. Em **Environment Variables**, adicione:
   - `DATABASE_URL` = a string de conexão do Postgres no Supabase (plano
     grátis, sem cartão). É ela que faz os cadastros e o ranking
     sobreviverem a reinícios e deploys.
   - `PUBLIC_BASE_URL` = o endereço do serviço (ex.:
     `https://jogo-orquideas.vercel.app`). Se não preencher, o jogo usa
     o `VERCEL_URL` que a Vercel injeta sozinha.
5. Deploy. O endereço do serviço é o link para mandar aos clientes.

> Como funciona na Vercel: os arquivos de `public/` são servidos
> estaticamente e as rotas `/api/*` vão para a função serverless em
> `api/index.js`, que é o mesmo handler do `server.js` local. O plano
> Hobby é grátis e não pede cartão. Os dados ficam no Postgres do
> Supabase (`DATABASE_URL`), nunca no disco da função.

### Render (grátis, mas pede cartão em contas novas)

> Atenção (dez/2026): o Render passou a exigir um cartão de crédito para
> criar qualquer serviço em contas novas, mesmo no plano grátis — só uma
> autorização temporária de US$ 1, sem cobrança, mas cartão. Por isso a
> Vercel acima virou o caminho recomendado sem cartão.

1. Suba esta pasta para um repositório no GitHub (ou GitLab/Bitbucket).
2. No Render, crie **New → Web Service** e escolha o repositório — ou
   **New → Blueprint**, que lê o `render.yaml` desta pasta e cria o
   serviço com os comandos certos.
3. **Build Command:** `npm install`
4. **Start Command:** `npm start`
5. Em **Environment**, adicione:
   - `DATABASE_URL` = a string de conexão do Postgres no Supabase (plano
     grátis, sem cartão). É ela que faz os cadastros e o ranking
     sobreviverem a reinícios e deploys.
   - `PUBLIC_BASE_URL` = o endereço do serviço (ex.:
     `https://desafio-maisorquideas.onrender.com`). Se não preencher, o
     jogo usa o `RENDER_EXTERNAL_URL` que o Render injeta sozinho.
   - A porta (`PORT`) o Render injeta sozinho — não precisa configurar.
6. Deploy. O endereço do serviço é o link para mandar aos clientes.

> Atenção, plano grátis do Render: o serviço "dorme" depois de um tempo
> sem uso (a primeira abertura demora alguns segundos). O disco também é
> apagado a cada deploy — por isso o jogo usa o Postgres do Supabase
> (`DATABASE_URL`) e não o SQLite local: com o Postgres, cadastros e
> ranking ficam guardados fora do Render e não somem nunca. Sem
> `DATABASE_URL` o jogo cai no SQLite local e os dados se perdem a cada
> reinício/deploy.

### Railway (grátis com créditos)

1. Suba o repositório no GitHub.
2. No Railway, **New Project → Deploy from GitHub**, escolha o repositório.
3. Em **Variables**, adicione `PUBLIC_BASE_URL` com o endereço gerado
   (o Railway mostra o domínio em Settings → Networking → Generate Domain).
4. O Railway também apaga o disco no plano sem volume: para manter os
   dados, adicione um **Volume** apontando para a pasta `data`.

### Fly.io (grátis com limites)

1. Instale o `flyctl` e rode `fly launch` dentro desta pasta.
2. Crie um volume para os dados (`fly volumes create data --size 1`) e
   ajuste o `fly.toml` para montar o volume em `/app/data`, com
   `GAME_DB=/app/data/game.db`.
3. Defina `PUBLIC_BASE_URL` com `fly secrets set PUBLIC_BASE_URL=https://<seu-app>.fly.dev`.

### GoDaddy

A hospedagem compartilhada comum (cPanel) **não** roda app Node.js. Só
serve se o plano tiver suporte a Node.js (alguns planos "Hospedagem
Linux com Node" ou VPS/dedicado têm). Se o plano do Felipe tiver, basta
subir os arquivos, rodar `npm start` e apontar o domínio para a porta do
app. Se não tiver, use uma das opções gratuitas acima.

## Testes

```bash
node test/verify.js     # ponta a ponta: cadastro, partida, ranking, replay
node test/postgres.js   # a mesma verificação, contra um Postgres (DATABASE_URL)
```

O teste sobe o servidor num banco temporário, cadastra duas jogadoras,
joga uma partida perfeita (15 perguntas + 5 pragas, 450 pontos) e a fase 2, confere as cartas, a
mascote florida, o ranking, a regra de não jogar de novo e o texto de
indicar amigos — e apaga tudo depois. Não toca no banco real.

## Estrutura

```
server.js            servidor (Node puro; o banco é o SQLite local ou o
                     Postgres, conforme DATABASE_URL)
data.js              plantas, perguntas/pragas das 2 fases, pontos, cupom
db.js                escolhe o backend: Postgres (DATABASE_URL) ou SQLite
db-sqlite.js         banco SQLite local: jogadores, sessões, partidas, respostas
db-pg.js             banco Postgres (Neon/Supabase): mesmas tabelas e regras
public/
  index.html         telas do jogo
  app.js             lógica do navegador (login, jogo, ranking, compartilhar)
  style.css          cores da marca (#f7eb43, #1e5175, #0d2e45)
  assets/            fotos das 5 cartas + arte da marca
test/verify.js       verificação de ponta a ponta (SQLite local)
test/postgres.js     verificação de ponta a ponta contra um Postgres
```
