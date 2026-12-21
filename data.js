// Desafio Mais Orquídeas — dados do jogo (Fase 1: Cattleyas).
// Textos aprovados por Felipe (Mestre) em 2026-12-08. As perguntas 10, 11 e 13
// são as versões novas, trocadas após o teste do protótipo.
// REGRA: o nome da praga NUNCA aparece antes da resposta. Nas perguntas de
// ataque só vão os sintomas; o nome só aparece na explicação pós-resposta.
'use strict';

const STORE_WHATSAPP_CHANNEL = 'https://whatsapp.com/channel/0029Vb6iTOI5kg7FcnF4ec1n';

const PLANTS = [
  {
    id: 'helen',
    name: 'RLC Memoria Helen Brown',
    short: 'Helen Brown',
    photo: '/assets/helen-brown-carta.jpg',
    flowerColor: '#7cb342',
    lipColor: '#ad1457',
    stageOrder: 1,
    // Arte real do Mestre: a planta crescendo de semente até flor.
    stages: [
      '/assets/helen-semente.png',
      '/assets/helen-mudinha.png',
      '/assets/helen-adulta.png',
      '/assets/helen-botao.png',
      '/assets/helen-flor.png',
    ],
    healthy: '/assets/helen-saudavel.png',
    wilted: '/assets/helen-murcha.png',
    dead: '/assets/helen-morta.png',
  },
  {
    id: 'sweet',
    name: 'RLC Sweet Anniversary',
    short: 'Sweet Anniversary',
    photo: '/assets/sweet-anniversary-carta.jpg',
    flowerColor: '#d81b60',
    lipColor: '#8e0047',
    stageOrder: 2,
    // Arte real do Mestre: a planta crescendo de semente até flor.
    stages: [
      '/assets/sweet-semente.png',
      '/assets/sweet-mudinha.png',
      '/assets/sweet-adulta.png',
      '/assets/sweet-botao.png',
      '/assets/sweet-flor.png',
    ],
    healthy: '/assets/sweet-saudavel.png',
    wilted: '/assets/sweet-murcha.png',
    dead: '/assets/sweet-morta.png',
  },
  {
    id: 'irene',
    name: 'RLC Irene Finney',
    short: 'Irene Finney',
    photo: '/assets/irene-finney-carta.jpg',
    flowerColor: '#f48fb1',
    lipColor: '#c2185b',
    stageOrder: 3,
    // Arte real do Mestre: a planta crescendo de semente até flor.
    stages: [
      '/assets/irene-semente.png',
      '/assets/irene-mudinha.png',
      '/assets/irene-adulta.png',
      '/assets/irene-botao.png',
      '/assets/irene-flor.png',
    ],
    wilted: '/assets/irene-murchinha.png',
    dead: '/assets/irene-morta.png',
  },
  {
    id: 'pastoral',
    name: 'RLC Pastoral Innocence',
    short: 'Pastoral Innocence',
    photo: '/assets/pastoral-innocence-carta.jpg',
    flowerColor: '#ffffff',
    lipColor: '#f2d06b',
    stageOrder: 4,
    // Arte real do Mestre: a planta crescendo de semente até flor.
    // (A tira veio com 6 plantas — uma adulta grande extra foi descartada.)
    stages: [
      '/assets/pastoral-semente.png',
      '/assets/pastoral-mudinha.png',
      '/assets/pastoral-adulta.png',
      '/assets/pastoral-botao.png',
      '/assets/pastoral-flor.png',
    ],
    healthy: '/assets/pastoral-saudavel.png',
    wilted: '/assets/pastoral-murcha.png',
    dead: '/assets/pastoral-morta.png',
  },
  {
    id: 'chia',
    name: 'RLC Chia Lin New City',
    short: 'Chia Lin',
    photo: '/assets/chia-lin-carta.jpg',
    flowerColor: '#c8102e',
    lipColor: '#7f0012',
    stageOrder: 5,
    // Arte real do Mestre: a planta crescendo de semente até flor.
    // (A tira da Chia veio junto com o par saudável/morta na mesma imagem.)
    stages: [
      '/assets/chia-semente.png',
      '/assets/chia-mudinha.png',
      '/assets/chia-adulta.png',
      '/assets/chia-botao.png',
      '/assets/chia-flor.png',
    ],
    healthy: '/assets/chia-saudavel.png',
    wilted: '/assets/chia-murcha.png',
    dead: '/assets/chia-morta.png',
  },
];

