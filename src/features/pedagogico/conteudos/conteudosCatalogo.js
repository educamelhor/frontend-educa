// src/features/pedagogico/conteudos/conteudosCatalogo.js
// ============================================================================
// EDUCA.MELHOR — Catálogo Curricular Canônico (BNCC)
// Core agnóstico (multi-rede) para a Vitrine Guiada de Conteúdos:
//   Passo 1: Disciplinas (Fundamental Anos Finais → Ensino Médio)
//   Passo 2: Ano / Série
//   Passo 3: Conteúdos Curriculares por Período
// ============================================================================

export const AREAS_BNCC = [
  { id: "TODAS", label: "Todas as Áreas" },
  { id: "LINGUAGENS", label: "Linguagens" },
  { id: "MATEMATICA", label: "Matemática" },
  { id: "NATUREZA", label: "Ciências da Natureza" },
  { id: "HUMANAS", label: "Ciências Humanas" },
];

export const ETAPAS_CATALOGO = [
  { id: "TODAS", label: "Todas as Etapas" },
  { id: "FUND_II", label: "Fundamental II" },
  { id: "MEDIO", label: "Ensino Médio" },
];

export const SERIES_CATALOGO = [
  {
    id: "6_ANO",
    numero: "6º",
    sufixo: "Ano",
    label: "6º Ano",
    etapa: "FUND_II",
    etapaLabel: "Ensino Fundamental — Anos Finais",
    etapaCurta: "Fund. II",
    descricao: "Transição para os Anos Finais e consolidação das bases disciplinares.",
    aliases: ["6º ANO", "6° ANO", "6 ANO", "6º Ano", "6"],
  },
  {
    id: "7_ANO",
    numero: "7º",
    sufixo: "Ano",
    label: "7º Ano",
    etapa: "FUND_II",
    etapaLabel: "Ensino Fundamental — Anos Finais",
    etapaCurta: "Fund. II",
    descricao: "Expansão do repertório conceitual, análise crítica e autonomia.",
    aliases: ["7º ANO", "7° ANO", "7 ANO", "7º Ano", "7"],
  },
  {
    id: "8_ANO",
    numero: "8º",
    sufixo: "Ano",
    label: "8º Ano",
    etapa: "FUND_II",
    etapaLabel: "Ensino Fundamental — Anos Finais",
    etapaCurta: "Fund. II",
    descricao: "Aprofundamento argumentativo, investigação e abstração científica.",
    aliases: ["8º ANO", "8° ANO", "8 ANO", "8º Ano", "8"],
  },
  {
    id: "9_ANO",
    numero: "9º",
    sufixo: "Ano",
    label: "9º Ano",
    etapa: "FUND_II",
    etapaLabel: "Ensino Fundamental — Anos Finais",
    etapaCurta: "Fund. II",
    descricao: "Síntese do Ensino Fundamental e preparação para o Ensino Médio.",
    aliases: ["9º ANO", "9° ANO", "9 ANO", "9º Ano", "9"],
  },
  {
    id: "1_SERIE",
    numero: "1ª",
    sufixo: "Série",
    label: "1ª Série",
    etapa: "MEDIO",
    etapaLabel: "Ensino Médio",
    etapaCurta: "Ensino Médio",
    descricao: "Fundamentos da Formação Geral Básica no Ensino Médio.",
    aliases: ["1ª SÉRIE", "1ª SERIE", "1° SERIE", "1º ANO EM", "1ª Série", "1 EM"],
  },
  {
    id: "2_SERIE",
    numero: "2ª",
    sufixo: "Série",
    label: "2ª Série",
    etapa: "MEDIO",
    etapaLabel: "Ensino Médio",
    etapaCurta: "Ensino Médio",
    descricao: "Consolidação interdisciplinar e aprofundamento por área.",
    aliases: ["2ª SÉRIE", "2ª SERIE", "2° SERIE", "2º ANO EM", "2ª Série", "2 EM"],
  },
  {
    id: "3_SERIE",
    numero: "3ª",
    sufixo: "Série",
    label: "3ª Série",
    etapa: "MEDIO",
    etapaLabel: "Ensino Médio",
    etapaCurta: "Ensino Médio",
    descricao: "Síntese final, repertório acadêmico e preparação para vestibulares e ENEM.",
    aliases: ["3ª SÉRIE", "3ª SERIE", "3° SERIE", "3º ANO EM", "3ª Série", "3 EM"],
  },
];

