// src/features/pedagogico/conteudos/dossieBlindagemData.js
// ============================================================================
// EDUCA.MELHOR — Dados estruturados do Dossiê de Blindagem Curricular (v3.0)
// Fonte de referência: DOSSIE_BLINDAGEM_CURRICULAR.md (SSP v3.0)
// ============================================================================

export const DOSSIE_CAMADAS = [
  {
    numero: "01",
    titulo: "Lastro Legal Federal Obrigatório",
    resumo: "100% aderente às normas federais de ensino básico em todo o território nacional.",
    itens: [
      "BNCC (Base Nacional Comum Curricular): 100% dos códigos oficiais do EF (Res. CNE/CP nº 2/2017) e EM (Res. CNE/CP nº 4/2018) vinculados capítulo a capítulo e auditados automaticamente.",
      "LDB (Lei nº 9.394/1996) e DCN: garantia do direito à aprendizagem básica e progressão espiral.",
      "Lei Federal nº 14.945/2024 (Reforma do Ensino Médio): Formação Geral Básica (FGB) com carga horária mínima de 2.400 horas e presença disciplinar completa.",
      "Leis Federais nº 10.639/2003 e nº 11.645/2008: transversalidade estrutural de História e Cultura Afro-Brasileira, Africana e Indígena em todas as disciplinas e anos letivos.",
    ],
  },
  {
    numero: "02",
    titulo: "Lastro das Avaliações Externas Oficiais (SAEB/IDEB e ENEM)",
    resumo: "Progressão bimestral calibrada aos descritores das avaliações nacionais.",
    itens: [
      "Ensino Fundamental (6º ao 9º ano): capítulos vinculados aos Descritores da Matriz de Referência do SAEB (INEP), que determinam o IDEB da escola e da rede.",
      "Ensino Médio (1ª à 3ª série): calibrado às Competências e Habilidades do ENEM e grandes vestibulares, com tópicos extras rotulados explicitamente sem distorcer o núcleo BNCC.",
      "Integração Diagnóstica (Educa-Scan OMR + EDUCA MOBILE): alterar a ordem dos volumes quebra a régua diagnóstica bimestral da escola inteira.",
    ],
  },
  {
    numero: "03",
    titulo: "Mapa de Pré-Requisitos Interdisciplinares (Trava Técnica)",
    resumo: "Sincronização central entre disciplinas para nenhuma exigir ferramenta antes de outra tê-la ensinado.",
    itens: [
      "Matemática entrega sistemas numéricos, frações, equações, notação científica, funções e probabilidade antes que História, Ciências, Geografia, Física, Química e Biologia os exijam.",
      "Física, Química e Biologia sincronizam Termodinâmica/Termoquímica, Eletromagnetismo/Eletroquímica e Bioquímica nas 26 habilidades EM13CNT.",
      "Filosofia e Sociologia articulam repertório produtivo com História, Geografia e Redação ENEM nas 32 habilidades EM13CHS.",
    ],
  },
  {
    numero: "04",
    titulo: "Neutralidade Nacional (White-Label) + Aderência Regional",
    resumo: "Padrão nacional aplicável imediatamente a redes públicas e escolas particulares.",
    itens: [
      "Núcleo curricular 100% nacional, livre de acoplamento a secretarias locais ou sistemas proprietários.",
      "Anexos regionais externos de correlação (De-Para) podem comprovar aderência local sem engessar a matriz nacional.",
    ],
  },
];