const UNLOCK_ORDER = ['helen', 'sweet', 'irene', 'pastoral', 'chia'];

const QUESTIONS = [
  {
    id: 'q1', block: 1, plantId: 'helen',
    question: 'Qual é a melhor luz para uma Cattleya?',
    options: ['Sol forte o dia todo, sem nenhuma sombra', 'Sombra total, sem nenhuma luz direta', 'Luz bem clara, com sol suave da manhã', 'Só luz de lâmpada, sem nenhuma luz natural'],
    correct: 2,
    explanation: 'Cattleya gosta de muita claridade, mas sol forte queima a folha.',
  },
  {
    id: 'q2', block: 1, plantId: 'helen',
    question: 'Quando regar?',
    options: ['Todo dia, sem falta, mesmo com o substrato molhado', 'Uma vez por mês, mesmo no calor do verão', 'Só quando florir, e nunca antes disso', 'Só quando o substrato estiver quase seco'],
    correct: 3,
    explanation: 'O substrato encharcado apodrece a raiz. Deixa secar quase tudo entre as regas.',
  },
  {
    id: 'q3', block: 1, plantId: 'helen',
    question: 'Qual substrato é o certo?',
    options: ['Terra comum de jardim, bem compactada no vaso', 'Areia pura, sem nada misturado junto', 'Casca de pinus com carvão, bem drenado', 'Terra com esterco, bem curtido e misturado'],
    correct: 2,
    explanation: 'A raiz precisa respirar e a água tem que escoar. Terra comum sufoca a raiz.',
  },
  {
    id: 'q4', block: 2, plantId: 'sweet',
    question: 'Como adubar?',
    options: ['Adubo forte toda semana, com o substrato seco', 'Adubo diluído, uma vez por semana, no substrato úmido', 'Só adubar quando florir, e parar depois disso', 'Não precisa adubar, a planta se vira sozinha'],
    correct: 1,
    explanation: 'Adubo fraco e sempre: "pouco e sempre" vale mais que muito de uma vez.',
  },
  {
    id: 'q5', block: 2, plantId: 'sweet',
    question: 'Quando replantar?',
    options: ['Quando o substrato estiver velho ou o vaso pequeno, depois da floração', 'Todo mês, sem falta, mesmo que a planta esteja florida', 'No meio da floração, com a planta cheia de flores', 'Nunca, a planta vive bem apertada no vaso pequeno'],
    correct: 0,
    explanation: 'Replanta depois que florir, quando começar a sair raiz nova.',
  },
  {
    id: 'q6', block: 2, plantId: 'sweet',
    question: 'Qual temperatura ela aguenta?',
    options: ['Abaixo de 5°C sem problema, até com geada', 'Só acima de 35°C, no calor forte', 'Entre 15°C e 30°C, sem geada', 'Tanto faz, ela aguenta qualquer temperatura'],
    correct: 2,
    explanation: 'Cattleya é de clima quente a ameno. Frio forte e geada matam a planta.',
  },
  {
    id: 'q7', block: 3, plantId: 'irene',
    question: 'O que faz a Cattleya florir?',
    options: ['Muita luz e uma diferença de temperatura entre dia e noite', 'Deixar no escuro, sem nenhuma luz', 'Regar todo dia, sem deixar secar', 'Cortar as folhas, para a planta concentrar força'],
    correct: 0,
    explanation: 'Flor precisa de luz forte e de noites mais frescas que o dia.',
  },
  {
    id: 'q8', block: 3, plantId: 'irene',
    question: 'Para que serve o pseudobulbo?',
    options: ['Só enfeite, não serve para mais nada', 'Atrair inseto, para polinizar a flor', 'Segurar a flor, para ela não cair', 'Guardar água e alimento para a planta'],
    correct: 3,
    explanation: 'O bulbo é a reserva da planta. Bulbo murcho é sinal de sede ou raiz ruim.',
  },
  {
    id: 'q9', block: 3, plantId: 'irene',
    question: 'Qual umidade do ar é ideal?',
    options: ['Entre 50% e 70%, com ventilação', 'Ar bem seco, sem nenhuma umidade', '100%, sempre molhada, sem ventilação', 'Tanto faz, a umidade não influencia'],
    correct: 0,
    explanation: 'Umidade boa com vento: sem vento, umidade alta traz fungo.',
  },
  {
    id: 'q10', block: 4, plantId: 'pastoral',
    question: 'Qual o melhor lugar para deixar a Cattleya dentro de casa?',
    options: ['No banheiro, sem luz, com o vapor do chuveiro', 'Em cima da geladeira, com o calor do motor', 'Perto da janela, com luz clara e boa ventilação', 'No porão, no escuro, sem ventilação'],
    correct: 2,
    explanation: 'A Cattleya precisa de muita claridade e de ar circulando. Lugar escuro e abafado enfraquece a planta.',
  },
  {
    id: 'q11', block: 4, plantId: 'pastoral',
    question: 'A planta soltou uma raiz para fora do vaso. O que fazer?',
    options: ['Cortar a raiz, para a planta não gastar energia', 'Cobrir a raiz com terra, para ela voltar ao vaso', 'Trocar de vaso na hora, para um vaso maior', 'Deixar, é normal: a raiz aérea busca ar e umidade'],
    correct: 3,
    explanation: 'Raiz fora do vaso é normal na Cattleya. Ela respira por ali: não se corta.',
  },
  {
    id: 'q12', block: 4, plantId: 'pastoral',
    question: 'A folha ficou com mancha preta depois de sol forte. O que é?',
    options: ['Queimadura de sol', 'Doença grave, que vai matar a planta', 'Falta de água, a planta está com sede', 'Cochonilha, o bichinho branco que suga a folha'],
    correct: 0,
    explanation: 'Sol forte direto queima a folha. Muda para um lugar com luz clara, sem sol direto do meio-dia.',
  },
  {
    id: 'q13', block: 5, plantId: 'chia',
    question: 'Apareceu uma espata na planta. O que é isso?',
    options: ['É uma doença, tem que cortar antes que espalhe', 'É uma raiz nova, saindo para buscar umidade', 'É uma folha nova, ainda enrolada e verde', 'É a capinha de onde sai o botão, não se mexe'],
    correct: 3,
    explanation: 'A espata é a capinha que protege o botão. A Cattleya não tem haste: ela dá a espata e o botão já vem de dentro dela.',
  },
  {
    id: 'q14', block: 5, plantId: 'chia',
    question: 'A planta cresceu demais para o vaso. O que fazer?',
    options: ['Deixar apertada, a planta gosta de vaso cheio', 'Cortar as raízes, para caber no mesmo vaso', 'Dividir em mudas com pelo menos 3 bulbos cada', 'Plantar na terra, no canteiro do jardim'],
    correct: 2,
    explanation: 'Divide com 3 bulbos ou mais por muda, que ela pega bem e ainda rende muda nova.',
  },
  {
    id: 'q15', block: 5, plantId: 'chia',
    question: 'Vaso de barro ou de plástico?',
    options: ['Tanto faz, desde que tenha furo e drene bem', 'Só barro, porque plástico não deixa respirar', 'Só plástico, porque barro resseca demais', 'Sem vaso, direto na terra do jardim'],
    correct: 0,
    explanation: 'O que importa é drenagem e ventilação na raiz. Barro seca mais rápido, plástico segura mais umidade.',
  },
];