// 13 componentes canônicos BNCC (Fundamental Anos Finais + Ensino Médio)
export const DISCIPLINAS_VITRINE = [
  {
    codigo: "LGG_LP",
    slug: "lingua-portuguesa",
    nome: "Língua Portuguesa",
    abreviatura: "PORT",
    area: "LINGUAGENS",
    areaLabel: "Linguagens",
    etapas: ["FUND_II", "MEDIO"],
    icon: "BookOpen",
    tagline: "Leitura, produção textual, literatura e análise linguística.",
    gradient: "linear-gradient(135deg, #172554 0%, #1e40af 58%, #2563eb 100%)",
    accent: "#2563eb",
    accentSoft: "#eff6ff",
    accentText: "#1d4ed8",
    shadow: "rgba(37, 99, 235, 0.30)",
    borderHighlight: "rgba(147, 197, 253, 0.42)",
    aliases: ["lingua portuguesa", "portugues", "português", "língua portuguesa"],
  },
  {
    codigo: "MAT_MAT",
    slug: "matematica",
    nome: "Matemática",
    abreviatura: "MAT",
    area: "MATEMATICA",
    areaLabel: "Matemática",
    etapas: ["FUND_II", "MEDIO"],
    icon: "Calculator",
    tagline: "Números, álgebra, geometria, grandezas e probabilidade.",
    gradient: "linear-gradient(135deg, #2e1065 0%, #5b21b6 58%, #7c3aed 100%)",
    accent: "#7c3aed",
    accentSoft: "#f5f3ff",
    accentText: "#6d28d9",
    shadow: "rgba(124, 58, 237, 0.30)",
    borderHighlight: "rgba(196, 181, 253, 0.42)",
    aliases: ["matematica", "matemática", "geometria"],
  },
  {
    codigo: "CNT_CIE",
    slug: "ciencias",
    nome: "Ciências",
    abreviatura: "CIÊN",
    area: "NATUREZA",
    areaLabel: "Ciências da Natureza",
    etapas: ["FUND_II"],
    icon: "Microscope",
    tagline: "Matéria e energia, vida e evolução, Terra e universo.",
    gradient: "linear-gradient(135deg, #064e3b 0%, #047857 58%, #10b981 100%)",
    accent: "#059669",
    accentSoft: "#ecfdf5",
    accentText: "#047857",
    shadow: "rgba(5, 150, 105, 0.28)",
    borderHighlight: "rgba(110, 231, 183, 0.40)",
    aliases: ["ciencias", "ciências", "ciencias naturais"],
  },
  {
    codigo: "CHS_HIS",
    slug: "historia",
    nome: "História",
    abreviatura: "HIST",
    area: "HUMANAS",
    areaLabel: "Ciências Humanas",
    etapas: ["FUND_II", "MEDIO"],
    icon: "Landmark",
    tagline: "Processos históricos, civilizações, memória e cidadania.",
    gradient: "linear-gradient(135deg, #451a03 0%, #92400e 58%, #d97706 100%)",
    accent: "#d97706",
    accentSoft: "#fffbeb",
    accentText: "#b45309",
    shadow: "rgba(217, 119, 6, 0.28)",
    borderHighlight: "rgba(252, 211, 77, 0.40)",
    aliases: ["historia", "história"],
  },
  {
    codigo: "CHS_GEO",
    slug: "geografia",
    nome: "Geografia",
    abreviatura: "GEO",
    area: "HUMANAS",
    areaLabel: "Ciências Humanas",
    etapas: ["FUND_II", "MEDIO"],
    icon: "Globe",
    tagline: "Espaço geográfico, cartografia, geopolítica e território.",
    gradient: "linear-gradient(135deg, #083344 0%, #0e7490 58%, #06b6d4 100%)",
    accent: "#0891b2",
    accentSoft: "#ecfeff",
    accentText: "#0e7490",
    shadow: "rgba(8, 145, 178, 0.28)",
    borderHighlight: "rgba(103, 232, 249, 0.40)",
    aliases: ["geografia"],
  },
  {
    codigo: "LGG_ING",
    slug: "lingua-inglesa",
    nome: "Língua Inglesa",
    abreviatura: "ING",
    area: "LINGUAGENS",
    areaLabel: "Linguagens",
    etapas: ["FUND_II", "MEDIO"],
    icon: "Languages",
    tagline: "Comunicação global, leitura intercultural e gramática aplicada.",
    gradient: "linear-gradient(135deg, #4c0519 0%, #9f1239 58%, #e11d48 100%)",
    accent: "#e11d48",
    accentSoft: "#fff1f2",
    accentText: "#be123c",
    shadow: "rgba(225, 29, 72, 0.28)",
    borderHighlight: "rgba(253, 164, 175, 0.42)",
    aliases: ["lingua inglesa", "língua inglesa", "ingles", "inglês", "lem - ingles"],
  },
  {
    codigo: "LGG_ART",
    slug: "arte",
    nome: "Arte",
    abreviatura: "ART",
    area: "LINGUAGENS",
    areaLabel: "Linguagens",
    etapas: ["FUND_II", "MEDIO"],
    icon: "Palette",
    tagline: "Artes visuais, música, dança, teatro e patrimônio cultural.",
    gradient: "linear-gradient(135deg, #4a044e 0%, #86198f 58%, #c026d3 100%)",
    accent: "#c026d3",
    accentSoft: "#fdf4ff",
    accentText: "#a21caf",
    shadow: "rgba(192, 38, 211, 0.28)",
    borderHighlight: "rgba(240, 171, 252, 0.42)",
    aliases: ["arte", "artes"],
  },
  {
    codigo: "LGG_EDF",
    slug: "educacao-fisica",
    nome: "Educação Física",
    abreviatura: "ED.F",
    area: "LINGUAGENS",
    areaLabel: "Linguagens",
    etapas: ["FUND_II", "MEDIO"],
    icon: "Dumbbell",
    tagline: "Cultura corporal de movimento, esportes, saúde e práticas corporais.",
    gradient: "linear-gradient(135deg, #431407 0%, #9a3412 58%, #ea580c 100%)",
    accent: "#ea580c",
    accentSoft: "#fff7ed",
    accentText: "#c2410c",
    shadow: "rgba(234, 88, 12, 0.28)",
    borderHighlight: "rgba(253, 186, 116, 0.40)",
    aliases: ["educacao fisica", "educação física", "ed fisica", "ed. fisica"],
  },
  {
    codigo: "CNT_FIS",
    slug: "fisica",
    nome: "Física",
    abreviatura: "FÍS",
    area: "NATUREZA",
    areaLabel: "Ciências da Natureza",
    etapas: ["MEDIO"],
    icon: "Atom",
    tagline: "Mecânica, termodinâmica, óptica, eletromagnetismo e física moderna.",
    gradient: "linear-gradient(135deg, #0f172a 0%, #1e3a5f 58%, #0284c7 100%)",
    accent: "#0284c7",
    accentSoft: "#f0f9ff",
    accentText: "#0369a1",
    shadow: "rgba(2, 132, 199, 0.28)",
    borderHighlight: "rgba(125, 211, 252, 0.40)",
    aliases: ["fisica", "física"],
  },
  {
    codigo: "CNT_QUI",
    slug: "quimica",
    nome: "Química",
    abreviatura: "QUÍ",
    area: "NATUREZA",
    areaLabel: "Ciências da Natureza",
    etapas: ["MEDIO"],
    icon: "FlaskConical",
    tagline: "Estrutura da matéria, transformações químicas e química orgânica.",
    gradient: "linear-gradient(135deg, #042f2e 0%, #0f766e 58%, #14b8a6 100%)",
    accent: "#0d9488",
    accentSoft: "#f0fdfa",
    accentText: "#0f766e",
    shadow: "rgba(13, 148, 136, 0.28)",
    borderHighlight: "rgba(94, 234, 212, 0.40)",
    aliases: ["quimica", "química"],
  },
  {
    codigo: "CNT_BIO",
    slug: "biologia",
    nome: "Biologia",
    abreviatura: "BIO",
    area: "NATUREZA",
    areaLabel: "Ciências da Natureza",
    etapas: ["MEDIO"],
    icon: "Dna",
    tagline: "Citologia, genética, ecologia, fisiologia e evolução biológica.",
    gradient: "linear-gradient(135deg, #052e16 0%, #15803d 58%, #22c55e 100%)",
    accent: "#16a34a",
    accentSoft: "#f0fdf4",
    accentText: "#15803d",
    shadow: "rgba(22, 163, 74, 0.28)",
    borderHighlight: "rgba(134, 239, 172, 0.40)",
    aliases: ["biologia"],
  },
  {
    codigo: "CHS_FIL",
    slug: "filosofia",
    nome: "Filosofia",
    abreviatura: "FIL",
    area: "HUMANAS",
    areaLabel: "Ciências Humanas",
    etapas: ["MEDIO"],
    icon: "Brain",
    tagline: "Ética, teoria do conhecimento, lógica, estética e filosofia política.",
    gradient: "linear-gradient(135deg, #1e1b4b 0%, #3730a3 58%, #6366f1 100%)",
    accent: "#4f46e5",
    accentSoft: "#eef2ff",
    accentText: "#4338ca",
    shadow: "rgba(79, 70, 229, 0.28)",
    borderHighlight: "rgba(165, 180, 252, 0.42)",
    aliases: ["filosofia"],
  },
  {
    codigo: "CHS_SOC",
    slug: "sociologia",
    nome: "Sociologia",
    abreviatura: "SOC",
    area: "HUMANAS",
    areaLabel: "Ciências Humanas",
    etapas: ["MEDIO"],
    icon: "Users",
    tagline: "Cultura, sociedade, trabalho, desigualdades e instituições sociais.",
    gradient: "linear-gradient(135deg, #1f2937 0%, #334155 58%, #475569 100%)",
    accent: "#334155",
    accentSoft: "#f8fafc",
    accentText: "#1e293b",
    shadow: "rgba(51, 65, 85, 0.28)",
    borderHighlight: "rgba(203, 213, 225, 0.42)",
    aliases: ["sociologia"],
  },
];