export const DOSSIE_PREREQUISITOS = [
  {
    fornecedora: "Matemática (6º Ano Vol. 1)",
    conteudo: "Sistemas de numeração antigos (Egípcio, Babilônico, Romano, Maia)",
    consumidora: "História (6º Ano Vol. 1–2)",
    aplicacao: "Cronologia em séculos romanos, Mesopotâmia e civilizações americanas",
  },
  {
    fornecedora: "Matemática (6º Ano Vol. 2–3)",
    conteudo: "Números decimais, porcentagem, SI, frações e escalas",
    consumidora: "Ciências (6º Ano) · Geografia (6º Ano Vol. 2)",
    aplicacao: "Grandezas físicas, densidade, escalas cartográficas e perfis topográficos",
  },
  {
    fornecedora: "Matemática (7º Ano Vol. 2)",
    conteudo: "Equações do 1º grau, proporcionalidade e escalas",
    consumidora: "Ciências (8º Ano Vol. 1) · Geografia (6º–7º Ano)",
    aplicacao: "Cálculo de potência elétrica (P = U·I, kWh) e escalas de mapas",
  },
  {
    fornecedora: "Matemática (8º Ano Vol. 1)",
    conteudo: "Potências negativas e Notação Científica (a·10ⁿ)",
    consumidora: "Ciências (9º Ano) · Física/Química (1ª Série EM)",
    aplicacao: "Escala atômica (10⁻¹⁰ m) e distâncias astronômicas (UA / ano-luz)",
  },
  {
    fornecedora: "Matemática (9º Ano Vol. 4)",
    conteudo: "Probabilidade de eventos independentes e regra do produto",
    consumidora: "Ciências (9º Ano Vol. 3) · Biologia (EM)",
    aplicacao: "1ª Lei de Mendel, heredogramas e genética populacional",
  },
  {
    fornecedora: "História (6º–8º Ano)",
    conteudo: "Arqueologia brasileira, formação colonial e Partilha da África",
    consumidora: "Ciências (6º Ano) · Geografia (7º–8º Ano)",
    aplicacao: "Pedogênese/solo amazônico, expansão territorial e geopolítica africana",
  },
  {
    fornecedora: "Língua Portuguesa & Inglesa (6º–3ª EM)",
    conteudo: "Divulgação científica, argumentação, leitura inferencial e STEM",
    consumidora: "Todas as Disciplinas (6º Ano–3ª Série)",
    aplicacao: "Leitura de gráficos/infográficos, artigos científicos e Redação ENEM",
  },
  {
    fornecedora: "Matemática (1ª–2ª Série EM)",
    conteudo: "Funções (Afim, Quadrática, Exponencial/Log), Trigonometria e Probabilidade",
    consumidora: "Física / Química / Biologia (1ª–3ª Série EM)",
    aplicacao: "Cinemática (MRU/MRUV), vetores, escala de pH, meia-vida e Genética",
  },
  {
    fornecedora: "Física ↔ Química ↔ Biologia (EM)",
    conteudo: "Termodinâmica/Termoquímica, Eletromagnetismo/Eletroquímica e Bioquímica",
    consumidora: "Ciências da Natureza EM (26 EM13CNT)",
    aplicacao: "Sincronia plena sem duplicidades nem lacunas de pré-requisito",
  },
  {
    fornecedora: "Filosofia ↔ Sociologia (EM)",
    conteudo: "Epistemologia, Contratualismo, Teoria Crítica e Pensamento Social Brasileiro",
    consumidora: "História / Geografia / Redação ENEM (32 EM13CHS)",
    aplicacao: "Repertório sociocultural produtivo (Competências C2–C5 do ENEM)",
  },
];