// Ataques de praga — os textos abaixo são internos do servidor. O campo
// `name` NUNCA é enviado ao jogador antes da resposta; só a `explanation`
// (depois de responder) revela qual praga era.
const PESTS = [
  {
    id: 'p1', name: 'cochonilha', afterBlock: 1,
    question: 'Apareceu uma bolinha branca grudada na folha. O que fazer?',
    options: ['Ignorar, some sozinho com o tempo', 'Isolar a planta e limpar com álcool ou óleo de neem', 'Jogar a planta fora, antes que passe para as outras', 'Regar mais, para lavar o bichinho da folha'],
    correct: 1,
    explanation: 'Isso é cochonilha. Ela se espalha rápido: isola a planta e limpa logo com álcool ou óleo de neem.',
  },
  {
    id: 'p2', name: 'pulgão', afterBlock: 2,
    question: 'Apareceu um bichinho verde/preto grudado no broto e na flor. O que fazer?',
    options: ['Ignorar, some sozinho com o tempo', 'Isolar a planta e lavar com água e sabão neutro ou óleo de neem', 'Cortar a planta toda, broto e flor juntos', 'Regar mais, para lavar o bichinho do broto'],
    correct: 1,
    explanation: 'Isso é pulgão. Ele suga a seiva do broto: isola a planta e lava com água e sabão neutro ou óleo de neem.',
  },
  {
    id: 'p3', name: 'lesma', afterBlock: 3,
    question: 'A folha e a flor foram comidas durante a noite. O que causa e como resolver?',
    options: ['Foi o vento, que quebrou a folha e a flor', 'Falta de adubo, a planta está fraca e murcha', 'Recolher à noite e deixar o local seco e limpo', 'Sol forte, que queimou a folha durante o dia'],
    correct: 2,
    explanation: 'Isso é lesma. Ela gosta de lugar úmido e escuro e come à noite: recolhe à noite e deixa o local seco e limpo.',
  },
  {
    id: 'p4', name: 'ácaro', afterBlock: 4,
    question: 'A folha ficou manchada, prateada e sem brilho, com teia fina embaixo. O que resolve?',
    options: ['Passar inseticida comum, que mata qualquer bichinho', 'Passar acaricida e aumentar a umidade do ar', 'Passar adubo forte, para a planta se recuperar', 'Regar todo dia, para lavar a teia da folha'],
    correct: 1,
    explanation: 'Isso é ácaro — e ácaro não é inseto, por isso inseticida comum NÃO funciona. Precisa de acaricida e de aumentar a umidade do ar.',
  },
  {
    id: 'p5', name: 'fungo', afterBlock: 5,
    question: 'Apareceu mancha preta e mole na folha e no bulbo, com cheiro ruim. O que fazer?',
    options: ['Cortar a parte doente com ferramenta limpa e isolar a planta', 'Regar mais, para hidratar a folha doente', 'Deixar no escuro, longe do sol forte', 'Passar adubo na mancha, para fortalecer a folha'],
    correct: 0,
    explanation: 'Isso é fungo, o pior de todos. Vem de água demais e falta de ventilação: corta a parte doente com ferramenta limpa, isola a planta e melhora a ventilação.',
  },
];

