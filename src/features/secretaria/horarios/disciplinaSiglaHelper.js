// src/features/secretaria/horarios/disciplinaSiglaHelper.js
// ============================================================================
// FONTE ÚNICA DE VERDADE — NOMES E ABREVIATURAS DE DISCIPLINAS
// Garante 100% de identidade visual entre:
//   1. Cadastro de Disciplinas (/secretaria/disciplinas)
//   2. Grades na Tela Web (Gerar Horário, Por Turma, Por Professor, Cenários, Manual)
//   3. Impressão HTML, PDF Vetorial e Exportação Excel (ExportarHorarioModal)
// ============================================================================

function sansAccent(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const MAPA_CANONICO_SIGLAS = {
  MATEMATICA: "MAT",
  PORTUGUES: "PORT",
  "LINGUA PORTUGUESA": "PORT",
  "L. PORTUGUESA": "PORT",
  "L PORTUGUESA": "PORT",
  BIOLOGIA: "BIO",
  FISICA: "FÍS",
  QUIMICA: "QUÍ",
  HISTORIA: "HIST",
  GEOGRAFIA: "GEO",
  FILOSOFIA: "FIL",
  SOCIOLOGIA: "SOC",
  "EDUCACAO FISICA": "ED.F",
  "ED. FISICA": "ED.F",
  "ED FISICA": "ED.F",
  INGLES: "ING",
  "LINGUA INGLESA": "ING",
  "LEM - INGLES": "ING",
  "LEM INGLES": "ING",
  ESPANHOL: "ESP",
  "LINGUA ESPANHOLA": "ESP",
  "LEM - ESPANHOL": "ESP",
  "LEM ESPANHOL": "ESP",
  CIENCIAS: "CIÊN",
  "CIENCIAS NATURAIS": "CIÊN",
  "CIENCIAS DA NATUREZA": "CIÊN",
  ARTES: "ART",
  ARTE: "ART",
  "ENSINO RELIGIOSO": "E.REL",
  REDACAO: "RED",
  "PRODUCAO DE TEXTO": "RED",
  LITERATURA: "LIT",
  "PROJETO DE VIDA": "P.VID",
  "PROJETO INTEGRADOR": "PI",
  "PRATICA DE LEITURA": "PL",
  "PRATICA DE MATEMATICA": "PM",
};

const CONECTIVOS = new Set([
  "DE",
  "DA",
  "DO",
  "DAS",
  "DOS",
  "E",
  "O",
  "A",
  "OS",
  "AS",
  "EM",
  "NO",
  "NA",
  "PARA",
  "COM",
]);

/**
 * Extrai o nome legível de uma disciplina aceitando string ou objeto `{ nome, disciplina, descricao }`.
 */
export function extrairNomeDisciplina(entry, fallback = "") {
  if (!entry) return fallback;
  if (typeof entry === "string") return entry.trim() || fallback;
  if (typeof entry === "object") {
    const n = String(entry.nome || entry.disciplina || entry.descricao || "").trim();
    return n || fallback;
  }
  return String(entry).trim() || fallback;
}

/**
 * Extrai o nome legível de professor ou turma aceitando string ou objeto `{ nome, turma }`.
 */
export function extrairNomeEntidade(entry, fallback = "") {
  if (!entry) return fallback;
  if (typeof entry === "string") return entry.trim() || fallback;
  if (typeof entry === "object") {
    const n = String(entry.nome || entry.turma || entry.apelido || entry.sigla || "").trim();
    return n || fallback;
  }
  return String(entry).trim() || fallback;
}

/**
 * Extrai a abreviatura explícita cadastrada pela escola (quando existente).
 */
export function extrairSiglaExplicitaDisciplina({
  discEntry = null,
  siglasMap = null,
  discId = null,
  slotSigla = "",
} = {}) {
  if (siglasMap && discId != null) {
    const sMap = siglasMap[discId] ?? siglasMap[String(discId)];
    if (sMap && String(sMap).trim()) return String(sMap).trim().toUpperCase();
  }
  if (discEntry && typeof discEntry === "object") {
    const sObj = discEntry.abreviatura || discEntry.disciplina_sigla || discEntry.sigla || "";
    if (String(sObj).trim()) return String(sObj).trim().toUpperCase();
  }
  if (slotSigla && String(slotSigla).trim()) {
    return String(slotSigla).trim().toUpperCase();
  }
  return "";
}

function abreviarBaseSemSufixo(upperBase) {
  const cleanBase = String(upperBase || "").trim();
  if (!cleanBase) return "-";

  if (MAPA_CANONICO_SIGLAS[cleanBase]) {
    return MAPA_CANONICO_SIGLAS[cleanBase];
  }

  if (/^IFA[_-\s]*\d+$/i.test(cleanBase)) {
    return cleanBase.replace(/\s+/g, "");
  }
  if (cleanBase.startsWith("IFA_") || cleanBase.startsWith("IFA ")) {
    return "IFA";
  }

  // Remove pontuação solta (ex.: hífens isolados em "PCA - LINGUAGEM...")
  const palavras = cleanBase
    .replace(/[,:;()/]+/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[-–—]+|[-–—]+$/g, ""))
    .filter(Boolean);

  if (palavras.length === 0) return "-";
  if (palavras.length === 1) {
    return palavras[0].length <= 5 ? palavras[0] : palavras[0].slice(0, 4);
  }

  // Caso de prefixo curto com hífen (ex.: "PCA - DIREITO E CIDADANIA" quando sem abreviatura cadastrada -> "PCA-DC")
  if (
    cleanBase.includes("-") &&
    palavras[0].length >= 2 &&
    palavras[0].length <= 4
  ) {
    const restoSig = palavras.slice(1).filter((w) => !CONECTIVOS.has(w));
    if (restoSig.length >= 1) {
      const iniResto = restoSig.map((w) => w[0]).join("").slice(0, 3);
      if (iniResto) return `${palavras[0]}-${iniResto}`;
    }
  }

  const significativas = palavras.filter((w) => !CONECTIVOS.has(w));
  if (significativas.length >= 2) {
    if (
      significativas.length === 2 &&
      significativas[0].length >= 3 &&
      significativas[1].length >= 3
    ) {
      return `${significativas[0][0]}.${significativas[1].slice(0, 3)}`;
    }
    const iniciais = significativas.map((w) => w[0]).join("");
    if (iniciais.length >= 2) return iniciais.slice(0, 5);
  }

  const base = significativas[0] || palavras[0];
  return base.length <= 5 ? base : base.slice(0, 4);
}

