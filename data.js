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
    photo: '/assets/helen-brown.png',
    flowerColor: '#7cb342',
    lipColor: '#ad1457',
    stageOrder: 1,
  },
  {
    id: 'sweet',
    name: 'RLC Sweet Anniversary',
    short: 'Sweet Anniversary',
    photo: '/assets/sweet-anniversary-circulo.png',
    flowerColor: '#d81b60',
    lipColor: '#8e0047',
    stageOrder: 2,
  },
  {
    id: 'irene',
    name: 'RLC Irene Finney',
    short: 'Irene Finney',
    photo: '/assets/irene-finney.png',
    flowerColor: '#f48fb1',
    lipColor: '#c2185b',
    stageOrder: 3,
  },
  {
    id: 'pastoral',
    name: 'RLC Pastoral Innocence',
    short: 'Pastoral Innocence',
    photo: '/assets/pastoral-innocence.png',
    flowerColor: '#ffffff',
    lipColor: '#f2d06b',
    stageOrder: 4,
  },
  {
    id: 'chia',
    name: 'RLC Chia Lin New City',
    short: 'Chia Lin',
    photo: '/assets/chia-lin-new-city.png',
    flowerColor: '#c8102e',
    lipColor: '#7f0012',
    stageOrder: 5,
  },
];

const UNLOCK_ORDER = ['helen', 'sweet', 'irene', 'pastoral', 'chia'];