// Sequência de 20 passos: bloco de 3 perguntas, ataque de praga, e assim por
// diante; o fungo é o ataque final, depois do último bloco, antes de florescer.
// REGRA (Felipão, 2026-12-21): 3 acertos de CULTIVO = 1 carta; o ataque de
// praga vem depois do bloco e NÃO conta nos 3 da próxima carta.
const STEPS = [];
for (let block = 1; block <= 5; block++) {
  for (const q of QUESTIONS.filter((x) => x.block === block)) {
    STEPS.push({ kind: 'quiz', ref: q.id });
  }
  const pest = PESTS.find((p) => p.afterBlock === block);
  STEPS.push({ kind: 'pest', ref: pest.id });
}

// ---------- Fase 2: Coelogyne (Felipão, 2026-12-21) ----------
// 4 espécies, jogador escolhe uma para começar (ela é a 1ª carta e o vaso
// novo do orquidário). Mesma estrutura da fase 1: 3 acertos de cultivo =
// 1 carta, ataque de praga depois de cada bloco sem contar nos 3.
// Coelogyne: 2x mais água que Cattleya, semiterrestre (vaso marrom),
// floração pendente (cascata). Artes reais criadas em 2026-12-21 a partir
// das fotos de floração do Drive (7 por espécie: semente, mudinha, adulta,
// botão, flor, murcha, morta; a carta usa a arte da flor).
function coelogynePlant(id, name, short, flowerColor, lipColor) {
  const base = `/assets/coelogyne-${id}`;
  return {
    id, name, short, phase: 2, waterFactor: 2, pot: 'marrom', placeholderArt: false,
    photo: `${base}-flor.png`, flowerColor, lipColor,
    stages: [`${base}-semente.png`, `${base}-mudinha.png`, `${base}-adulta.png`, `${base}-botao.png`, `${base}-flor.png`],
    wilted: `${base}-murcha.png`, dead: `${base}-morta.png`,
  };
}
const COELOGYNE_PLANTS = [
  coelogynePlant('cristata', 'Coelogyne cristata', 'Cristata', '#ffffff', '#f2c230'),
  coelogynePlant('ochroleuca', 'Coelogyne cristata ochroleuca', 'Ochroleuca', '#fff8e1', '#e8a33d'),
  coelogynePlant('intermedia', 'Coelogyne intermedia', 'Intermedia', '#ffffff', '#d98a2b'),
  coelogynePlant('flaccida', 'Coelogyne flaccida', 'Flaccida', '#fff3d6', '#8a5a2b'),
];
const PHASE2_ORDER = COELOGYNE_PLANTS.map((x) => x.id);