/**
 * Resolve a sigla única e determinística de uma disciplina:
 * 1º Soberania absoluta da `abreviatura` cadastrada em `/secretaria/disciplinas` (ex.: `PEE1`, `PEE2`, `PCA`, `PI`, `PL`);
 * 2º Fallback canônico unificado (preservando algarismos romanos/arábicos finais como `PEE I`, `PEE II`, `FÍS II`, `PD1`,
 *    jamais colidindo `PEE I` com `PI` e mantendo 100% de igualdade entre Tela e PDF).
 */
export function resolverSiglaDisciplina(nomeOuEntry, siglaExplicita = "") {
  const expObj =
    nomeOuEntry && typeof nomeOuEntry === "object"
      ? nomeOuEntry.abreviatura || nomeOuEntry.disciplina_sigla || nomeOuEntry.sigla || ""
      : "";
  const exp = String(siglaExplicita || expObj || "").trim();
  if (exp) {
    const expUpper = exp.toUpperCase();
    return expUpper.length <= 12 ? expUpper : expUpper.slice(0, 12);
  }

  const raw = extrairNomeDisciplina(nomeOuEntry, "");
  if (!raw) return "-";

  const upperRaw = sansAccent(raw).toUpperCase();
  if (MAPA_CANONICO_SIGLAS[upperRaw]) {
    return MAPA_CANONICO_SIGLAS[upperRaw];
  }

  // Preserva frentes/níveis finais em algarismos romanos ou números (ex.: "PEE I", "PEE II", "FISICA 2", "PARTE DIVERSIFICADA III")
  const matchSufixo = upperRaw.match(/^(.+?)\s+(I|II|III|IV|V|VI|[1-9])$/);
  if (matchSufixo) {
    const basePart = matchSufixo[1].replace(/[-–—\s]+$/, "").trim();
    const sufixo = matchSufixo[2];
    const baseSigla = abreviarBaseSemSufixo(basePart);
    return `${baseSigla} ${sufixo}`;
  }

  return abreviarBaseSemSufixo(upperRaw);
}

/**
 * Constrói `{ nomesDisciplinas, siglasDisciplinas }` a partir da resposta de `/api/disciplinas`.
 */
export function montarMapasDisciplinas(lista = []) {
  const nomesDisciplinas = {};
  const siglasDisciplinas = {};
  for (const d of Array.isArray(lista) ? lista : []) {
    if (!d || d.id == null) continue;
    nomesDisciplinas[d.id] = String(d.nome || d.disciplina || d.descricao || `Disc ${d.id}`).trim();
    const abrev = String(d.abreviatura || d.sigla || "").trim();
    if (abrev) {
      siglasDisciplinas[d.id] = abrev.toUpperCase();
    }
  }
  return { nomesDisciplinas, siglasDisciplinas };
}