/**
 * Registro estruturado de conteúdos curriculares por chave `${codigo}::${serieId}`.
 * Pronto para ser populado no próximo passo sem alterar a interface da vitrine.
 *
 * Formato esperado de cada item:
 * {
 *   id: string,
 *   periodo: "1º Bimestre" | "2º Bimestre" | "1º Semestre" | ...,
 *   periodoOrdem: number,
 *   unidadeTematica: string,
 *   titulo: string,
 *   habilidades?: string[],
 *   topicos?: Array<{ titulo: string, subitens?: string[] }>,
 *   descricao?: string,
 *   origem?: string,
 * }
 */
export const CONTEUDOS_CURRICULARES = {};

// ── Helpers de normalização e matching canônico ─────────────────────────────

export function normalizarTexto(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function getSeriesPorDisciplina(disciplina) {
  if (!disciplina) return [];
  return SERIES_CATALOGO.filter((s) => disciplina.etapas.includes(s.etapa));
}

export function resolverDisciplinaCodigo(nomeBruto) {
  const n = normalizarTexto(nomeBruto);
  if (!n) return null;
  const found = DISCIPLINAS_VITRINE.find(
    (d) =>
      normalizarTexto(d.nome) === n ||
      (d.aliases || []).some((a) => normalizarTexto(a) === n)
  );
  return found ? found.codigo : null;
}

export function resolverSerieId(serieBruta) {
  const n = normalizarTexto(serieBruta);
  if (!n) return null;
  const found = SERIES_CATALOGO.find(
    (s) =>
      normalizarTexto(s.label) === n ||
      (s.aliases || []).some((a) => normalizarTexto(a) === n)
  );
  return found ? found.id : null;
}

/**
 * Converte texto livre com tópicos numerados / bullets em estrutura legível.
 */
export function parseTopicosTexto(texto) {
  if (!texto) return [];
  const topicos = [];
  let atual = null;

  for (const rawLine of String(texto).split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const numMatch = rawLine.match(/^\s*(\d+)[\.\)\-]\s+(.+)/);
    const bulletMatch = rawLine.match(/^\s*[\u2022\-\*]\s+(.+)/);

    if (numMatch) {
      atual = { titulo: numMatch[2].trim(), subitens: [] };
      topicos.push(atual);
    } else if (bulletMatch && atual) {
      atual.subitens.push(bulletMatch[1].trim());
    } else if (bulletMatch) {
      atual = { titulo: bulletMatch[1].trim(), subitens: [] };
      topicos.push(atual);
    } else if (atual) {
      atual.subitens.push(trimmed);
    } else {
      atual = { titulo: trimmed, subitens: [] };
      topicos.push(atual);
    }
  }

  return topicos;
}

/**
 * Normaliza um registro retornado por GET /conteudos/admin/lista
 * para o formato padrão da vitrine.
 */
export function normalizarRegistroApi(reg) {
  const codigo = resolverDisciplinaCodigo(reg?.disciplina);
  const serieId = resolverSerieId(reg?.serie);
  if (!codigo || !serieId) return null;

  const bimNum = Number(reg?.bimestre) || 1;
  const periodoLabel = reg?.bimestre_label || `${bimNum}º Bimestre`;
  const topicos = parseTopicosTexto(reg?.texto_completo || reg?.objetivo_preview || "");

  return {
    id: `api-${reg.id}`,
    disciplinaCodigo: codigo,
    serieId,
    periodo: periodoLabel,
    periodoOrdem: bimNum,
    unidadeTematica: reg?.unidade || "Unidade Temática",
    titulo: reg?.conteudo || topicos[0]?.titulo || "Conteúdo Programático",
    habilidades: Array.isArray(reg?.habilidades) ? reg.habilidades : [],
    topicos,
    descricao: !topicos.length ? (reg?.texto_completo || "") : "",
    origem: "Escola",
  };
}