// 12 perguntas de cultivo de Coelogyne (3 por espécie). Fatos conferidos
// em fontes de cultivo em 2026-12-21: floração pendente em cascata,
// repouso frio/seco no inverno (cristata/flaccida), substrato drenante
// com retenção (casca fina + esfagno/fibra), vaso largo e raso para o
// rizoma horizontal, umidade alta com ventilação, adubo diluído no
// crescimento e pausa no repouso, divisão só quando necessária.
const PHASE2_QUESTIONS = [
  { id: 'c1', block: 1, plantId: 'cristata',
    question: 'Comparada com a Cattleya, quanta água a Coelogyne quer no crescimento?',
    options: ['Metade da água, ela gosta de secar bem', 'O dobro de água, substrato levemente úmido', 'A mesma coisa, rega igualzinha', 'Quase nada, só borrifar de vez em quando'],
    correct: 1,
    explanation: 'Coelogyne bebe o dobro da Cattleya: no crescimento o substrato fica levemente úmido, sem encharcar.' },
  { id: 'c2', block: 1, plantId: 'cristata',
    question: 'Qual substrato combina com a Coelogyne semiterrestre?',
    options: ['Terra comum bem compactada', 'Areia pura, sem mistura', 'Casca fina com esfagno ou fibra, drenante mas que segura umidade', 'Só carvão grosso, secando na hora'],
    correct: 2,
    explanation: 'Ela é semiterrestre: substrato que drena, mas segura um pouco de umidade — casca fina com esfagno ou fibra de coco.' },
  { id: 'c3', block: 1, plantId: 'cristata',
    question: 'A cristata vegeta, mas não floresce. O que costuma faltar?',
    options: ['Repouso de inverno fresco, com rega bem reduzida', 'Mais adubo forte no inverno', 'Sol forte o dia todo no verão', 'Rega diária o ano inteiro, sem pausa'],
    correct: 0,
    explanation: 'A cristata é de montanha fria: sem inverno fresco e seco, com rega reduzida, o botão não se forma.' },
  { id: 'c4', block: 2, plantId: 'ochroleuca',
    question: 'Como nasce a floração da Coelogyne?',
    options: ['Haste ereta para cima, igual Cattleya', 'Direto da folha, sem haste', 'Cacho pendente, caindo em cascata', 'Enterrada no substrato, escondida'],
    correct: 2,
    explanation: 'A floração da Coelogyne é pendente: o cacho cai em cascata, por isso ela pede altura livre embaixo do vaso.' },
  { id: 'c5', block: 2, plantId: 'ochroleuca',
    question: 'Qual luz a Coelogyne prefere?',
    options: ['Sol forte do meio-dia, sem sombra', 'Escuro total, longe da janela', 'Luz clara indireta, sem sol forte direto', 'Só lâmpada, sem luz natural'],
    correct: 2,
    explanation: 'Muita claridade, mas sol forte direto queima a folha fina da Coelogyne.' },
  { id: 'c6', block: 2, plantId: 'ochroleuca',
    question: 'Quando dividir a touceira de Coelogyne?',
    options: ['Todo ano, para render muda', 'Só quando necessário, com vários pseudobulbos por muda', 'No meio da floração, com cacho aberto', 'Nunca olhar o vaso, deixar apertar até quebrar'],
    correct: 1,
    explanation: 'Coelogyne não gosta de ser mexida: divide só quando precisa, com pelo menos 4 pseudobulbos por muda, depois da floração.' },
  { id: 'c7', block: 3, plantId: 'intermedia',
    question: 'Qual umidade do ar ajuda a Coelogyne?',
    options: ['Ar bem seco, sem umidade', 'Umidade alta, com boa ventilação', '100% molhada, sem vento nenhum', 'Tanto faz, umidade não importa'],
    correct: 1,
    explanation: 'Umidade alta com ar circulando: sem ventilação, umidade demais traz fungo.' },
  { id: 'c8', block: 3, plantId: 'intermedia',
    question: 'Qual vaso combina com o crescimento da Coelogyne?',
    options: ['Vaso alto e estreito, bem apertado', 'Vaso largo e raso, com espaço para o rizoma andar', 'Sem vaso, direto na terra do jardim', 'Vaso sem furo, para segurar a água'],
    correct: 1,
    explanation: 'O rizoma anda na horizontal: vaso largo e raso (ou cesta) dá espaço e ainda deixa o cacho pendente cair livre.' },
  { id: 'c9', block: 3, plantId: 'intermedia',
    question: 'Como adubar a Coelogyne?',
    options: ['Adubo forte toda semana, o ano todo', 'Adubo diluído no crescimento e pausa no repouso', 'Só adubar quando estiver florida', 'Nunca adubar, ela se vira sozinha'],
    correct: 1,
    explanation: 'Adubo fraco e diluído na primavera/verão; no repouso de inverno, pausa total.' },
  { id: 'c10', block: 4, plantId: 'flaccida',
    question: 'De onde sai o cacho da flaccida?',
    options: ['Da ponta da folha mais velha', 'Da base do pseudobulbo maduro, pendente', 'Da raiz aérea, fora do vaso', 'Do meio do pseudobulbo, furando ele'],
    correct: 1,
    explanation: 'O cacho sai da base do pseudobulbo maduro e pende para baixo, com perfume forte.' },
  { id: 'c11', block: 4, plantId: 'flaccida',
    question: 'Como fica a rega da flaccida ao longo do ano?',
    options: ['Generosa no crescimento e reduzida no inverno', 'Igual o ano todo, sem mudar nada', 'Só no inverno, seca no verão', 'Uma vez por mês, mesmo no calor'],
    correct: 0,
    explanation: 'No crescimento ela bebe bem (o dobro da Cattleya); no inverno a rega cai bastante, no repouso.' },
  { id: 'c12', block: 4, plantId: 'flaccida',
    question: 'No repouso, até onde pode reduzir a água?',
    options: ['Até o pseudobulbo murchar bem', 'Zero água por meses, sem olhar', 'Só o suficiente para o pseudobulbo não murchar', 'Manter encharcada, igual ao verão'],
    correct: 2,
    explanation: 'Repouso não é abandono: pouca água, só para o pseudobulbo — a reserva da planta — não murchar.' },
];

