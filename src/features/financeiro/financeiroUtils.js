// src/features/financeiro/financeiroUtils.js
// ============================================================================
// Utilitários de formatação monetária (BRL), máscaras fiscais (CPF/CNPJ),
// datas e metadados institucionais do módulo Financeiro (PDAF / PDDE).
// ============================================================================

export const FONTES_PDAF = [
  {
    value: "ORDINARIO",
    label: "PDAF Ordinário",
    shortLabel: "Ordinário",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-600",
  },
  {
    value: "EMENDA",
    label: "Emenda Parlamentar",
    shortLabel: "Emenda",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
    dotClass: "bg-violet-600",
  },
  {
    value: "RENDIMENTO",
    label: "Rendimento",
    shortLabel: "Rendimento",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
];

export function getFonteMeta(fonte) {
  const key = String(fonte || "ORDINARIO").toUpperCase().trim();
  return FONTES_PDAF.find((f) => f.value === key) || FONTES_PDAF[0];
}

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBRL(valor) {
  const num = Number(valor || 0);
  if (!Number.isFinite(num)) return "R$ 0,00";
  // Evita "-R$ 0,00"
  const normalizado = Math.abs(num) < 0.005 ? 0 : num;
  return brlFormatter.format(normalizado);
}

/**
 * Máscara bancária para input de moeda em reais (digitação por centavos):
 * Ex.: "125050" -> "1.250,50"
 */
export function maskMoedaInput(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  const cents = parseInt(digits, 10);
  if (!Number.isFinite(cents) || cents === 0) return "";
  const inteiro = Math.floor(cents / 100);
  const centavos = String(cents % 100).padStart(2, "0");
  const inteiroFmt = inteiro.toLocaleString("pt-BR");
  return `${inteiroFmt},${centavos}`;
}

export function numberToMoedaInput(num) {
  const n = Number(num || 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  const cents = Math.round(n * 100);
  return maskMoedaInput(String(cents));
}

export function parseMoedaInput(str) {
  if (typeof str === "number") return Number.isFinite(str) ? str : 0;
  const digits = String(str || "").replace(/\D/g, "");
  if (!digits) return 0;
  const cents = parseInt(digits, 10);
  if (!Number.isFinite(cents)) return 0;
  return Number((cents / 100).toFixed(2));
}

/**
 * Máscara automática híbrida:
 * - até 11 dígitos: CPF (000.000.000-00)
 * - 12 a 14 dígitos: CNPJ (00.000.000/0000-00)
 */
export function maskCpfCnpj(raw) {
  const d = String(raw || "").replace(/\D/g, "").slice(0, 14);
  if (!d) return "";
  if (d.length <= 11) {
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.replace(/(\d{3})(\d+)/, "$1.$2");
    if (d.length <= 9) return d.replace(/(\d{3})(\d{3})(\d+)/, "$1.$2.$3");
    return d.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, "$1.$2.$3-$4");
  }
  if (d.length <= 12) {
    return d.replace(/(\d{2})(\d{3})(\d{3})(\d+)/, "$1.$2.$3/$4");
  }
  return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})/, "$1.$2.$3/$4-$5");
}

export function formatDataBR(iso) {
  if (!iso) return "—";
  const s = String(iso).trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-");
    return `${d}/${m}/${y}`;
  }
  return s;
}

export function hojeIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function sugerirProximaCompra(despesasTrimestre = []) {
  const comprasLogicas = new Set();
  (despesasTrimestre || []).forEach((item, idx) => {
    if (!item) return;
    const chave = item.grupo_rateio_uid
      ? `G_${item.grupo_rateio_uid}`
      : `I_${item.id ?? idx}`;
    comprasLogicas.add(chave);
  });
  return String(comprasLogicas.size + 1).padStart(2, "0");
}

/**
 * Posição cronológica que a compra ocupará no trimestre (espelha o renumerador do backend):
 * ordena por Data Pagto; na mesma data, novas compras entram após as existentes e,
 * em edição, mantém a ordem numérica atual. Parcelas de rateio contam como 1 compra.
 */