const QUESTIONS = [
  {
    id: 'q1', block: 1, plantId: 'helen',
    question: 'Qual é a melhor luz para uma Cattleya?',
    options: ['Sol forte o dia todo', 'Luz bem clara, com sol suave da manhã', 'Sombra total', 'Só luz de lâmpada'],
    correct: 1,
    explanation: 'Cattleya gosta de muita claridade, mas sol forte queima a folha.',
  },
  {
    id: 'q2', block: 1, plantId: 'helen',
    question: 'Quando regar?',
    options: ['Todo dia, sem falta', 'Só quando o substrato estiver quase seco', 'Uma vez por mês', 'Só quando florir'],
    correct: 1,
    explanation: 'O substrato encharcado apodrece a raiz. Deixa secar quase tudo entre as regas.',
  },
  {
    id: 'q3', block: 1, plantId: 'helen',
    question: 'Qual substrato é o certo?',
    options: ['Terra comum de jardim', 'Casca de pinus com carvão, bem drenado', 'Areia pura', 'Terra com esterco'],
    correct: 1,
    explanation: 'A raiz precisa respirar e a água tem que escoar. Terra comum sufoca a raiz.',
  },
  {
    id: 'q4', block: 2, plantId: 'sweet',
    question: 'Como adubar?',
    options: ['Adubo forte toda semana', 'Adubo diluído, uma vez por semana, no substrato úmido', 'Só adubar quando florir', 'Não precisa adubar'],
    correct: 1,
    explanation: 'Adubo fraco e sempre: "pouco e sempre" vale mais que muito de uma vez.',
  },
  {
    id: 'q5', block: 2, plantId: 'sweet',
    question: 'Quando replantar?',
    options: ['Todo mês', 'Quando o substrato estiver velho ou o vaso pequeno, depois da floração', 'No meio da floração', 'Nunca'],
    correct: 1,
    explanation: 'Replanta depois que florir, quando começar a sair raiz nova.',
  },
  {
    id: 'q6', block: 2, plantId: 'sweet',
    question: 'Qual temperatura ela aguenta?',
    options: ['Abaixo de 5°C sem problema', 'Entre 15°C e 30°C, sem geada', 'Só acima de 35°C', 'Tanto faz'],
    correct: 1,
    explanation: 'Cattleya é de clima quente a ameno. Frio forte e geada matam a planta.',
  },
  {
    id: 'q7', block: 3, plantId: 'irene',
    question: 'O que faz a Cattleya florir?',
    options: ['Deixar no escuro', 'Muita luz e uma diferença de temperatura entre dia e noite', 'Regar todo dia', 'Cortar as folhas'],
    correct: 1,
    explanation: 'Flor precisa de luz forte e de noites mais frescas que o dia.',
  },
  {
    id: 'q8', block: 3, plantId: 'irene',
    question: 'Para que serve o pseudobulbo?',
    options: ['Só enfeite', 'Guardar água e alimento para a planta', 'Atrair inseto', 'Segurar a flor'],
    correct: 1,
    explanation: 'O bulbo é a reserva da planta. Bulbo murcho é sinal de sede ou raiz ruim.',
  },
  {
    id: 'q9', block: 3, plantId: 'irene',
    question: 'Qual umidade do ar é ideal?',
    options: ['Ar bem seco', 'Entre 50% e 70%, com ventilação', '100%, sempre molhada', 'Tanto faz'],
    correct: 1,
    explanation: 'Umidade boa com vento: sem vento, umidade alta traz fungo.',
  },
  {
    id: 'q10', block: 4, plantId: 'pastoral',
    question: 'Qual o melhor lugar para deixar a Cattleya dentro de casa?',
    options: ['No banheiro, sem luz', 'Perto da janela, com luz clara e boa ventilação', 'Em cima da geladeira', 'No porão, no escuro'],
    correct: 1,
    explanation: 'A Cattleya precisa de muita claridade e de ar circulando. Lugar escuro e abafado enfraquece a planta.',
  },
  {
    id: 'q11', block: 4, plantId: 'pastoral',
    question: 'A planta soltou uma raiz para fora do vaso. O que fazer?',
    options: ['Cortar a raiz', 'Deixar, é normal: a raiz aérea busca ar e umidade', 'Cobrir a raiz com terra', 'Trocar de vaso na hora'],
    correct: 1,
    explanation: 'Raiz fora do vaso é normal na Cattleya. Ela respira por ali: não se corta.',
  },
  {
    id: 'q12', block: 4, plantId: 'pastoral',
    question: 'A folha ficou com mancha preta depois de sol forte. O que é?',
    options: ['Doença grave', 'Queimadura de sol', 'Falta de água', 'Cochonilha'],
    correct: 1,
    explanation: 'Sol forte direto queima a folha. Muda para um lugar com luz clara, sem sol direto do meio-dia.',
  },
  {
    id: 'q13', block: 5, plantId: 'chia',
    question: 'Apareceu uma espata na planta. O que é isso?',
    options: ['É uma doença, tem que cortar', 'É a capinha de onde sai o botão, não se mexe', 'É uma raiz nova', 'É uma folha nova'],
    correct: 1,
    explanation: 'A espata é a capinha que protege o botão. A Cattleya não tem haste: ela dá a espata e o botão já vem de dentro dela.',
  },
  {
    id: 'q14', block: 5, plantId: 'chia',
    question: 'A planta cresceu demais para o vaso. O que fazer?',
    options: ['Deixar apertada', 'Dividir em mudas com pelo menos 3 bulbos cada', 'Cortar as raízes', 'Plantar na terra'],
    correct: 1,
    explanation: 'Divide com 3 bulbos ou mais por muda, que ela pega bem e ainda rende muda nova.',
  },
  {
    id: 'q15', block: 5, plantId: 'chia',
    question: 'Vaso de barro ou de plástico?',
    options: ['Tanto faz, desde que tenha furo e drene bem', 'Só barro', 'Só plástico', 'Sem vaso, na terra'],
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
    options: ['Ignorar, some sozinho', 'Isolar a planta e limpar com álcool ou óleo de neem', 'Jogar a planta fora', 'Regar mais'],
    correct: 1,
    explanation: 'Isso é cochonilha. Ela se espalha rápido: isola a planta e limpa logo com álcool ou óleo de neem.',
  },
  {
    id: 'p2', name: 'pulgão', afterBlock: 2,
    question: 'Apareceu um bichinho verde/preto grudado no broto e na flor. O que fazer?',
    options: ['Ignorar, some sozinho', 'Isolar a planta e lavar com água e sabão neutro ou óleo de neem', 'Cortar a planta toda', 'Regar mais'],
    correct: 1,
    explanation: 'Isso é pulgão. Ele suga a seiva do broto: isola a planta e lava com água e sabão neutro ou óleo de neem.',
  },
  {
    id: 'p3', name: 'lesma', afterBlock: 3,
    question: 'A folha e a flor foram comidas durante a noite. O que causa e como resolver?',
    options: ['Foi o vento', 'Recolher à noite e deixar o local seco e limpo', 'Falta de adubo', 'Sol forte'],
    correct: 1,
    explanation: 'Isso é lesma. Ela gosta de lugar úmido e escuro e come à noite: recolhe à noite e deixa o local seco e limpo.',
  },
  {
    id: 'p4', name: 'ácaro', afterBlock: 4,
    question: 'A folha ficou manchada, prateada e sem brilho, com teia fina embaixo. O que resolve?',
    options: ['Passar inseticida comum', 'Passar acaricida e aumentar a umidade do ar', 'Passar adubo forte', 'Regar todo dia'],
    correct: 1,
    explanation: 'Isso é ácaro — e ácaro não é inseto, por isso inseticida comum NÃO funciona. Precisa de acaricida e de aumentar a umidade do ar.',
  },
  {
    id: 'p5', name: 'fungo', afterBlock: 5,
    question: 'Apareceu mancha preta e mole na folha e no bulbo, com cheiro ruim. O que fazer?',
    options: ['Regar mais', 'Cortar a parte doente com ferramenta limpa e isolar a planta', 'Deixar no escuro', 'Passar adubo na mancha'],
    correct: 1,
    explanation: 'Isso é fungo, o pior de todos. Vem de água demais e falta de ventilação: corta a parte doente com ferramenta limpa, isola a planta e melhora a ventilação.',
  },
];

// Sequência de 20 passos: bloco de 3 perguntas, ataque de praga, e assim por
// diante; o fungo é o ataque final, depois do último bloco, antes de florescer.
const STEPS = [];
for (let block = 1; block <= 5; block++) {
  for (const q of QUESTIONS.filter((x) => x.block === block)) {
    STEPS.push({ kind: 'quiz', ref: q.id });
  }
  const pest = PESTS.find((p) => p.afterBlock === block);
  STEPS.push({ kind: 'pest', ref: pest.id });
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
  UNLOCK_ORDER,
  QUESTIONS,
  PESTS,
  STEPS,
  POINTS,
  STAGE_NAMES,
};