// Ataques da fase 2: mesmas pragas/sintomas da fase 1 (nome só na
// explicação), um depois de cada bloco, sem contar nos 3 da carta.
const PHASE2_PESTS = [PESTS[0], PESTS[1], PESTS[2], PESTS[4]].map((p, i) => ({
  ...p, id: `cp${i + 1}`, afterBlock: i + 1,
}));

const ALL_PLANTS = [...PLANTS, ...COELOGYNE_PLANTS];

// Passos de uma fase. Fase 2: o bloco da espécie escolhida vem primeiro
// (a 1ª carta é ela), os outros na ordem fixa. Cada bloco: 3 perguntas
// de cultivo + 1 ataque de praga (que não conta para a carta).
function buildSteps(phase, firstPlantId) {
  if (phase !== 2) return STEPS;
  const order = [firstPlantId, ...PHASE2_ORDER.filter((id) => id !== firstPlantId)]
    .filter((id) => PHASE2_ORDER.includes(id));
  const steps = [];
  order.forEach((plantId, idx) => {
    for (const q of PHASE2_QUESTIONS.filter((x) => x.plantId === plantId)) {
      steps.push({ kind: 'quiz', ref: q.id });
    }
    steps.push({ kind: 'pest', ref: PHASE2_PESTS[idx].id });
  });
  return steps;
}