export function calcularCompraCronologica(
  despesasTrimestre = [],
  dataIso = "",
  { ignorarId = null, ignorarGrupo = null, numeroAtual = null } = {}
) {
  const grupos = new Map();
  (despesasTrimestre || []).forEach((item, idx) => {
    if (!item) return;
    if (ignorarId != null && Number(item.id) === Number(ignorarId)) return;
    if (ignorarGrupo && item.grupo_rateio_uid === ignorarGrupo) return;
    const chave = item.grupo_rateio_uid ? `G_${item.grupo_rateio_uid}` : `I_${item.id ?? idx}`;
    const data = String(item.data_pagamento || "9999-12-31").slice(0, 10);
    const m = String(item.compra || "").trim().match(/^(\d+)/);
    const num = m ? parseInt(m[1], 10) : 999999;
    const g = grupos.get(chave);
    if (!g) grupos.set(chave, { data, num });
    else {
      if (data < g.data) g.data = data;
      if (num < g.num) g.num = num;
    }
  });

  const total = grupos.size;
  const alvo = /^\d{4}-\d{2}-\d{2}$/.test(String(dataIso || "")) ? dataIso : null;
  if (!alvo) return { compra: String(total + 1).padStart(2, "0"), retroativa: false, total };

  let antes = 0;
  for (const g of grupos.values()) {
    if (g.data < alvo) antes++;
    else if (g.data === alvo) {
      if (numeroAtual == null || g.num < numeroAtual) antes++;
    }
  }
  return {
    compra: String(antes + 1).padStart(2, "0"),
    retroativa: antes < total,
    total,
  };
}

/**
 * Abre documento comprobatório do dossiê PDAF (OS, NF ou CP) em nova aba segura:
 * - Em Produção (DigitalOcean Spaces S3): redireciona para URL Pré-Assinada temporária (15 min)
 * - Em Ambiente Local: carrega via Blob autenticado com JWT sem expor rota pública
 */
export async function abrirDocumentoDossiePdaf(
  apiClient,
  docId,
  { escolaId = null, isCre = false } = {}
) {
  const novaAba = window.open("", "_blank");
  if (novaAba) {
    try {
      novaAba.opener = null;
      novaAba.document.title = "Carregando documento comprobatório...";
      novaAba.document.body.innerHTML =
        '<div style="font-family:system-ui,sans-serif;padding:32px;color:#334155;font-size:14px;">Gerando acesso seguro ao documento...</div>';
    } catch {
      // ignore cross-origin restrictions
    }
  }

  const baseEndpoint = isCre
    ? `/api/cre/uniag/escolas/${escolaId}/documentos/${docId}`
    : `/api/financeiro/pdaf/documentos/${docId}`;

  try {
    const { data } = await apiClient.get(`${baseEndpoint}/abrir`);
    if (data?.modo === "PRESIGNED_URL" && data?.url) {
      if (novaAba) {
        novaAba.location.href = data.url;
      } else {
        window.open(data.url, "_blank", "noopener,noreferrer");
      }
      return;
    }

    const blobResp = await apiClient.get(`${baseEndpoint}/conteudo`, {
      responseType: "blob",
    });
    const blobUrl = URL.createObjectURL(blobResp.data);
    if (novaAba) {
      novaAba.location.href = blobUrl;
    } else {
      window.open(blobUrl, "_blank");
    }
  } catch (err) {
    if (novaAba) {
      try {
        novaAba.close();
      } catch {
        // ignore
      }
    }
    throw err;
  }
}

/**
 * Abre em nova aba UM único PDF com todos os arquivos de um mesmo card do dossiê
 * (ex.: várias Notas Fiscais da mesma compra), mesclados no backend.
 */
export async function abrirDossieMescladoPdaf(
  apiClient,
  docIds = [],
  { escolaId = null, isCre = false } = {}
) {
  const novaAba = window.open("", "_blank");
  if (novaAba) {
    try {
      novaAba.opener = null;
      novaAba.document.title = "Unindo documentos do dossiê...";
      novaAba.document.body.innerHTML =
        '<div style="font-family:system-ui,sans-serif;padding:32px;color:#334155;font-size:14px;">Unindo os arquivos em um único PDF...</div>';
    } catch {
      // ignore
    }
  }
  const endpoint = isCre
    ? `/api/cre/uniag/escolas/${escolaId}/documentos-mesclados`
    : `/api/financeiro/pdaf/documentos-mesclados`;
  try {
    const resp = await apiClient.get(endpoint, {
      params: { ids: docIds.join(",") },
      responseType: "blob",
      timeout: 90000,
    });
    const blob = new Blob([resp.data], { type: "application/pdf" });
    const blobUrl = URL.createObjectURL(blob);
    if (novaAba) novaAba.location.href = blobUrl;
    else window.open(blobUrl, "_blank");
  } catch (err) {
    if (novaAba) {
      try {
        novaAba.close();
      } catch {
        // ignore
      }
    }
    // Respostas de erro chegam como Blob: converte para JSON legível
    const d = err?.response?.data;
    if (d instanceof Blob) {
      try {
        const j = JSON.parse(await d.text());
        if (j?.message) err.response.data = j;
      } catch {
        // ignore
      }
    }
    throw err;
  }
}
