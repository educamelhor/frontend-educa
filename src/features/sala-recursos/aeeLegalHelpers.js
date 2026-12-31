// src/features/sala-recursos/aeeLegalHelpers.js
// Catálogos canônicos e helpers Multi-Rede (White-Label vs PUBLICA_SEEDF)
// Base Legal: Decreto nº 12.686/2025, Portaria MEC nº 421/2026 (c/c 550/2026),
// Nota Técnica MEC nº 04/2014, Lei nº 14.254/2021 e Lei nº 15.100/2025.

export const ENQUADRAMENTOS_LEGAIS = {
  EDUCACAO_ESPECIAL_LBI: {
    value: "EDUCACAO_ESPECIAL_LBI",
    label: "Público da Educação Especial — LBI / Decreto nº 12.686/2025",
    shortLabel: "Educação Especial (LBI)",
    badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-200",
    darkBadgeClass: "bg-indigo-500/25 text-indigo-100 border-indigo-400/40",
    descricao:
      "Deficiência, TEA ou Altas Habilidades/Superdotação (elegível ao Educacenso/INEP e dupla matrícula FUNDEB).",
  },
  TRANSTORNO_FUNCIONAL_LEI_14254: {
    value: "TRANSTORNO_FUNCIONAL_LEI_14254",
    label: "Transtorno Funcional de Aprendizagem — Lei nº 14.254/2021",
    shortLabel: "Lei 14.254/21 (TDAH / Dislexia)",
    badgeClass: "bg-purple-100 text-purple-900 border-purple-200",
    darkBadgeClass: "bg-purple-500/25 text-purple-100 border-purple-400/40",
    descricao:
      "Dislexia, TDAH, Discalculia ou outros transtornos de aprendizagem (direito a adequações e tempo adicional de prova, sem distorcer dupla matrícula do Educacenso).",
  },
  ESTUDO_CASO_EM_AVALIACAO: {
    value: "ESTUDO_CASO_EM_AVALIACAO",
    label: "Estudo de Caso Pedagógico — Portaria MEC nº 421/2026 & NT 04/2014",
    shortLabel: "Estudo de Caso (PNEEI)",
    badgeClass: "bg-sky-100 text-sky-900 border-sky-200",
    darkBadgeClass: "bg-sky-500/25 text-sky-100 border-sky-400/40",
    descricao:
      "Suporte pedagógico, AEE, PDI e adequação curricular assegurados por Estudo de Caso (independe de laudo médico clínico fechado ou CID).",
  },
};

export const SUBCATEGORIAS_SUGERIDAS = [
  "TEA (Transtorno do Espectro Autista)",
  "TDAH (Déficit de Atenção / Hiperatividade)",
  "Dislexia",
  "Discalculia",
  "Disgrafia / Disortografia",
  "TPAC (Processamento Auditivo Central)",
  "Deficiência Intelectual",
  "Deficiência Visual / Baixa Visão",
  "Surdez / Deficiência Auditiva",
  "Deficiência Física / Neuromotora",
  "Altas Habilidades / Superdotação",
  "Em Estudo de Caso Pedagógico",
];

export const OPCOES_TEMPO_ADICIONAL_PCT = [
  { value: 0, label: "Padrão (0% — Sem tempo adicional fixo)" },
  { value: 25, label: "+25% de Tempo Adicional em Avaliações" },
  { value: 50, label: "+50% de Tempo Adicional (Referência LBI / ENEM / Lei 14.254)" },
  { value: 100, label: "+100% de Tempo Adicional (Tempo em Dobro)" },
];

export const OPCOES_RECURSOS_PROVA = [
  { id: "LEDOR", label: "Auxílio Ledor (Leitura mediada)", short: "Ledor" },
  { id: "TRANSCRITOR", label: "Auxílio Transcritor", short: "Transcritor" },
  { id: "PROVA_AMPLIADA", label: "Prova com Fonte Ampliada / Layout Limpo", short: "Prova Ampliada" },
  {
    id: "ENUNCIADOS_SIMPLIFICADOS",
    label: "Enunciados Diretos e Fragmentados",
    short: "Enunciados Adaptados",
  },
  {
    id: "SALA_REDUZIDA_SILENCIOSA",
    label: "Aplicação em Sala Silenciosa / Reduzida",
    short: "Sala Silenciosa",
  },
  {
    id: "APOIO_VISUAL_TABUADA",
    label: "Material Concreto / Apoio Visual Autorizado",
    short: "Apoio Visual/Concreto",
  },
  {
    id: "AVALIACAO_ORAL_ALTERNATIVA",
    label: "Avaliação Oral / Comunicação Alternativa (CAA)",
    short: "Avaliação Oral/CAA",
  },
];

export const FINALIDADES_LEI_15100_SUGESTOES = [
  "Comunicação Alternativa e Aumentativa (CAA) / Acessibilidade Pedagógica (Art. 3º, II)",
  "Monitoramento contínuo de condição de saúde / Glicemia (Art. 3º, III)",
  "Tecnologia assistiva — Leitor de tela / Ampliação visual (Art. 3º, II)",
  "Autorregulação sensorial / Suporte terapêutico prescrito (Art. 3º, II e III)",
];

export function getEnquadramentoMeta(valor) {
  const key = String(valor || "ESTUDO_CASO_EM_AVALIACAO")
    .trim()
    .toUpperCase();
  return ENQUADRAMENTOS_LEGAIS[key] || ENQUADRAMENTOS_LEGAIS.ESTUDO_CASO_EM_AVALIACAO;
}

export function getRecursoProvaShortLabel(id) {
  const found = OPCOES_RECURSOS_PROVA.find((r) => r.id === id);
  return found ? found.short : id;
}

export function parseRecursosProvaArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Resolve de forma Fail-Closed se a unidade escolar pertence à rede PUBLICA_SEEDF.
 * Escolas particulares (origem='particular' ou tipo_rede='PRIVADA') JAMAIS veem rótulos SEEDF.
 */
export function resolverEhPublicaSeedf(perfilBackend = null) {
  if (perfilBackend && typeof perfilBackend.eh_publica_seedf === "boolean") {
    if (perfilBackend.eh_privada || perfilBackend.tipo_rede === "PRIVADA") return false;
    return perfilBackend.eh_publica_seedf;
  }

  const origemLocal = String(localStorage.getItem("escola_origem") || "")
    .trim()
    .toLowerCase();
  const tipoRedeLocal = String(localStorage.getItem("tipo_rede") || "")
    .trim()
    .toUpperCase();

  if (origemLocal === "particular" || tipoRedeLocal === "PRIVADA") {
    return false;
  }
  if (tipoRedeLocal === "PUBLICA_SEEDF") {
    return true;
  }
  if (tipoRedeLocal === "PUBLICA_ESTADUAL" || tipoRedeLocal === "PUBLICA_MUNICIPAL") {
    return false;
  }
  // Fail-closed durante carregamento caso nem origem nem tipo_rede estejam definidos
  return origemLocal === "publica";
}