export const DOSSIE_MATRIZ_CONSOLIDADA = [
  { disciplina: "Matemática", segmento: "6º Ano – 3ª Série", volumes: 28, capitulos: 56, bncc: "164 / 164 (121 EF + 43 EM13MAT)" },
  { disciplina: "Língua Portuguesa", segmento: "6º Ano – 3ª Série", volumes: 28, capitulos: 56, bncc: "267 / 267 (185 EF + 54 EM13LP + 28 EM13LGG)" },
  { disciplina: "Ciências da Natureza", segmento: "6º Ano – 9º Ano", volumes: 16, capitulos: 32, bncc: "63 / 63 (EF06CI – EF09CI)" },
  { disciplina: "História", segmento: "6º Ano – 3ª Série", volumes: 28, capitulos: 61, bncc: "131 / 131 (99 EF + 32 EM13CHS)" },
  { disciplina: "Geografia", segmento: "6º Ano – 3ª Série", volumes: 28, capitulos: 56, bncc: "99 / 99 (67 EF + 32 EM13CHS)" },
  { disciplina: "Língua Inglesa", segmento: "6º Ano – 3ª Série", volumes: 28, capitulos: 56, bncc: "116 / 116 (88 EF + 28 EM13LGG)" },
  { disciplina: "Arte", segmento: "6º Ano – 3ª Série", volumes: 28, capitulos: 56, bncc: "63 / 63 (35 EF69AR + 28 EM13LGG)" },
  { disciplina: "Educação Física", segmento: "6º Ano – 3ª Série", volumes: 28, capitulos: 56, bncc: "70 / 70 (42 EF67/89EF + 28 EM13LGG)" },
  { disciplina: "Biologia", segmento: "1ª – 3ª Série EM", volumes: 12, capitulos: 24, bncc: "26 / 26 (EM13CNT101–310)" },
  { disciplina: "Física", segmento: "1ª – 3ª Série EM", volumes: 12, capitulos: 24, bncc: "26 / 26 (EM13CNT101–310)" },
  { disciplina: "Química", segmento: "1ª – 3ª Série EM", volumes: 12, capitulos: 24, bncc: "26 / 26 (EM13CNT101–310)" },
  { disciplina: "Filosofia", segmento: "1ª – 3ª Série EM", volumes: 12, capitulos: 24, bncc: "32 / 32 (EM13CHS101–606)" },
  { disciplina: "Sociologia", segmento: "1ª – 3ª Série EM", volumes: 12, capitulos: 24, bncc: "32 / 32 (EM13CHS101–606)" },
];

export const DOSSIE_OBJECOES = [
  {
    objecao: "“Prefiro dar a matéria na ordem do meu livro antigo / inverter o 2º com o 3º bimestre.”",
    resposta:
      "A ordem bimestral está travada ao Mapa de Pré-Requisitos Interdisciplinares (Camada 3) e à régua de diagnósticos bimestrais SAEB/ENEM. Inverter um bimestre deixa o aluno sem base para outras disciplinas no bimestre seguinte e invalida o relatório diagnóstico da turma.",
  },
  {
    objecao: "“No livro antigo, Pitágoras e Equação do 2º grau ficavam no 8º ano / Idade Média no 7º ano.”",
    resposta:
      "Livros anteriores a 2018 seguem grades pré-BNCC. Pela Resolução CNE/CP nº 2/2017 (força de lei federal), Pitágoras (EF09MA13–14) e Equação do 2º grau (EF09MA09) são do 9º ano; Formação Medieval (EF06HI16–19) fecha o 6º ano; Modernidade/Colonização estruturam o 7º ano; e Sistema Nervoso/Drogas (EF06CI07–10) pertencem ao 6º ano.",
  },
  {
    objecao: "“Faltam conteúdos de vestibular tradicional que a BNCC tirou.”",
    resposta:
      "A coleção não sacrifica alta performance: conteúdos clássicos de vestibulares exigentes estão presentes e explicitamente rotulados ([APROFUNDAMENTO VESTIBULAR] / [PONTE PREPARATÓRIA EM]), preservando total transparência normativa.",
  },
  {
    objecao: "“Esse material atende à nossa rede estadual/municipal ou escola particular?”",
    resposta:
      "Sim. A matriz adota padrão nacional White-Label (100% BNCC), permitindo adoção imediata em qualquer unidade da federação, complementada por anexos externos de correlação regional quando demandados.",
  },
  {
    objecao: "“Vocês estão tirando a autonomia do professor?”",
    resposta:
      "Não. O sistema padroniza o quê e em qual bimestre (garantindo equidade entre turmas e proteção contra lacunas na troca de docentes), mantendo total liberdade didática para metodologias, projetos, debates e práticas em sala.",
  },
];