function unlockOrderFor(phase, firstPlantId) {
  if (phase !== 2) return UNLOCK_ORDER;
  return [firstPlantId, ...PHASE2_ORDER.filter((id) => id !== firstPlantId)]
    .filter((id) => PHASE2_ORDER.includes(id));
}

const PHASES = {
  1: { id: 1, name: 'Cattleyas', plants: PLANTS, questions: QUESTIONS, pests: PESTS },
  2: { id: 2, name: 'Coelogyne', plants: COELOGYNE_PLANTS, questions: PHASE2_QUESTIONS, pests: PHASE2_PESTS },
};

// Embaralhamento POR PARTIDA: a ordem das alternativas de cada passo é
// sorteada a partir do id da partida + índice do passo. É determinístico —
// a mesma partida sempre vê a mesma ordem, em qualquer instância do
// servidor, sem precisar guardar nada no banco — e muda a cada partida
// nova, então ninguém decora a letra da resposta certa.
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function permFor(runId, stepIndex) {
  const seed = (Math.imul(runId, 2654435761) + Math.imul(stepIndex + 1, 97) + 11) >>> 0;
  const rand = mulberry32(seed);
  const perm = [0, 1, 2, 3];
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  return perm;
}

// Alternativas de um item na ordem da partida, com o índice da certa já
// nessa ordem embaralhada.
function presentedOptions(item, runId, stepIndex) {
  const perm = permFor(runId, stepIndex);
  return {
    options: perm.map((k) => item.options[k]),
    correctIndex: perm.indexOf(item.correct),
  };
}

const COUPON_CODE = 'DESAFIO15'; // 15%, só gabaritando as duas fases
// Validade do cupom (Felipão, 2026-12-21): até 25/12/2026; nessa data sai
// do jogo. Para desligar a exibição sem apagar a lógica de gabarito das
// duas fases: COUPON_UNTIL=off (ou uma data passada) no ambiente, ou
// trocar a data abaixo. Depois da validade, prize continua true no
// backend, mas prizeCode vem null e a tela não mostra código nenhum.
const COUPON_UNTIL = process.env.COUPON_UNTIL || '2026-12-25';
function couponCodeFor(now = new Date()) {
  if (!COUPON_UNTIL || COUPON_UNTIL === 'off') return null;
  const todaySP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
  return todaySP <= COUPON_UNTIL ? COUPON_CODE : null;
}

const POINTS = {
  correct: 10,
  unlock: 20,
  completeAll: 50,
  flower: 100,
};

const STAGE_NAMES = ['Semente', 'Mudinha', 'Planta adulta', 'Botão', 'Flor'];

module.exports = {
  STORE_WHATSAPP_CHANNEL,
  PLANTS,
  COELOGYNE_PLANTS,
  ALL_PLANTS,
  PHASES,
  PHASE2_ORDER,
  PHASE2_QUESTIONS,
  PHASE2_PESTS,
  COUPON_CODE,
  COUPON_UNTIL,
  couponCodeFor,
  buildSteps,
  unlockOrderFor,
  UNLOCK_ORDER,
  QUESTIONS,
  PESTS,
  STEPS,
  POINTS,
  STAGE_NAMES,
  permFor,
  presentedOptions,
};
