// src/features/financeiro/ModalDespesaPdaf.jsx
// ============================================================================
// Modal Clean — Lançamento Automatizado por 3 Documentos (OS + NF c/ Carimbo + CP)
// - Extração automática híbrida + Leitura Óptica do Carimbo PDAF na Nota Fiscal
// - Conciliação cruzada (CNPJ, Valores, Datas e Vínculo Automático de Portaria)
// - Mini-Modal Prêmium para confirmação de Trimestre Divergente identificado
// - Fallback seguro manual e suporte nativo a Rateio (2+ Portarias/Fontes)
// ============================================================================

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  XMarkIcon,
  PlusIcon,
  TrashIcon,
  DocumentPlusIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  SparklesIcon,
  ArrowUpTrayIcon,
  DocumentTextIcon,
  EyeIcon,
  CalendarDaysIcon,
  ArrowRightIcon,
  ShieldExclamationIcon,
  PencilSquareIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import {
  formatBRL,
  formatDataBR,
  maskMoedaInput,
  numberToMoedaInput,
  parseMoedaInput,
  maskCpfCnpj,
  sugerirProximaCompra,
  calcularCompraCronologica,
  abrirDocumentoDossiePdaf,
} from "./financeiroUtils";

const ANO_MARCO_ZERO = 2025;

function dataPadraoTrimestre(exercicio, trimestre) {
  const hoje = new Date();
  const anoHoje = hoje.getFullYear();
  const mesHoje = hoje.getMonth() + 1;
  const triHoje = Math.ceil(mesHoje / 3);
  if (Number(exercicio) === anoHoje && Number(trimestre) === triHoje) {
    return hoje.toISOString().slice(0, 10);
  }
  const mesInicial = String((Number(trimestre) - 1) * 3 + 1).padStart(2, "0");
  return `${exercicio}-${mesInicial}-10`;
}

function assinaturaArquivos(osList, nfList, cpList) {
  const fmt = (arr) =>
    arr.map((f) => `${f.name}:${f.size}:${f.lastModified}`).join("|");
  return `OS[${fmt(osList)}]#NF[${fmt(nfList)}]#CP[${fmt(cpList)}]`;
}

function hidratarResultadoExtracaoDeDocsSalvos(docs = []) {
  if (!Array.isArray(docs) || docs.length === 0) return null;
  const docsComMeta = docs.filter((d) => d && d.extracao_resumo);
  if (docsComMeta.length === 0) return null;

  const temAnexoNf = docs.some((d) => d.tipo_doc === "NOTA_FISCAL");
  const docNfMeta = [...docsComMeta]
    .reverse()
    .find((d) => d.tipo_doc === "NOTA_FISCAL");
  const meta = (docNfMeta || docsComMeta[docsComMeta.length - 1]).extracao_resumo;
  if (!meta) return null;

  const nfAnalisada =
    meta.resumo_por_card?.nf?.arquivos !== undefined
      ? Number(meta.resumo_por_card.nf.arquivos) > 0
      : true;
  const carimboNf =
    temAnexoNf && nfAnalisada && meta.carimbo_nf ? meta.carimbo_nf : null;

  const itensOriginais = Array.isArray(meta.conciliacao?.itens)
    ? meta.conciliacao.itens
    : Array.isArray(meta.itens_conciliacao)
    ? meta.itens_conciliacao
    : [];

  // Em modo Editar, preserva alertas/avisos para revisão posterior sem poluir com selos OK antigos
  const itensPendentes = itensOriginais.filter(
    (item) =>
      item && item.nivel !== "OK" && item.codigo !== "DATA_FORA_DO_TRIMESTRE"
  );

  if (carimboNf && carimboNf.detectado === false) {
    const jaTemAvisoCarimbo = itensPendentes.some(
      (i) =>
        String(i.codigo || "").toUpperCase().includes("CARIMBO") ||
        /carimbo/i.test(String(i.titulo || ""))
    );
    if (!jaTemAvisoCarimbo) {
      itensPendentes.unshift({
        nivel: "AVISO",
        codigo: "CARIMBO_AUSENTE",
        titulo: "Nota Fiscal sem Carimbo PDAF Identificado",
        detalhe:
          "Esta Nota Fiscal foi arquivada sem carimbo PDAF identificado. Substitua pela NF carimbada/atestada com o nº da Portaria antes de enviar à UNIAG.",
      });
    }
  } else if (
    carimboNf &&
    carimboNf.detectado === true &&
    !String(carimboNf.portaria_lida || "").trim()
  ) {
    const jaTemAvisoNumPortaria = itensPendentes.some((i) =>
      String(i.codigo || "").toUpperCase().includes("CARIMBO")
    );
    if (!jaTemAvisoNumPortaria) {
      itensPendentes.unshift({
        nivel: "AVISO",
        codigo: "CARIMBO_SEM_PORTARIA",
        titulo: "Carimbo PDAF sem Nº de Portaria Legível",
        detalhe:
          "O carimbo foi detectado na Nota Fiscal, mas o nº da Portaria está em branco ou ilegível. Revise o documento anexado.",
      });
    }
  }

  if (!carimboNf && itensPendentes.length === 0) return null;

  return {
    carimbo_nf: carimboNf,
    resumo_por_card: meta.resumo_por_card || null,
    modelo_ia: meta.modelo_ia || null,
    conciliacao: {
      status_geral:
        itensPendentes.length > 0
          ? meta.conciliacao?.status_geral || "COM_ALERTAS"
          : "OK",
      itens: itensPendentes,
    },
    hidratado_do_dossie_salvo: true,
  };
}

function extrairCompetenciaDeDataIso(dataIso) {
  const s = String(dataIso || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [anoStr, mesStr, diaStr] = s.split("-");
  const ano = Number(anoStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    !ano ||
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    dia > 31 ||
    dt.getUTCFullYear() !== ano ||
    dt.getUTCMonth() !== mes - 1 ||
    dt.getUTCDate() !== dia
  ) {
    return null;
  }
  return { ano, trimestre: Math.ceil(mes / 3) };
}

function encontrarOpcaoPortariaPorCarimbo(portariaLida, portariaIdSugerido, opcoes = []) {
  if (portariaIdSugerido) {
    const porId = opcoes.find(
      (o) => Number(o.portaria_id) === Number(portariaIdSugerido)
    );
    if (porId) return porId.key;
  }
  const texto = String(portariaLida || "")
    .replace(/portaria|emenda|n[º°o.]?/gi, "")
    .trim();
  if (!texto) return null;
  const m = texto.match(/(\d{1,6})/);
  if (!m) return null;
  const numBase = String(Number(m[1]));

  const candidatas = opcoes.filter((o) => {
    if (!o.numero_portaria) return false;
    const mp = String(o.numero_portaria).match(/(\d{1,6})/);
    return mp && String(Number(mp[1])) === numBase;
  });
  return candidatas.length === 1 ? candidatas[0].key : null;
}

function avaliarSaldosParcelasLista(listaParcelas = [], listaOpcoesFonte = []) {
  const mapaOpcoes = new Map(listaOpcoesFonte.map((o) => [o.key, o]));

  const alocadoTotalPorFonte = new Map();
  for (const p of listaParcelas) {
    const vc = Math.round(parseMoedaInput(p.custeioStr) * 100);
    const vk = Math.round(parseMoedaInput(p.capitalStr) * 100);
    const prev = alocadoTotalPorFonte.get(p.fonteKey) || {
      custCents: 0,
      capCents: 0,
    };
    prev.custCents += vc;
    prev.capCents += vk;
    alocadoTotalPorFonte.set(p.fonteKey, prev);
  }

  const livreGlobalPorFonte = new Map();
  for (const opt of listaOpcoesFonte) {
    const tetoCust = Math.round(Number(opt.saldo_custeio || 0) * 100);
    const tetoCap = Math.round(Number(opt.saldo_capital || 0) * 100);
    const aloc = alocadoTotalPorFonte.get(opt.key) || {
      custCents: 0,
      capCents: 0,
    };
    livreGlobalPorFonte.set(opt.key, {
      custCents: Math.max(0, tetoCust - aloc.custCents),
      capCents: Math.max(0, tetoCap - aloc.capCents),
    });
  }

  const consumidoAntesPorFonte = new Map();
  const porLinha = [];
  let temEstouro = false;

  for (let idx = 0; idx < listaParcelas.length; idx++) {
    const parc = listaParcelas[idx];
    // Parcela ainda sem portaria escolhida (aguardando data/seleção): não gera estouro
    if (!parc.fonteKey) {
      porLinha.push({
        idx,
        fonteKey: "",
        nomeCurtoFonte: "",
        vcCents: Math.round(parseMoedaInput(parc.custeioStr) * 100),
        vkCents: Math.round(parseMoedaInput(parc.capitalStr) * 100),
        tetoLinhaCustCents: 0,
        tetoLinhaCapCents: 0,
        excedenteCustCents: 0,
        excedenteCapCents: 0,
        zerouCust: false,
        zerouCap: false,
        temEstouroLinha: false,
        estouros: [],
      });
      continue;
    }
    const opt = mapaOpcoes.get(parc.fonteKey);
    const nomeCurtoFonte =
      opt?.nome_curto || opt?.numero_portaria || "Fonte selecionada";

    const tetoFonteCustCents = Math.round(
      Number(opt?.saldo_custeio || 0) * 100
    );
    const tetoFonteCapCents = Math.round(
      Number(opt?.saldo_capital || 0) * 100
    );

    const antes = consumidoAntesPorFonte.get(parc.fonteKey) || {
      custCents: 0,
      capCents: 0,
    };
    const tetoLinhaCustCents = Math.max(
      0,
      tetoFonteCustCents - antes.custCents
    );
    const tetoLinhaCapCents = Math.max(0, tetoFonteCapCents - antes.capCents);

    const vcCents = Math.round(parseMoedaInput(parc.custeioStr) * 100);
    const vkCents = Math.round(parseMoedaInput(parc.capitalStr) * 100);

    const excedenteCustCents = Math.max(0, vcCents - tetoLinhaCustCents);
    const excedenteCapCents = Math.max(0, vkCents - tetoLinhaCapCents);

    consumidoAntesPorFonte.set(parc.fonteKey, {
      custCents: antes.custCents + Math.min(vcCents, tetoLinhaCustCents),
      capCents: antes.capCents + Math.min(vkCents, tetoLinhaCapCents),
    });

    const estouros = [];
    if (excedenteCustCents > 0) {
      temEstouro = true;
      estouros.push({
        natureza: "CUSTEIO",
        naturezaLabel: "Custeio",
        disponivelCents: tetoLinhaCustCents,
        informadoCents: vcCents,
        excedenteCents: excedenteCustCents,
        disponivelReais: tetoLinhaCustCents / 100,
        informadoReais: vcCents / 100,
        excedenteReais: excedenteCustCents / 100,
        triLimitadorFuturo: opt?.tri_limitador_custeio || null,
      });
    }
    if (excedenteCapCents > 0) {
      temEstouro = true;
      estouros.push({
        natureza: "CAPITAL",
        naturezaLabel: "Capital",
        disponivelCents: tetoLinhaCapCents,
        informadoCents: vkCents,
        excedenteCents: excedenteCapCents,
        disponivelReais: tetoLinhaCapCents / 100,
        informadoReais: vkCents / 100,
        excedenteReais: excedenteCapCents / 100,
        triLimitadorFuturo: opt?.tri_limitador_capital || null,
      });
    }

    porLinha.push({
      idx,
      fonteKey: parc.fonteKey,
      nomeCurtoFonte,
      vcCents,
      vkCents,
      tetoLinhaCustCents,
      tetoLinhaCapCents,
      excedenteCustCents,
      excedenteCapCents,
      zerouCust:
        vcCents > 0 &&
        excedenteCustCents === 0 &&
        vcCents === tetoLinhaCustCents,
      zerouCap:
        vkCents > 0 &&
        excedenteCapCents === 0 &&
        vkCents === tetoLinhaCapCents,
      temEstouroLinha: estouros.length > 0,
      estouros,
    });
  }

  return { temEstouro, porLinha, livreGlobalPorFonte };
}

function montarEstadoModalRateio(
  analiseRef,
  idxPreferido = null,
  naturezaPreferida = null
) {
  if (!analiseRef?.temEstouro) return null;

  let linhaAlvo = null;
  let blocoAlvo = null;

  if (idxPreferido !== null && analiseRef.porLinha[idxPreferido]?.temEstouroLinha) {
    linhaAlvo = analiseRef.porLinha[idxPreferido];
    blocoAlvo =
      (naturezaPreferida &&
        linhaAlvo.estouros.find((e) => e.natureza === naturezaPreferida)) ||
      linhaAlvo.estouros[0];
  } else {
    linhaAlvo = analiseRef.porLinha.find((l) => l.temEstouroLinha) || null;
    blocoAlvo = linhaAlvo?.estouros?.[0] || null;
  }

  if (!linhaAlvo || !blocoAlvo) return null;

  return {
    aberto: true,
    idxLinhaOrigem: linhaAlvo.idx,
    natureza: blocoAlvo.natureza,
    naturezaLabel: blocoAlvo.naturezaLabel,
    fonteOrigemKey: linhaAlvo.fonteKey,
    fonteOrigemNome: linhaAlvo.nomeCurtoFonte,
    tetoOrigemCents: blocoAlvo.disponivelCents,
    valorTotalLinhaCents: blocoAlvo.informadoCents,
    triLimitadorFuturo: blocoAlvo.triLimitadorFuturo || null,
    selecoesComplementares: [""],
  };
}

export default function ModalDespesaPdaf({
  aberto,
  onFechar,
  exercicio,
  exercicioCarregado = null,
  trimestre = 1,
  dadosTrimestre = null,
  todosTrimestres = null,
  comprometimentoAnosFuturos = null,
  onMudarTrimestreExercicio = null,
  onAbrirDespesaExistente = null,
  despesaEdicao = null,
  despesasExistentes = [],
  recursosProprios = [],
  modoRateioInicial = false,
  onSalvo,
}) {
  const [compra, setCompra] = useState("");
  const [dataPagamento, setDataPagamento] = useState("");
  const [documentoFiscal, setDocumentoFiscal] = useState("");
  const [ordemServicoOrcamentos, setOrdemServicoOrcamentos] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [cnpjCpf, setCnpjCpf] = useState("");
  const [descricaoGeral, setDescricaoGeral] = useState("");
  const [processoIncorporacao, setProcessoIncorporacao] = useState("");
  const [parcelas, setParcelas] = useState([]);
  const [salvando, setSalvando] = useState(false);

  // Estado dos 3 Cards de Importação Documental (OS, NF, CP)
  const [osFiles, setOsFiles] = useState([]);
  const [nfFiles, setNfFiles] = useState([]);
  const [cpFiles, setCpFiles] = useState([]);
  const [docsSalvos, setDocsSalvos] = useState([]);
  const [analisando, setAnalisando] = useState(false);
  const [resultadoExtracao, setResultadoExtracao] = useState(null);
  const [dragCardAtivo, setDragCardAtivo] = useState(null);

  // Mini-Modal Prêmium de Confirmação / Revisão de Trimestre
  const [modalDivergenciaTri, setModalDivergenciaTri] = useState(null);
  const [destacarCampoData, setDestacarCampoData] = useState(false);
  const [verificandoTrimestre, setVerificandoTrimestre] = useState(false);
  const [aplicandoCorrecaoTri, setAplicandoCorrecaoTri] = useState(false);
  const [salvarPendentePosMudancaTri, setSalvarPendentePosMudancaTri] =
    useState(null);

  // Modal Prêmium Anti-Duplicidade (Bloqueia reuso de OS, NF ou Comprovante)
  const [modalDuplicidade, setModalDuplicidade] = useState(null);
  const [verificandoCardDup, setVerificandoCardDup] = useState(null);

  // Modal Prêmium de Saldo Insuficiente & Rateio Inteligente em Cascata (2ª, 3ª, Nª portarias)
  const [modalRateioSaldo, setModalRateioSaldo] = useState(null);
  const [checarEstouroPosExtracao, setChecarEstouroPosExtracao] = useState(false);

  // Modal Prêmium de Alerta Cronológico ao Ratear/Zerar Portaria com Despesa Posterior (ou Pós-Rateio)
  const [modalConflitoCronoRateio, setModalConflitoCronoRateio] = useState(null);

  // Mini-Modal Prêmium de Mensagens, Alertas e Confirmações (zero toast/alert padrão de navegador)
  const [modalMensagemPremium, setModalMensagemPremium] = useState(null);

  const sessaoInicializadaRef = useRef(null);
  const ultimaAssinaturaAnalisadaRef = useRef("");
  const sessaoRecemInicializadaRef = useRef(false);
  const inputOsRef = useRef(null);
  const inputNfRef = useRef(null);
  const inputCpRef = useRef(null);
  const inputDataPagtoRef = useRef(null);

  // Linhas originais deste próprio lançamento quando em modo Edição (simples ou já rateado)
  const linhasPropriasEdicao = useMemo(() => {
    if (!despesaEdicao?.id) return [];
    if (despesaEdicao.grupo_rateio_uid) {
      const irmas = (despesasExistentes || []).filter(
        (d) => d.grupo_rateio_uid === despesaEdicao.grupo_rateio_uid
      );
      if (irmas.length > 0) {
        const ancora = irmas.find(
          (d) => Number(d.id) === Number(despesaEdicao.id)
        );
        const demais = irmas
          .filter((d) => Number(d.id) !== Number(despesaEdicao.id))
          .sort((a, b) => Number(a.id) - Number(b.id));
        return ancora ? [ancora, ...demais] : irmas;
      }
    }
    const propria = (despesasExistentes || []).find(
      (d) => Number(d.id) === Number(despesaEdicao.id)
    );
    return [propria || despesaEdicao];
  }, [despesaEdicao, despesasExistentes]);

  // Opções de fontes disponíveis neste trimestre (Portarias ativas + Rendimentos)
  // Recompõe automaticamente o saldo que a própria despesa em edição já ocupava e
  // respeita eventual consumo já registrado em trimestres futuros do exercício (retroativo).
  const opcoesFonte = useMemo(() => {
    const triAlvo = Number(trimestre) || 1;

    const somarGastoProprioAteTri = (fonteKey, triRef) => {
      let custCents = 0;
      let capCents = 0;
      for (const d of linhasPropriasEdicao) {
        if (Number(d.exercicio) !== Number(exercicio)) continue;
        const triD = Number(d.trimestre || 1);
        if (triD > triRef) continue;
        const kD =
          d.fonte_recurso === "RENDIMENTO"
            ? "RENDIMENTO"
            : d.portaria_id
            ? `PORT_${d.portaria_id}`
            : "";
        if (kD === fonteKey) {
          custCents += Math.round(Number(d.valor_custeio || 0) * 100);
          capCents += Math.round(Number(d.valor_capital || 0) * 100);
        }
      }
      return { custCents, capCents };
    };

    const calcularTetoEfetivoFonte = (fonteKey, portariaId, liqTriAlvoCust, liqTriAlvoCap) => {
      const propAlvo = somarGastoProprioAteTri(fonteKey, triAlvo);
      const brutoTriAlvoCustCents =
        Math.round(Number(liqTriAlvoCust || 0) * 100) + propAlvo.custCents;
      const brutoTriAlvoCapCents =
        Math.round(Number(liqTriAlvoCap || 0) * 100) + propAlvo.capCents;

      let minCustCents = brutoTriAlvoCustCents;
      let minCapCents = brutoTriAlvoCapCents;
      let triLimitadorCust = null;
      let triLimitadorCap = null;

      let minCustRascunhoCents = brutoTriAlvoCustCents;
      let minCapRascunhoCents = brutoTriAlvoCapCents;
      let refRascunhoCust = null;
      let refRascunhoCap = null;
      let fimAnoCustCents = brutoTriAlvoCustCents;
      let fimAnoCapCents = brutoTriAlvoCapCents;

      if (todosTrimestres && typeof todosTrimestres === "object") {
        for (let t = triAlvo + 1; t <= 4; t++) {
          const tData = todosTrimestres[t];
          if (!tData) continue;

          let liqFutCust = null;
          let liqFutCap = null;

          if (fonteKey === "RENDIMENTO") {
            liqFutCust =
              tData?.rendimentos?.saldo_custeio !== undefined
                ? Number(tData.rendimentos.saldo_custeio || 0)
                : Number(tData?.rendimentos?.saldo_final || 0);
            liqFutCap =
              tData?.rendimentos?.saldo_capital !== undefined
                ? Number(tData.rendimentos.saldo_capital || 0)
                : 0;
          } else {
            const linhasFut = [
              ...(tData?.ordinario?.linhas || []),
              ...(tData?.emendas?.linhas || []),
            ];
            const encontrada = linhasFut.find(
              (l) => Number(l.portaria_id) === Number(portariaId)
            );
            if (encontrada) {
              liqFutCust = Number(encontrada.saldo_custeio || 0);
              liqFutCap = Number(encontrada.saldo_capital || 0);
            }
          }

          if (liqFutCust !== null) {
            const propFut = somarGastoProprioAteTri(fonteKey, t);
            const brutoFutCustCents =
              Math.round(liqFutCust * 100) + propFut.custCents;
            const brutoFutCapCents =
              Math.round((liqFutCap || 0) * 100) + propFut.capCents;

            fimAnoCustCents = brutoFutCustCents;
            fimAnoCapCents = brutoFutCapCents;

            const stTriFut = String(
              tData?.status || "EM_ELABORACAO"
            ).toUpperCase();
            const futuroJaEnviadoUniag =
              stTriFut !== "EM_ELABORACAO" && stTriFut !== "EM_DILIGENCIA";

            if (futuroJaEnviadoUniag) {
              if (brutoFutCustCents < minCustCents) {
                minCustCents = brutoFutCustCents;
                triLimitadorCust = t;
              }
              if (brutoFutCapCents < minCapCents) {
                minCapCents = brutoFutCapCents;
                triLimitadorCap = t;
              }
            } else {
              if (brutoFutCustCents < minCustRascunhoCents) {
                minCustRascunhoCents = brutoFutCustCents;
                refRascunhoCust = `${t}º Tri/${exercicio}`;
              }
              if (brutoFutCapCents < minCapRascunhoCents) {
                minCapRascunhoCents = brutoFutCapCents;
                refRascunhoCap = `${t}º Tri/${exercicio}`;
              }
            }
          }
        }
      }

      // Comprometimento em rascunhos de exercícios futuros (ex.: despesas lançadas em 2026 antes de fechar 2025)
      const infoFutAnos =
        fonteKey === "RENDIMENTO"
          ? comprometimentoAnosFuturos?.rendimento || null
          : portariaId
          ? comprometimentoAnosFuturos?.portarias?.[String(portariaId)] || null
          : null;
      if (infoFutAnos) {
        const gastoAnosFutCustCents = Math.round(
          Number(infoFutAnos.custeio || 0) * 100
        );
        const gastoAnosFutCapCents = Math.round(
          Number(infoFutAnos.capital || 0) * 100
        );
        if (gastoAnosFutCustCents > 0) {
          const projCustFut = fimAnoCustCents - gastoAnosFutCustCents;
          if (projCustFut < minCustRascunhoCents) {
            minCustRascunhoCents = projCustFut;
            refRascunhoCust =
              infoFutAnos.referencia || `Exercício ${Number(exercicio) + 1}`;
          }
        }
        if (gastoAnosFutCapCents > 0) {
          const projCapFut = fimAnoCapCents - gastoAnosFutCapCents;
          if (projCapFut < minCapRascunhoCents) {
            minCapRascunhoCents = projCapFut;
            refRascunhoCap =
              infoFutAnos.referencia || `Exercício ${Number(exercicio) + 1}`;
          }
        }
      }

      return {
        saldo_custeio: Math.max(0, minCustCents) / 100,
        saldo_capital: Math.max(0, minCapCents) / 100,
        tri_limitador_custeio: triLimitadorCust,
        tri_limitador_capital: triLimitadorCap,
        livre_pos_rascunho_custeio: minCustRascunhoCents / 100,
        livre_pos_rascunho_capital: minCapRascunhoCents / 100,
        ref_rascunho_custeio: refRascunhoCust,
        ref_rascunho_capital: refRascunhoCap,
      };
    };

    const lista = [];
    const ord = dadosTrimestre?.ordinario?.linhas || [];
    const eme = dadosTrimestre?.emendas?.linhas || [];

    // Metadados de crédito em conta (data efetiva + confirmação) exibidos no rótulo da opção
    const infoCredito = (p) => {
      const cred = p.data_credito_efetiva || null;
      return {
        data_pagamento_credito: p.data_pagamento_credito || null,
        data_credito_efetiva: cred,
        credito_confirmado: Boolean(p.credito_confirmado),
        tagCredito: cred
          ? ` [Créd. ${formatDataBR(cred)}${p.credito_confirmado ? "" : "*"}]`
          : "",
      };
    };

    for (const p of ord) {
      const tagOrigem = p.eh_transporte_anual
        ? ` [Saldo ${p.ano_transporte_origem || exercicio - 1}]`
        : p.eh_reprogramado
        ? " [Saldo 2024]"
        : "";
      const key = `PORT_${p.portaria_id}`;
      const tetos = calcularTetoEfetivoFonte(
        key,
        p.portaria_id,
        p.saldo_custeio,
        p.saldo_capital
      );
      const cred = infoCredito(p);
      const nomeCurto = `Ordinário • ${p.numero_portaria}${tagOrigem}`;
      lista.push({
        key,
        fonte_recurso: "ORDINARIO",
        portaria_id: p.portaria_id,
        numero_portaria: p.numero_portaria,
        nome_curto: nomeCurto,
        label: `${nomeCurto}${cred.tagCredito} (Disp. Cust: ${formatBRL(
          tetos.saldo_custeio
        )} | Cap: ${formatBRL(tetos.saldo_capital)})`,
        saldo_custeio: tetos.saldo_custeio,
        saldo_capital: tetos.saldo_capital,
        tri_limitador_custeio: tetos.tri_limitador_custeio,
        tri_limitador_capital: tetos.tri_limitador_capital,
        livre_pos_rascunho_custeio: tetos.livre_pos_rascunho_custeio,
        livre_pos_rascunho_capital: tetos.livre_pos_rascunho_capital,
        ref_rascunho_custeio: tetos.ref_rascunho_custeio,
        ref_rascunho_capital: tetos.ref_rascunho_capital,
        data_pagamento_credito: cred.data_pagamento_credito,
        data_credito_efetiva: cred.data_credito_efetiva,
        credito_confirmado: cred.credito_confirmado,
      });
    }
    for (const p of eme) {
      const tagOrigem = p.eh_transporte_anual
        ? ` [Saldo ${p.ano_transporte_origem || exercicio - 1}]`
        : p.eh_reprogramado
        ? " [Saldo 2024]"
        : "";
      const key = `PORT_${p.portaria_id}`;
      const tetos = calcularTetoEfetivoFonte(
        key,
        p.portaria_id,
        p.saldo_custeio,
        p.saldo_capital
      );
      const cred = infoCredito(p);
      const nomeCurto = `Emenda • ${p.numero_portaria}${tagOrigem}`;
      lista.push({
        key,
        fonte_recurso: "EMENDA",
        portaria_id: p.portaria_id,
        numero_portaria: p.numero_portaria,
        nome_curto: nomeCurto,
        label: `${nomeCurto}${cred.tagCredito} (Disp. Cust: ${formatBRL(
          tetos.saldo_custeio
        )} | Cap: ${formatBRL(tetos.saldo_capital)})`,
        saldo_custeio: tetos.saldo_custeio,
        saldo_capital: tetos.saldo_capital,
        tri_limitador_custeio: tetos.tri_limitador_custeio,
        tri_limitador_capital: tetos.tri_limitador_capital,
        livre_pos_rascunho_custeio: tetos.livre_pos_rascunho_custeio,
        livre_pos_rascunho_capital: tetos.livre_pos_rascunho_capital,
        ref_rascunho_custeio: tetos.ref_rascunho_custeio,
        ref_rascunho_capital: tetos.ref_rascunho_capital,
        data_pagamento_credito: cred.data_pagamento_credito,
        data_credito_efetiva: cred.data_credito_efetiva,
        credito_confirmado: cred.credito_confirmado,
      });
    }
    const saldoRendCustBruto =
      dadosTrimestre?.rendimentos?.saldo_custeio !== undefined
        ? Number(dadosTrimestre.rendimentos.saldo_custeio || 0)
        : Number(dadosTrimestre?.rendimentos?.saldo_final || 0);
    const saldoRendCapBruto =
      dadosTrimestre?.rendimentos?.saldo_capital !== undefined
        ? Number(dadosTrimestre.rendimentos.saldo_capital || 0)
        : 0;
    const tetosRend = calcularTetoEfetivoFonte(
      "RENDIMENTO",
      null,
      saldoRendCustBruto,
      saldoRendCapBruto
    );
    lista.push({
      key: "RENDIMENTO",
      fonte_recurso: "RENDIMENTO",
      portaria_id: null,
      numero_portaria: null,
      nome_curto: "Rendimentos de Aplicação",
      label: `Rendimentos de Aplicação (Disp. Cust: ${formatBRL(
        tetosRend.saldo_custeio
      )} | Cap: ${formatBRL(tetosRend.saldo_capital)})`,
      saldo_custeio: tetosRend.saldo_custeio,
      saldo_capital: tetosRend.saldo_capital,
      tri_limitador_custeio: tetosRend.tri_limitador_custeio,
      tri_limitador_capital: tetosRend.tri_limitador_capital,
      livre_pos_rascunho_custeio: tetosRend.livre_pos_rascunho_custeio,
      livre_pos_rascunho_capital: tetosRend.livre_pos_rascunho_capital,
      ref_rascunho_custeio: tetosRend.ref_rascunho_custeio,
      ref_rascunho_capital: tetosRend.ref_rascunho_capital,
    });
    return lista;
  }, [
    dadosTrimestre,
    todosTrimestres,
    comprometimentoAnosFuturos,
    exercicio,
    trimestre,
    linhasPropriasEdicao,
  ]);

  // ── Motor de Elegibilidade Cronológica (Data Pagto × Crédito em Conta × Saldo) ──
  // A lista de portarias só é liberada após uma Data de Pagamento válida e exibe apenas
  // fontes já creditadas em conta até essa data E com saldo disponível.
  const competenciaDataGate = useMemo(
    () => extrairCompetenciaDeDataIso(dataPagamento),
    [dataPagamento]
  );
  const dataTemValorValido = Boolean(
    competenciaDataGate && competenciaDataGate.ano >= ANO_MARCO_ZERO
  );

  const opcoesFonteElegiveis = useMemo(() => {
    if (!dataTemValorValido) return [];
    return opcoesFonte.filter((o) => {
      const creditada =
        !o.data_credito_efetiva || o.data_credito_efetiva <= dataPagamento;
      const temSaldo =
        Number(o.saldo_custeio || 0) > 0 || Number(o.saldo_capital || 0) > 0;
      return creditada && temSaldo;
    });
  }, [opcoesFonte, dataTemValorValido, dataPagamento]);

  // Parcelas vinculadas a portarias creditadas DEPOIS da data de pagamento (bloqueio contábil)
  const conflitosCredito = useMemo(() => {
    if (!dataTemValorValido) return [];
    const mapa = new Map(opcoesFonte.map((o) => [o.key, o]));
    const lista = [];
    parcelas.forEach((p, idx) => {
      const opt = mapa.get(p.fonteKey);
      if (opt?.data_credito_efetiva && opt.data_credito_efetiva > dataPagamento) {
        lista.push({
          idx,
          fonteKey: p.fonteKey,
          nome: opt.nome_curto || opt.label,
          dataCredito: opt.data_credito_efetiva,
          creditoConfirmado: Boolean(opt.credito_confirmado),
        });
      }
    });
    return lista;
  }, [parcelas, opcoesFonte, dataTemValorValido, dataPagamento]);

  // Modal Prêmium de Bloqueio Cronológico (Crédito da Portaria posterior à Despesa)
  const [modalConflitoCredito, setModalConflitoCredito] = useState(null);
  const ultimoConflitoAvisadoRef = useRef("");
  const assinaturaConflitos = conflitosCredito.length
    ? `${conflitosCredito.map((c) => `${c.idx}:${c.fonteKey}`).join("|")}@${dataPagamento}`
    : "";
  const assinaturaElegiveis = opcoesFonteElegiveis.map((o) => o.key).join("|");

  // Sequência automática CRONOLÓGICA por trimestre ("01", "02", "03"...) — não editável pelo usuário.
  // Lançamento retroativo (Data Pagto anterior a compras já lançadas) é encaixado na posição correta
  // e o backend renumera automaticamente as compras seguintes.
  const infoCompraCronologica = useMemo(() => {
    const listaTri = dadosTrimestre?.despesas || [];
    if (despesaEdicao?.id) {
      const mesmoTrimestre =
        Number(despesaEdicao.exercicio) === Number(exercicio) &&
        Number(despesaEdicao.trimestre) === Number(trimestre);
      const m = String(despesaEdicao.compra || "").trim().match(/^(\d+)/);
      return calcularCompraCronologica(listaTri, dataPagamento, {
        ignorarId: despesaEdicao.id,
        ignorarGrupo: despesaEdicao.grupo_rateio_uid || null,
        numeroAtual: mesmoTrimestre && m ? parseInt(m[1], 10) : null,
      });
    }
    return calcularCompraCronologica(listaTri, dataPagamento);
  }, [dadosTrimestre, despesaEdicao, exercicio, trimestre, dataPagamento]);
  const compraAutomatica = infoCompraCronologica.compra;

  useEffect(() => {
    setCompra(compraAutomatica);
  }, [compraAutomatica]);

  // Inicializa o formulário APENAS ao abrir o modal ou trocar o item em edição
  // (preserva arquivos e dados extraídos quando o usuário confirma migração de trimestre!)
  useEffect(() => {
    if (!aberto) {
      sessaoInicializadaRef.current = null;
      // Limpa os arquivos do dossiê ao fechar: evita que anexos da compra recém-salva
      // fiquem "presos" no estado e disparem falso alerta de duplicidade na próxima abertura.
      setOsFiles([]);
      setNfFiles([]);
      setCpFiles([]);
      setResultadoExtracao(null);
      ultimaAssinaturaAnalisadaRef.current = "";
      setModalDivergenciaTri(null);
      setModalDuplicidade(null);
      setModalRateioSaldo(null);
      setModalConflitoCronoRateio(null);
      setModalMensagemPremium(null);
      setModalConflitoCredito(null);
      ultimoConflitoAvisadoRef.current = "";
      setChecarEstouroPosExtracao(false);
      setSalvarPendentePosMudancaTri(null);
      setVerificandoCardDup(null);
      setDestacarCampoData(false);
      return;
    }

    const chaveSessao = despesaEdicao?.id
      ? `EDIT_${despesaEdicao.grupo_rateio_uid || despesaEdicao.id}`
      : "NEW";
    if (sessaoInicializadaRef.current === chaveSessao) {
      return;
    }
    sessaoInicializadaRef.current = chaveSessao;
    // Nesta mesma renderização o efeito de auto-análise ainda enxerga os arquivos antigos
    // (os setState abaixo só valem na próxima renderização) — sinaliza para ele ignorar.
    sessaoRecemInicializadaRef.current = true;

    const opcoesComSaldo = opcoesFonte.filter(
      (o) =>
        Number(o.saldo_custeio || 0) > 0 || Number(o.saldo_capital || 0) > 0
    );
    const defaultKey =
      opcoesComSaldo[0]?.key || opcoesFonte[0]?.key || "RENDIMENTO";

    setOsFiles([]);
    setNfFiles([]);
    setCpFiles([]);
    setAnalisando(false);
    setResultadoExtracao(null);
    setModalDivergenciaTri(null);
    setModalDuplicidade(null);
    setModalRateioSaldo(null);
    setModalConflitoCronoRateio(null);
    setModalMensagemPremium(null);
    setModalConflitoCredito(null);
    ultimoConflitoAvisadoRef.current = "";
    setChecarEstouroPosExtracao(false);
    setVerificandoCardDup(null);
    setDestacarCampoData(false);
    ultimaAssinaturaAnalisadaRef.current = "";

    if (despesaEdicao) {
      setCompra(despesaEdicao.compra || "");
      setDataPagamento(
        despesaEdicao.data_pagamento || dataPadraoTrimestre(exercicio, trimestre)
      );
      setDocumentoFiscal(despesaEdicao.documento_fiscal || "");
      setOrdemServicoOrcamentos(despesaEdicao.ordem_servico_orcamentos || "");
      setFornecedor(despesaEdicao.fornecedor || "");
      setCnpjCpf(maskCpfCnpj(despesaEdicao.cnpj_cpf || ""));
      setDescricaoGeral(despesaEdicao.descricao_geral || "");
      setProcessoIncorporacao(despesaEdicao.processo_incorporacao || "");
      const docsIniciais = Array.isArray(despesaEdicao.documentos)
        ? despesaEdicao.documentos
        : [];
      setDocsSalvos(docsIniciais);
      setResultadoExtracao(hidratarResultadoExtracaoDeDocsSalvos(docsIniciais));

      const linhasBase =
        linhasPropriasEdicao.length > 0 ? linhasPropriasEdicao : [despesaEdicao];
      setParcelas(
        linhasBase.map((linha) => {
          const chaveLinha =
            linha.fonte_recurso === "RENDIMENTO"
              ? "RENDIMENTO"
              : linha.portaria_id
              ? `PORT_${linha.portaria_id}`
              : defaultKey;
          return {
            fonteKey: chaveLinha,
            custeioStr: numberToMoedaInput(linha.valor_custeio),
            capitalStr: numberToMoedaInput(linha.valor_capital),
          };
        })
      );
    } else {
      setCompra(sugerirProximaCompra(dadosTrimestre?.despesas || []));
      // Data em branco: a lista de portarias só é liberada após a Data de Pagamento
      // (digitada ou extraída dos arquivos do dossiê)
      setDataPagamento("");
      setDocumentoFiscal("");
      setOrdemServicoOrcamentos("");
      setFornecedor("");
      setCnpjCpf("");
      setDescricaoGeral("");
      setProcessoIncorporacao("");
      setDocsSalvos([]);

      if (modoRateioInicial) {
        setParcelas([
          { fonteKey: "", custeioStr: "", capitalStr: "" },
          { fonteKey: "", custeioStr: "", capitalStr: "" },
        ]);
      } else {
        setParcelas([{ fonteKey: "", custeioStr: "", capitalStr: "" }]);
      }
    }
  }, [
    aberto,
    despesaEdicao,
    linhasPropriasEdicao,
    despesasExistentes,
    exercicio,
    trimestre,
    modoRateioInicial,
    opcoesFonte,
  ]);

  // Quando o trimestre/exercício muda com o modal aberto (após confirmação no mini-modal),
  // ressincroniza automaticamente a Portaria do carimbo nas opções do trimestre de destino
  useEffect(() => {
    if (!aberto || opcoesFonte.length === 0) return;

    const chaveCarimbo = resultadoExtracao
      ? encontrarOpcaoPortariaPorCarimbo(
          resultadoExtracao?.carimbo_nf?.portaria_lida,
          resultadoExtracao?.campos_sugeridos?.portaria_id,
          opcoesFonte
        )
      : null;

    setParcelas((prev) =>
      prev.map((p, idx) => {
        if (idx === 0 && chaveCarimbo) {
          return { ...p, fonteKey: chaveCarimbo };
        }
        const aindaExiste = opcoesFonte.some((o) => o.key === p.fonteKey);
        if (aindaExiste) return p;
        // Fonte inexistente no trimestre: volta ao estado "aguardando seleção"
        // (o motor de elegibilidade escolhe somente portarias creditadas e com saldo)
        return { ...p, fonteKey: "" };
      })
    );
  }, [opcoesFonte, aberto, resultadoExtracao]);

  // Auto-seleção apenas de portarias ELEGÍVEIS (creditadas até a Data Pagto e com saldo)
  // para parcelas ainda sem fonte definida — nunca sobrescreve escolha existente.
  useEffect(() => {
    if (!aberto || !dataTemValorValido || opcoesFonteElegiveis.length === 0) {
      return;
    }
    setParcelas((prev) => {
      if (!prev.some((p) => !p.fonteKey)) return prev;
      const usadas = new Set(prev.map((p) => p.fonteKey).filter(Boolean));
      return prev.map((p) => {
        if (p.fonteKey) return p;
        const escolhida =
          opcoesFonteElegiveis.find((o) => !usadas.has(o.key)) ||
          opcoesFonteElegiveis[0];
        usadas.add(escolhida.key);
        return { ...p, fonteKey: escolhida.key };
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, dataTemValorValido, assinaturaElegiveis]);

  // Disparo automático do Modal Prêmium de Bloqueio Cronológico sempre que surgir um
  // novo conflito (data alterada, carimbo da NF lido pelo OCR, edição de compra antiga...)
  useEffect(() => {
    if (!aberto) return;
    if (!assinaturaConflitos) {
      ultimoConflitoAvisadoRef.current = "";
      return;
    }
    if (modalDivergenciaTri?.aberto || modalDuplicidade?.aberto) return;
    if (ultimoConflitoAvisadoRef.current === assinaturaConflitos) return;
    ultimoConflitoAvisadoRef.current = assinaturaConflitos;
    setModalRateioSaldo(null);
    setModalConflitoCredito({
      aberto: true,
      idxParcela: conflitosCredito[0]?.idx ?? 0,
      selecaoKey: "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, assinaturaConflitos, modalDivergenciaTri, modalDuplicidade]);

  // Análise em tempo real de saldo das parcelas (sempre antes do early return p/ estabilidade de Hooks)
  const analiseSaldosParcelas = useMemo(
    () => avaliarSaldosParcelasLista(parcelas, opcoesFonte),
    [parcelas, opcoesFonte]
  );
  const temEstouroSaldo = analiseSaldosParcelas.temEstouro;

  // Motor de Cascata Multi-Portarias dentro do Modal Prêmium (2ª, 3ª, 4ª... portarias automáticas)
  const resumoCascataModal = useMemo(() => {
    if (!modalRateioSaldo?.aberto) return null;
    const {
      idxLinhaOrigem,
      natureza,
      fonteOrigemKey,
      fonteOrigemNome,
      tetoOrigemCents,
      valorTotalLinhaCents,
      selecoesComplementares = [""],
    } = modalRateioSaldo;
    const ehCap = natureza === "CAPITAL";

    // Saldo livre de cada opção descontando apenas outras linhas do formulário (exceto idxLinhaOrigem)
    const alocadoOutrasPorFonte = new Map();
    parcelas.forEach((p, i) => {
      if (i === idxLinhaOrigem) return;
      const val = Math.round(
        parseMoedaInput(ehCap ? p.capitalStr : p.custeioStr) * 100
      );
      alocadoOutrasPorFonte.set(
        p.fonteKey,
        (alocadoOutrasPorFonte.get(p.fonteKey) || 0) + val
      );
    });

    const livreBaseMap = new Map();
    // Somente portarias creditadas até a Data Pagto e com saldo podem complementar o rateio
    for (const opt of opcoesFonteElegiveis) {
      const tetoOpt = Math.round(
        Number((ehCap ? opt.saldo_capital : opt.saldo_custeio) || 0) * 100
      );
      const jaAloc = alocadoOutrasPorFonte.get(opt.key) || 0;
      livreBaseMap.set(opt.key, Math.max(0, tetoOpt - jaAloc));
    }

    const abatidoFonte1Cents = Math.min(valorTotalLinhaCents, tetoOrigemCents);
    let restanteCents = Math.max(0, valorTotalLinhaCents - abatidoFonte1Cents);

    const usadas = new Set([fonteOrigemKey]);
    const camposComplementares = [];
    let slotIdx = 0;

    while (restanteCents > 0 && slotIdx < 15) {
      const opcoesDisponiveis = opcoesFonteElegiveis
        .filter(
          (opt) => !usadas.has(opt.key) && (livreBaseMap.get(opt.key) || 0) > 0
        )
        .map((opt) => {
          const livreCents = livreBaseMap.get(opt.key) || 0;
          const abateCents = Math.min(livreCents, restanteCents);
          return {
            key: opt.key,
            nome: opt.nome_curto || opt.label,
            livreCents,
            livreReais: livreCents / 100,
            abateCents,
            abateReais: abateCents / 100,
            cobreRestante: livreCents >= restanteCents,
            faltaDepoisCents: Math.max(0, restanteCents - abateCents),
            faltaDepoisReais: Math.max(0, restanteCents - abateCents) / 100,
          };
        });

      const keyTentada = selecoesComplementares[slotIdx] || "";
      const escolhida = opcoesDisponiveis.find((o) => o.key === keyTentada);

      if (escolhida) {
        usadas.add(escolhida.key);
        const abatidoSlotCents = escolhida.abateCents;
        const sobraFonteCents = escolhida.livreCents - abatidoSlotCents;
        const restanteAposSlotCents = restanteCents - abatidoSlotCents;

        camposComplementares.push({
          slotIdx,
          numeroOrdem: slotIdx + 2,
          keySelecionada: escolhida.key,
          nomeSelecionado: escolhida.nome,
          opcoesDisponiveis,
          restanteAntesCents: restanteCents,
          abatidoCents: abatidoSlotCents,
          livreFonteCents: escolhida.livreCents,
          sobraFonteCents,
          zerouFonte: sobraFonteCents === 0,
          restanteAposCents: restanteAposSlotCents,
        });

        restanteCents = restanteAposSlotCents;
        slotIdx += 1;
      } else {
        camposComplementares.push({
          slotIdx,
          numeroOrdem: slotIdx + 2,
          keySelecionada: "",
          nomeSelecionado: "",
          opcoesDisponiveis,
          restanteAntesCents: restanteCents,
          abatidoCents: 0,
          livreFonteCents: 0,
          sobraFonteCents: 0,
          zerouFonte: false,
          restanteAposCents: restanteCents,
        });
        break;
      }
    }

    const totalCobertoCents = valorTotalLinhaCents - restanteCents;

    return {
      fonte1: {
        fonteKey: fonteOrigemKey,
        nome: fonteOrigemNome,
        disponivelCents: tetoOrigemCents,
        abatidoCents: abatidoFonte1Cents,
        zerouFonte: tetoOrigemCents > 0 && abatidoFonte1Cents === tetoOrigemCents,
      },
      camposComplementares,
      valorTotalCents: valorTotalLinhaCents,
      totalCobertoCents,
      restanteFinalCents: restanteCents,
      coberturaCompleta: restanteCents === 0,
      quantidadeFontesAtivas:
        (abatidoFonte1Cents > 0 ? 1 : 0) +
        camposComplementares.filter((c) => c.abatidoCents > 0).length,
    };
  }, [modalRateioSaldo, opcoesFonteElegiveis, parcelas]);

  // ── Motor de Detecção de Incoerência Cronológica (Rateio / Saldo Zerado × Despesa Posterior) ──
  // Índice consolidado das demais compras do exercício + exercícios futuros (excluindo a compra em edição)
  const comprasOutrasIndexadas = useMemo(() => {
    const idsProprios = new Set(
      (linhasPropriasEdicao || []).map((d) => Number(d.id)).filter(Boolean)
    );
    const grupoProprio = despesaEdicao?.grupo_rateio_uid || null;
    const brutas = [
      ...(Array.isArray(despesasExistentes) ? despesasExistentes : []),
      ...(Array.isArray(comprometimentoAnosFuturos?.lancamentos)
        ? comprometimentoAnosFuturos.lancamentos
        : []),
    ];

    const vistosId = new Set();
    const gruposMap = new Map();
    const brutasOrdenadas = [...brutas].sort(
      (a, b) => Number(a?.id || 0) - Number(b?.id || 0)
    );

    for (const d of brutasOrdenadas) {
      if (!d) continue;
      const idNum = Number(d.id || 0);
      if (idNum > 0) {
        if (idsProprios.has(idNum) || vistosId.has(idNum)) continue;
        vistosId.add(idNum);
      }
      if (grupoProprio && d.grupo_rateio_uid && d.grupo_rateio_uid === grupoProprio) {
        continue;
      }

      const dataIso = String(d.data_pagamento || "").trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) continue;

      const chave = d.grupo_rateio_uid ? `G_${d.grupo_rateio_uid}` : `D_${idNum || dataIso}`;
      let g = gruposMap.get(chave);
      if (!g) {
        g = {
          chave,
          despesa_id: idNum,
          compra: String(d.compra || "").trim() || "—",
          fornecedor: String(d.fornecedor || "").trim() || "Fornecedor",
          exercicio: Number(d.exercicio || exercicio),
          trimestre: Number(d.trimestre || 1),
          dataIso,
          fontesDistintas: new Set(),
          ordemFontesPorNatureza: { CUSTEIO: [], CAPITAL: [] },
          portariasEsgotadasRateio: new Set(), // `${pid}|${natureza}`
          usoPortariaNatureza: new Map(), // `${pid}|${natureza}` -> cents
        };
        gruposMap.set(chave, g);
      } else {
        if (idNum > 0 && (g.despesa_id === 0 || idNum < g.despesa_id)) {
          g.despesa_id = idNum;
        }
        if (dataIso < g.dataIso) g.dataIso = dataIso;
      }

      const custCents = Math.max(0, Math.round(Number(d.valor_custeio || 0) * 100));
      const capCents = Math.max(0, Math.round(Number(d.valor_capital || 0) * 100));
      if (custCents + capCents <= 0) continue;

      const ehRend = String(d.fonte_recurso || "").toUpperCase() === "RENDIMENTO";
      const pid = !ehRend && d.portaria_id ? Number(d.portaria_id) : 0;
      const fk = ehRend ? "RENDIMENTO" : pid > 0 ? `PORT_${pid}` : `F_${d.fonte_recurso || ""}`;
      g.fontesDistintas.add(fk);

      if (custCents > 0 && !g.ordemFontesPorNatureza.CUSTEIO.includes(fk)) {
        g.ordemFontesPorNatureza.CUSTEIO.push(fk);
      }
      if (capCents > 0 && !g.ordemFontesPorNatureza.CAPITAL.includes(fk)) {
        g.ordemFontesPorNatureza.CAPITAL.push(fk);
      }

      if (pid > 0) {
        if (custCents > 0) {
          const kC = `${pid}|CUSTEIO`;
          g.usoPortariaNatureza.set(kC, (g.usoPortariaNatureza.get(kC) || 0) + custCents);
        }
        if (capCents > 0) {
          const kK = `${pid}|CAPITAL`;
          g.usoPortariaNatureza.set(kK, (g.usoPortariaNatureza.get(kK) || 0) + capCents);
        }
      }
    }

    for (const g of gruposMap.values()) {
      for (const nat of ["CUSTEIO", "CAPITAL"]) {
        const seq = g.ordemFontesPorNatureza[nat];
        if (seq.length < 2) continue;
        for (let idxSeq = 0; idxSeq < seq.length - 1; idxSeq++) {
          const fk = seq[idxSeq];
          if (fk.startsWith("PORT_")) {
            const pidEsg = Number(fk.slice(5));
            if (pidEsg > 0) g.portariasEsgotadasRateio.add(`${pidEsg}|${nat}`);
          }
        }
      }
    }

    return Array.from(gruposMap.values()).sort((a, b) => {
      if (a.dataIso !== b.dataIso) return a.dataIso.localeCompare(b.dataIso);
      if (a.exercicio !== b.exercicio) return a.exercicio - b.exercicio;
      if (a.trimestre !== b.trimestre) return a.trimestre - b.trimestre;
      return a.despesa_id - b.despesa_id;
    });
  }, [
    despesasExistentes,
    comprometimentoAnosFuturos,
    linhasPropriasEdicao,
    despesaEdicao,
    exercicio,
  ]);

  const rpsPortariasValidas = useMemo(() => {
    return (Array.isArray(recursosProprios) ? recursosProprios : [])
      .map((rp) => {
        const destTipo = String(rp?.destino_tipo || "PORTARIA").toUpperCase().trim();
        const pidRp = destTipo !== "RENDIMENTO" && rp?.portaria_id ? Number(rp.portaria_id) : 0;
        const valCents = Math.max(0, Math.round(Number(rp?.valor || 0) * 100));
        const dataDep = String(rp?.data_deposito || "").trim().slice(0, 10);
        const natRp =
          String(rp?.natureza || "CUSTEIO").toUpperCase().trim() === "CAPITAL"
            ? "CAPITAL"
            : "CUSTEIO";
        return { pidRp, natRp, valCents, dataDep };
      })
      .filter((rp) => rp.pidRp > 0 && rp.valCents > 0 && /^\d{4}-\d{2}-\d{2}$/.test(rp.dataDep));
  }, [recursosProprios]);

  const avaliarConflitosCronologicosPortaria = useCallback(
    (listaParcelasAlvo = parcelas, { forcarModoRateio = false } = {}) => {
      if (!dataTemValorValido || !/^\d{4}-\d{2}-\d{2}$/.test(String(dataPagamento || ""))) {
        return [];
      }
      const mapaOpt = new Map(opcoesFonte.map((o) => [o.key, o]));
      const indicesAtivosPorNatureza = { CUSTEIO: [], CAPITAL: [] };
      (listaParcelasAlvo || []).forEach((p, idxP) => {
        if (!p?.fonteKey) return;
        if (Math.round(parseMoedaInput(p.custeioStr) * 100) > 0) {
          indicesAtivosPorNatureza.CUSTEIO.push(idxP);
        }
        if (Math.round(parseMoedaInput(p.capitalStr) * 100) > 0) {
          indicesAtivosPorNatureza.CAPITAL.push(idxP);
        }
      });

      const houveRecomposicaoEntre = (pid, nat, dIni, dFim) =>
        rpsPortariasValidas.some(
          (rp) =>
            rp.pidRp === pid &&
            rp.natRp === nat &&
            rp.dataDep > dIni &&
            rp.dataDep <= dFim
        );

      const conflitos = [];
      const chavesEmitidas = new Set();

      (listaParcelasAlvo || []).forEach((parc, idx) => {
        const fKey = String(parc?.fonteKey || "");
        if (!fKey.startsWith("PORT_")) return;
        const pid = Number(fKey.replace("PORT_", ""));
        const opt = mapaOpt.get(fKey);
        if (!pid || !opt) return;

        for (const natureza of ["CUSTEIO", "CAPITAL"]) {
          const ehCap = natureza === "CAPITAL";
          const informadoCents = Math.round(
            parseMoedaInput(ehCap ? parc.capitalStr : parc.custeioStr) * 100
          );
          if (informadoCents <= 0) continue;

          const disponivelCents = Math.round(
            Number((ehCap ? opt.saldo_capital : opt.saldo_custeio) || 0) * 100
          );
          const livrePosRascunhoCents = Math.round(
            Number(
              (ehCap
                ? opt.livre_pos_rascunho_capital ?? opt.saldo_capital
                : opt.livre_pos_rascunho_custeio ?? opt.saldo_custeio) || 0
            ) * 100
          );

          const vaiZerarOuEstourar =
            (disponivelCents > 0 && informadoCents >= disponivelCents) ||
            informadoCents > livrePosRascunhoCents ||
            disponivelCents <= 0;

          const indicesNat = indicesAtivosPorNatureza[natureza];
          const ultimoIdxNat =
            indicesNat.length > 0 ? indicesNat[indicesNat.length - 1] : -1;
          const ehFonteEsgotadaNoRateioAtual =
            (indicesNat.length >= 2 && idx !== ultimoIdxNat) ||
            (Boolean(forcarModoRateio) && indicesNat.length === 1 && idx === indicesNat[0]);

          const chavePortNat = `${pid}|${natureza}`;

          // Direção A: Ratear (como fonte esgotada) ou Zerar portaria em D1 quando já existe compra posterior D2 > D1 usando a mesma portaria/natureza
          if (vaiZerarOuEstourar || ehFonteEsgotadaNoRateioAtual) {
            const posteriores = comprasOutrasIndexadas.filter(
              (g) =>
                g.dataIso > dataPagamento &&
                (g.usoPortariaNatureza.get(chavePortNat) || 0) > 0 &&
                !houveRecomposicaoEntre(pid, natureza, dataPagamento, g.dataIso)
            );

            if (posteriores.length > 0) {
              const chaveDedup = `POST|${chavePortNat}`;
              if (!chavesEmitidas.has(chaveDedup)) {
                chavesEmitidas.add(chaveDedup);
                const somaPosterioresCents = posteriores.reduce(
                  (acc, g) => acc + (g.usoPortariaNatureza.get(chavePortNat) || 0),
                  0
                );
                const somaPosterioresMesmoTriCents = posteriores
                  .filter(
                    (g) =>
                      Number(g.exercicio) === Number(exercicio) &&
                      Number(g.trimestre) === Number(trimestre)
                  )
                  .reduce(
                    (acc, g) => acc + (g.usoPortariaNatureza.get(chavePortNat) || 0),
                    0
                  );

                conflitos.push({
                  key: chaveDedup,
                  tipo: "USO_POSTERIOR_AO_ZERAR_OU_RATEAR",
                  idxParcela: idx,
                  fonteKey: fKey,
                  portariaId: pid,
                  nomeFonte: opt.nome_curto || opt.label,
                  numeroPortaria: opt.numero_portaria || String(pid),
                  natureza,
                  naturezaLabel: ehCap ? "Capital" : "Custeio",
                  estaRateando: ehFonteEsgotadaNoRateioAtual || Boolean(forcarModoRateio),
                  vaiZerar: vaiZerarOuEstourar,
                  disponivelReais: disponivelCents / 100,
                  somaPosterioresReais: somaPosterioresCents / 100,
                  saldoRealNaDataReais:
                    somaPosterioresMesmoTriCents > 0
                      ? (disponivelCents + somaPosterioresMesmoTriCents) / 100
                      : null,
                  comprasConflitantes: posteriores.map((g) => ({
                    despesa_id: g.despesa_id,
                    compra: g.compra,
                    exercicio: g.exercicio,
                    trimestre: g.trimestre,
                    data_pagamento: g.dataIso,
                    fornecedor: g.fornecedor,
                    valor: (g.usoPortariaNatureza.get(chavePortNat) || 0) / 100,
                  })),
                });
              }
            }
          }

          // Direção B: Lançar compra em D2 usando portaria que já foi ESGOTADA em rateio anterior D1 < D2
          // (exclui a última portaria complementar do rateio anterior que apenas cobriu o saldo restante e manteve saldo)
          const rateiosAnteriores = comprasOutrasIndexadas.filter(
            (g) =>
              g.portariasEsgotadasRateio.has(chavePortNat) &&
              g.dataIso < dataPagamento &&
              (g.usoPortariaNatureza.get(chavePortNat) || 0) > 0 &&
              !houveRecomposicaoEntre(pid, natureza, g.dataIso, dataPagamento)
          );

          if (rateiosAnteriores.length > 0) {
            const chaveDedupAnt = `ANT|${chavePortNat}`;
            if (!chavesEmitidas.has(chaveDedupAnt)) {
              chavesEmitidas.add(chaveDedupAnt);
              conflitos.push({
                key: chaveDedupAnt,
                tipo: "PORTARIA_JA_RATEADA_ANTES",
                idxParcela: idx,
                fonteKey: fKey,
                portariaId: pid,
                nomeFonte: opt.nome_curto || opt.label,
                numeroPortaria: opt.numero_portaria || String(pid),
                natureza,
                naturezaLabel: ehCap ? "Capital" : "Custeio",
                comprasConflitantes: rateiosAnteriores.map((g) => ({
                  despesa_id: g.despesa_id,
                  compra: g.compra,
                  exercicio: g.exercicio,
                  trimestre: g.trimestre,
                  data_pagamento: g.dataIso,
                  fornecedor: g.fornecedor,
                  valor: (g.usoPortariaNatureza.get(chavePortNat) || 0) / 100,
                })),
              });
            }
          }
        }
      });

      return conflitos;
    },
    [
      parcelas,
      dataTemValorValido,
      dataPagamento,
      opcoesFonte,
      comprasOutrasIndexadas,
      rpsPortariasValidas,
      exercicio,
      trimestre,
    ]
  );

  const conflitosCronologicosForm = useMemo(
    () => avaliarConflitosCronologicosPortaria(parcelas, { forcarModoRateio: false }),
    [avaliarConflitosCronologicosPortaria, parcelas]
  );

  const conflitosNoModalRateio = useMemo(() => {
    if (!modalRateioSaldo?.aberto || !resumoCascataModal) return [];
    const ehCap = modalRateioSaldo.natureza === "CAPITAL";
    const simuladas = [
      {
        fonteKey: resumoCascataModal.fonte1.fonteKey,
        custeioStr: ehCap
          ? ""
          : numberToMoedaInput(
              Math.max(
                resumoCascataModal.fonte1.abatidoCents,
                resumoCascataModal.valorTotalCents
              ) / 100
            ),
        capitalStr: ehCap
          ? numberToMoedaInput(
              Math.max(
                resumoCascataModal.fonte1.abatidoCents,
                resumoCascataModal.valorTotalCents
              ) / 100
            )
          : "",
      },
      ...resumoCascataModal.camposComplementares
        .filter((c) => c.keySelecionada && c.abatidoCents > 0)
        .map((c) => ({
          fonteKey: c.keySelecionada,
          custeioStr: ehCap ? "" : numberToMoedaInput(c.abatidoCents / 100),
          capitalStr: ehCap ? numberToMoedaInput(c.abatidoCents / 100) : "",
        })),
    ];
    return avaliarConflitosCronologicosPortaria(simuladas, { forcarModoRateio: true });
  }, [modalRateioSaldo, resumoCascataModal, avaliarConflitosCronologicosPortaria]);

  const competenciaDataAtual = useMemo(
    () => extrairCompetenciaDeDataIso(dataPagamento),
    [dataPagamento]
  );
  const dataDivergeTrimestre = Boolean(
    competenciaDataAtual &&
      competenciaDataAtual.ano >= ANO_MARCO_ZERO &&
      (competenciaDataAtual.ano !== Number(exercicio) ||
        competenciaDataAtual.trimestre !== Number(trimestre))
  );

  // Após o usuário confirmar alocação automática para outro trimestre ao salvar,
  // conclui o salvamento assim que o trimestre/exercício de destino estiver hidratado
  useEffect(() => {
    if (!aberto || !salvarPendentePosMudancaTri) return;
    const anoCarregadoEfetivo = Number(exercicioCarregado || exercicio);
    if (
      Number(exercicio) === salvarPendentePosMudancaTri.ano &&
      anoCarregadoEfetivo === salvarPendentePosMudancaTri.ano &&
      Number(trimestre) === salvarPendentePosMudancaTri.trimestre
    ) {
      setSalvarPendentePosMudancaTri(null);
      executarPersistenciaDespesa();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    aberto,
    salvarPendentePosMudancaTri,
    exercicio,
    exercicioCarregado,
    trimestre,
    opcoesFonte,
  ]);

  // Se os 3 arquivos foram extraídos e o valor estourou o saldo da portaria do carimbo,
  // abre automaticamente o Modal Prêmium de Rateio assim que o trimestre estiver confirmado
  useEffect(() => {
    if (!aberto || !checarEstouroPosExtracao || modalDivergenciaTri?.aberto) {
      return;
    }
    // Conflito cronológico tem precedência: resolve a portaria antes de checar saldo
    if (conflitosCredito.length > 0 || modalConflitoCredito?.aberto) {
      return;
    }
    setChecarEstouroPosExtracao(false);
    if (analiseSaldosParcelas.temEstouro) {
      const novoModal = montarEstadoModalRateio(analiseSaldosParcelas);
      if (novoModal) setModalRateioSaldo(novoModal);
    }
  }, [
    aberto,
    checarEstouroPosExtracao,
    modalDivergenciaTri,
    analiseSaldosParcelas,
    conflitosCredito.length,
    modalConflitoCredito,
  ]);

  // Disparo automático quando o usuário completa os 3 cards num novo lançamento
  // OU quando substitui/anexa uma nova Nota Fiscal no modo Editar (atualiza leitura do carimbo sem sobrescrever campos)
  useEffect(() => {
    if (!aberto || analisando) return;
    if (sessaoRecemInicializadaRef.current) {
      sessaoRecemInicializadaRef.current = false;
      return;
    }
    if (despesaEdicao) {
      if (nfFiles.length > 0) {
        const sigEdit = assinaturaArquivos(osFiles, nfFiles, cpFiles);
        if (sigEdit !== ultimaAssinaturaAnalisadaRef.current) {
          ultimaAssinaturaAnalisadaRef.current = sigEdit;
          executarAnaliseArquivos(osFiles, nfFiles, cpFiles, {
            preservarCamposFormulario: true,
          });
        }
      }
      return;
    }
    if (osFiles.length > 0 && nfFiles.length > 0 && cpFiles.length > 0) {
      const sig = assinaturaArquivos(osFiles, nfFiles, cpFiles);
      if (sig !== ultimaAssinaturaAnalisadaRef.current) {
        ultimaAssinaturaAnalisadaRef.current = sig;
        executarAnaliseArquivos(osFiles, nfFiles, cpFiles);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [osFiles, nfFiles, cpFiles, aberto, despesaEdicao]);

  if (!aberto) return null;

  function exibirMensagemPremium({
    tipo = "ALERTA",
    titulo = "Atenção Contábil PDAF",
    mensagem = "",
  }) {
    setModalMensagemPremium({
      aberto: true,
      modo: "MENSAGEM",
      tipo,
      titulo,
      mensagem,
    });
  }

  function exibirConfirmacaoPremium({
    titulo = "Confirmar Ação",
    mensagem = "",
    textoConfirmar = "Confirmar",
    onConfirmar = null,
  }) {
    setModalMensagemPremium({
      aberto: true,
      modo: "CONFIRMACAO",
      tipo: "ALERTA",
      titulo,
      mensagem,
      textoConfirmar,
      onConfirmar,
    });
  }

  function abrirModalRateioInsuficiente(
    idxPreferido = null,
    naturezaPreferida = null
  ) {
    const estado = montarEstadoModalRateio(
      analiseSaldosParcelas,
      idxPreferido,
      naturezaPreferida
    );
    if (estado) {
      setModalRateioSaldo(estado);
      return true;
    }
    return false;
  }

  function selecionarFonteNoModalRateio(slotIdx, novaKey) {
    setModalRateioSaldo((prev) => {
      if (!prev) return prev;
      const anteriores = (prev.selecoesComplementares || []).slice(0, slotIdx);
      return {
        ...prev,
        selecoesComplementares: novaKey
          ? [...anteriores, novaKey]
          : [...anteriores, ""],
      };
    });
  }

  function abrirMiniModalDivergencia(
    dataIso,
    anoRef = exercicio,
    triRef = trimestre,
    opcoesExtras = {}
  ) {
    const comp = extrairCompetenciaDeDataIso(dataIso);
    if (!comp) return;
    const jaCorreto =
      comp.ano === Number(anoRef) && comp.trimestre === Number(triRef);
    if (jaCorreto && !opcoesExtras.exibirSeJaCorreto) return;

    const mesmoAno = comp.ano === Number(anoRef);
    const triDestinoObj = mesmoAno ? todosTrimestres?.[comp.trimestre] : null;
    const bloqueadoDestino =
      opcoesExtras.bloqueadoDestino !== undefined
        ? Boolean(opcoesExtras.bloqueadoDestino)
        : Boolean(triDestinoObj?.bloqueado_edicao);
    const abaixoMarcoZero = comp.ano < ANO_MARCO_ZERO;

    setModalDivergenciaTri({
      aberto: true,
      modo: jaCorreto ? "JA_CORRETO" : "DIVERGENTE",
      origemIdentificacao: opcoesExtras.origemIdentificacao || "DOSSIE_DOCUMENTAL",
      salvarAoConfirmar: Boolean(opcoesExtras.salvarAoConfirmar),
      dataIso,
      dataBR: formatDataBR(dataIso),
      anoAtual: Number(anoRef),
      triAtual: Number(triRef),
      anoIdentificado: comp.ano,
      triIdentificado: comp.trimestre,
      bloqueadoDestino,
      statusDestino:
        opcoesExtras.statusDestino || triDestinoObj?.status || null,
      abaixoMarcoZero,
    });
  }

  async function handleReverTrimestre() {
    if (!despesaEdicao?.id) return;
    setVerificandoTrimestre(true);
    try {
      // Se o usuário selecionou arquivos novos ainda não salvos nos cards, analisa-os primeiro
      if (osFiles.length + nfFiles.length + cpFiles.length > 0) {
        const fd = new FormData();
        fd.append("exercicio", String(exercicio));
        fd.append("trimestre", String(trimestre));
        osFiles.forEach((f) => fd.append("os_files", f));
        nfFiles.forEach((f) => fd.append("nf_files", f));
        cpFiles.forEach((f) => fd.append("cp_files", f));

        const { data } = await api.post(
          "/api/financeiro/pdaf/despesas/analisar-arquivos",
          fd,
          { timeout: 90000 }
        );
        const dtLida =
          data?.campos_sugeridos?.data_pagamento || dataPagamento;
        if (dtLida) {
          setDataPagamento(dtLida);
          abrirMiniModalDivergencia(dtLida, exercicio, trimestre, {
            exibirSeJaCorreto: true,
            origemIdentificacao: "DOSSIE_DOCUMENTAL",
          });
        }
        return;
      }

      // Fluxo padrão: relê automaticamente o dossiê salvo no servidor (OS / NF / CP)
      const { data } = await api.post(
        `/api/financeiro/pdaf/despesas/${despesaEdicao.id}/rever-trimestre`,
        {
          data_pagamento_atual: dataPagamento,
          exercicio_atual: exercicio,
          trimestre_atual: trimestre,
        },
        { timeout: 90000 }
      );

      const dtIdentificada =
        data?.data_pagamento_identificada || dataPagamento;
      if (dtIdentificada) {
        setDataPagamento(dtIdentificada);
      }

      abrirMiniModalDivergencia(
        dtIdentificada,
        data?.atual?.exercicio || exercicio,
        data?.atual?.trimestre || trimestre,
        {
          exibirSeJaCorreto: true,
          bloqueadoDestino: data?.bloqueado_destino,
          statusDestino: data?.status_destino,
          origemIdentificacao: data?.origem_identificacao || "DOSSIE_DOCUMENTAL",
        }
      );
    } catch (err) {
      exibirMensagemPremium({
        tipo: "ERRO",
        titulo: "Verificação Automática Indisponível",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível verificar automaticamente o trimestre deste lançamento.",
      });
    } finally {
      setVerificandoTrimestre(false);
    }
  }

  async function handleConfirmarMudancaTrimestre() {
    if (!modalDivergenciaTri) return;
    const {
      anoIdentificado,
      triIdentificado,
      dataBR,
      dataIso,
      salvarAoConfirmar,
    } = modalDivergenciaTri;

    // Se veio do clique em Salvar/Confirmar com data de outro trimestre, muda para o trimestre
    // real da data, hidrata as portarias/saldos de destino e conclui o salvamento automaticamente!
    if (salvarAoConfirmar) {
      if (onMudarTrimestreExercicio) {
        onMudarTrimestreExercicio(anoIdentificado, triIdentificado);
      }
      setDestacarCampoData(false);
      setModalDivergenciaTri(null);
      setSalvarPendentePosMudancaTri({
        ano: anoIdentificado,
        trimestre: triIdentificado,
      });
      return;
    }

    // Caso 1: Modo Edição (botão Rever Trimestre) -> Persiste imediatamente a correção de trimestre no banco e muda a tela!
    if (despesaEdicao?.id) {
      const p0 = parcelas[0] || {};
      const vc = parseMoedaInput(p0.custeioStr);
      const vk = parseMoedaInput(p0.capitalStr);
      let fonteRecurso = "ORDINARIO";
      let portariaId = null;

      if (p0.fonteKey === "RENDIMENTO") {
        fonteRecurso = "RENDIMENTO";
        portariaId = null;
      } else if (String(p0.fonteKey || "").startsWith("PORT_")) {
        portariaId = Number(String(p0.fonteKey).replace("PORT_", ""));
        const opt = opcoesFonte.find((o) => o.portaria_id === portariaId);
        fonteRecurso = opt?.fonte_recurso || despesaEdicao.fonte_recurso || "ORDINARIO";
      } else {
        fonteRecurso = despesaEdicao.fonte_recurso || "ORDINARIO";
        portariaId = despesaEdicao.portaria_id || null;
      }

      const bodyFinal = {
        exercicio: anoIdentificado,
        trimestre: triIdentificado,
        compra: (compra || despesaEdicao.compra || "").trim(),
        data_pagamento: dataIso || dataPagamento || despesaEdicao.data_pagamento,
        documento_fiscal: documentoFiscal.trim() || null,
        ordem_servico_orcamentos: ordemServicoOrcamentos.trim() || null,
        fornecedor: (fornecedor || despesaEdicao.fornecedor || "").trim(),
        cnpj_cpf: cnpjCpf.trim() || null,
        descricao_geral: (descricaoGeral || despesaEdicao.descricao_geral || "").trim(),
        processo_incorporacao: processoIncorporacao.trim() || null,
        fonte_recurso: fonteRecurso,
        portaria_id: portariaId,
        valor_custeio: vc > 0 || vk > 0 ? vc : Number(despesaEdicao.valor_custeio || 0),
        valor_capital: vc > 0 || vk > 0 ? vk : Number(despesaEdicao.valor_capital || 0),
      };

      setAplicandoCorrecaoTri(true);
      try {
        if (osFiles.length + nfFiles.length + cpFiles.length > 0) {
          const fd = new FormData();
          fd.append("payload_json", JSON.stringify(bodyFinal));
          osFiles.forEach((f) => fd.append("os_files", f));
          nfFiles.forEach((f) => fd.append("nf_files", f));
          cpFiles.forEach((f) => fd.append("cp_files", f));
          await api.put(
            `/api/financeiro/pdaf/despesas/${despesaEdicao.id}`,
            fd,
            { timeout: 90000 }
          );
        } else {
          await api.put(
            `/api/financeiro/pdaf/despesas/${despesaEdicao.id}`,
            bodyFinal
          );
        }

        if (onMudarTrimestreExercicio) {
          onMudarTrimestreExercicio(anoIdentificado, triIdentificado);
        }
        if (onSalvo) {
          await onSalvo(anoIdentificado);
        }

        setModalDivergenciaTri(null);
        onFechar();
        return;
      } catch (err) {
        // Caso exija escolher outra portaria ou ratear no trimestre de destino, muda a tela e mantém aberto
        if (onMudarTrimestreExercicio) {
          onMudarTrimestreExercicio(anoIdentificado, triIdentificado);
        }
        setModalDivergenciaTri(null);
        setChecarEstouroPosExtracao(true);
        if (err?.response?.status !== 422) {
          exibirMensagemPremium({
            tipo: "ALERTA",
            titulo: "Confirme a Portaria no Trimestre de Destino",
            mensagem:
              err?.response?.data?.message ||
              "Ajuste a Portaria/Fonte para o novo trimestre e clique em Salvar Alterações para concluir.",
          });
        }
        return;
      } finally {
        setAplicandoCorrecaoTri(false);
      }
    }

    // Caso 2: Novo Lançamento -> Muda o trimestre ativo em memória mantendo dossiê e campos preenchidos
    if (onMudarTrimestreExercicio) {
      onMudarTrimestreExercicio(anoIdentificado, triIdentificado);
    }

    setResultadoExtracao((prev) => {
      if (!prev?.conciliacao?.itens) return prev;
      const novosItens = prev.conciliacao.itens.map((it) =>
        it.codigo === "DATA_FORA_DO_TRIMESTRE"
          ? {
              nivel: "OK",
              codigo: "TRIMESTRE_AJUSTADO_CONFIRMADO",
              titulo: `Competência Confirmada (${triIdentificado}º Tri/${anoIdentificado})`,
              detalhe: `Lançamento transferido automaticamente para o ${triIdentificado}º Trimestre/${anoIdentificado} conforme comprovante (${dataBR}).`,
            }
          : it
      );
      return {
        ...prev,
        conciliacao: {
          ...prev.conciliacao,
          itens: novosItens,
        },
      };
    });

    setDestacarCampoData(false);
    setModalDivergenciaTri(null);
  }

  function handleManterTrimestreAtual() {
    setModalDivergenciaTri(null);
    setDestacarCampoData(true);
    setTimeout(() => {
      inputDataPagtoRef.current?.focus();
    }, 80);
  }

  async function adicionarArquivosCard(tipo, fileList) {
    const novos = Array.from(fileList || []);
    if (novos.length === 0) return;

    const setter =
      tipo === "OS"
        ? setOsFiles
        : tipo === "NF"
        ? setNfFiles
        : setCpFiles;

    const fieldMultipart =
      tipo === "OS"
        ? "os_files"
        : tipo === "NF"
        ? "nf_files"
        : "cp_files";

    // Checagem instantânea anti-duplicidade antes de permitir o arquivo no card
    setVerificandoCardDup(tipo);
    try {
      const fd = new FormData();
      if (despesaEdicao?.id) {
        fd.append("ignorar_despesa_id", String(despesaEdicao.id));
      }
      novos.forEach((f) => fd.append(fieldMultipart, f));

      const { data } = await api.post(
        "/api/financeiro/pdaf/documentos/verificar-duplicidade",
        fd,
        { timeout: 30000 }
      );

      if (data?.tem_duplicidade && Array.isArray(data.duplicidades) && data.duplicidades.length > 0) {
        const nomesBloqueados = new Set(
          data.duplicidades.map((d) => String(d.nome_arquivo || "").trim())
        );
        const aprovados = novos.filter(
          (f) => !nomesBloqueados.has(String(f.name || "").trim())
        );

        if (aprovados.length > 0) {
          setter((prev) => {
            const mapa = new Map(prev.map((f) => [`${f.name}:${f.size}`, f]));
            for (const f of aprovados) {
              mapa.set(`${f.name}:${f.size}`, f);
            }
            return Array.from(mapa.values()).slice(0, 6);
          });
        }

        setModalDuplicidade({
          aberto: true,
          conflitos: data.duplicidades,
          cardOrigem: tipo,
        });
        return;
      }
    } catch {
      // Caso haja oscilação momentânea de rede, a trava do analisar-arquivos e do POST/PUT garante a proteção
    } finally {
      setVerificandoCardDup(null);
    }

    setter((prev) => {
      const mapa = new Map(prev.map((f) => [`${f.name}:${f.size}`, f]));
      for (const f of novos) {
        mapa.set(`${f.name}:${f.size}`, f);
      }
      return Array.from(mapa.values()).slice(0, 6);
    });
  }

  function removerArquivoNovo(tipo, idx) {
    const setter =
      tipo === "OS"
        ? setOsFiles
        : tipo === "NF"
        ? setNfFiles
        : setCpFiles;
    setter((prev) => {
      const filtrados = prev.filter((_, i) => i !== idx);
      if (despesaEdicao && tipo === "NF" && filtrados.length === 0) {
        ultimaAssinaturaAnalisadaRef.current = "";
        setResultadoExtracao(hidratarResultadoExtracaoDeDocsSalvos(docsSalvos));
      }
      return filtrados;
    });
  }

  function handleRemoverDocSalvo(doc) {
    exibirConfirmacaoPremium({
      titulo: "Remover Anexo do Dossiê",
      mensagem: `Confirma a remoção do arquivo "${doc.nome_original}" deste lançamento?`,
      textoConfirmar: "Remover Anexo",
      onConfirmar: async () => {
        try {
          await api.delete(`/api/financeiro/pdaf/documentos/${doc.id}`);
          setDocsSalvos((prev) => {
            const restantes = prev.filter((d) => d.id !== doc.id);
            if (nfFiles.length === 0) {
              setResultadoExtracao(
                hidratarResultadoExtracaoDeDocsSalvos(restantes)
              );
            }
            return restantes;
          });
          if (onSalvo) await onSalvo();
        } catch (err) {
          exibirMensagemPremium({
            tipo: "ERRO",
            titulo: "Erro ao Remover Anexo",
            mensagem:
              err?.response?.data?.message ||
              "Não foi possível remover o documento anexado.",
          });
        }
      },
    });
  }

  async function handleAbrirDocSalvo(doc) {
    try {
      await abrirDocumentoDossiePdaf(api, doc.id);
    } catch (err) {
      exibirMensagemPremium({
        tipo: "ERRO",
        titulo: "Erro ao Abrir Documento",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível abrir o documento selecionado.",
      });
    }
  }

  async function executarAnaliseArquivos(
    listaOs = osFiles,
    listaNf = nfFiles,
    listaCp = cpFiles,
    { preservarCamposFormulario = false } = {}
  ) {
    if (listaOs.length + listaNf.length + listaCp.length === 0) {
      exibirMensagemPremium({
        tipo: "ALERTA",
        titulo: "Selecione os Arquivos do Dossiê",
        mensagem:
          "Importe ao menos um arquivo (Ordem de Serviço, Nota Fiscal ou Comprovante) nos cards acima para extrair os dados automaticamente.",
      });
      return;
    }

    setAnalisando(true);
    try {
      const fd = new FormData();
      fd.append("exercicio", String(exercicio));
      fd.append("trimestre", String(trimestre));
      if (despesaEdicao?.id) {
        fd.append("ignorar_despesa_id", String(despesaEdicao.id));
      }
      listaOs.forEach((f) => fd.append("os_files", f));
      listaNf.forEach((f) => fd.append("nf_files", f));
      listaCp.forEach((f) => fd.append("cp_files", f));

      const { data } = await api.post(
        "/api/financeiro/pdaf/despesas/analisar-arquivos",
        fd,
        { timeout: 90000 }
      );

      // Se a leitura óptica identificou documento já lançado em outra compra (ex.: scan novo da mesma NF/OS),
      // remove imediatamente os arquivos conflitantes dos cards e abre o Modal Prêmium!
      if (
        data?.tem_duplicidade &&
        Array.isArray(data.duplicidades_detectadas) &&
        data.duplicidades_detectadas.length > 0
      ) {
        const tiposConflito = new Set(
          data.duplicidades_detectadas.map((c) => c.tipo_doc)
        );
        if (tiposConflito.has("OS_ORCAMENTOS")) setOsFiles([]);
        if (tiposConflito.has("NOTA_FISCAL")) setNfFiles([]);
        if (tiposConflito.has("COMPROVANTE")) setCpFiles([]);

        setModalDuplicidade({
          aberto: true,
          conflitos: data.duplicidades_detectadas,
          cardOrigem: tiposConflito.has("NOTA_FISCAL")
            ? "NF"
            : tiposConflito.has("OS_ORCAMENTOS")
            ? "OS"
            : "CP",
        });
        return;
      }

      setResultadoExtracao(data);
      if (preservarCamposFormulario) {
        return;
      }
      const s = data?.campos_sugeridos || {};

      if (s.data_pagamento) setDataPagamento(s.data_pagamento);
      if (s.documento_fiscal) setDocumentoFiscal(s.documento_fiscal);
      if (s.ordem_servico_orcamentos) {
        setOrdemServicoOrcamentos(s.ordem_servico_orcamentos);
      }
      if (s.fornecedor) setFornecedor(s.fornecedor);
      if (s.cnpj_cpf) setCnpjCpf(maskCpfCnpj(s.cnpj_cpf));
      if (s.descricao_geral) setDescricaoGeral(s.descricao_geral);

      // Seleciona automaticamente a Portaria lida no carimbo se ela existir nas opções do trimestre
      const chavePortariaCarimbo = encontrarOpcaoPortariaPorCarimbo(
        data?.carimbo_nf?.portaria_lida,
        s.portaria_id,
        opcoesFonte
      );

      setParcelas((prev) => {
        if (prev.length <= 1) {
          const atualKey = prev[0]?.fonteKey || "";
          return [
            {
              fonteKey: chavePortariaCarimbo || atualKey,
              custeioStr:
                Number(s.valor_custeio || 0) > 0
                  ? numberToMoedaInput(s.valor_custeio)
                  : "",
              capitalStr:
                Number(s.valor_capital || 0) > 0
                  ? numberToMoedaInput(s.valor_capital)
                  : "",
            },
          ];
        }
        const primeiraVazia =
          !parseMoedaInput(prev[0]?.custeioStr) &&
          !parseMoedaInput(prev[0]?.capitalStr);
        if (!primeiraVazia) return prev;
        const copia = [...prev];
        copia[0] = {
          ...copia[0],
          fonteKey: chavePortariaCarimbo || copia[0].fonteKey,
          custeioStr:
            Number(s.valor_custeio || 0) > 0
              ? numberToMoedaInput(s.valor_custeio)
              : "",
          capitalStr:
            Number(s.valor_capital || 0) > 0
              ? numberToMoedaInput(s.valor_capital)
              : "",
        };
        return copia;
      });

      // Verifica divergência de trimestre/exercício e aciona o Mini-Modal Prêmium;
      // assim que a competência estiver definida, verifica automaticamente estouro de saldo!
      setChecarEstouroPosExtracao(true);
      const comp = extrairCompetenciaDeDataIso(s.data_pagamento);
      if (
        comp &&
        (comp.ano !== Number(exercicio) || comp.trimestre !== Number(trimestre))
      ) {
        abrirMiniModalDivergencia(s.data_pagamento, exercicio, trimestre);
      }
    } catch (err) {
      exibirMensagemPremium({
        tipo: "ALERTA",
        titulo: "Extração Automática Indisponível",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível extrair os dados automaticamente dos arquivos enviados. Você pode preencher os campos manualmente abaixo.",
      });
    } finally {
      setAnalisando(false);
    }
  }

  function atualizarParcela(idx, campo, valor) {
    setParcelas((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [campo]: valor } : item))
    );
  }

  function adicionarParcelaRateio() {
    const usadas = new Set(parcelas.map((p) => p.fonteKey));
    const elegivelNaoUsada = opcoesFonteElegiveis.find((o) => !usadas.has(o.key));
    setParcelas((prev) => [
      ...prev,
      { fonteKey: elegivelNaoUsada?.key || "", custeioStr: "", capitalStr: "" },
    ]);
  }

  function removerParcelaRateio(idx) {
    if (parcelas.length <= 1) return;
    setParcelas((prev) => prev.filter((_, i) => i !== idx));
  }

  // Constrói a nova lista de parcelas aplicando o rateio em cascata definido no Modal Prêmium
  function construirParcelasPosRateioModal() {
    if (!modalRateioSaldo || !resumoCascataModal?.coberturaCompleta) {
      return null;
    }
    const { idxLinhaOrigem, natureza } = modalRateioSaldo;
    const ehCap = natureza === "CAPITAL";
    const campoAlvo = ehCap ? "capitalStr" : "custeioStr";
    const campoOutro = ehCap ? "custeioStr" : "capitalStr";

    const novaLista = parcelas.map((p) => ({ ...p }));
    if (!novaLista[idxLinhaOrigem]) return null;

    const abatido1Cents = resumoCascataModal.fonte1.abatidoCents;
    const outroValor1Cents = Math.round(
      parseMoedaInput(novaLista[idxLinhaOrigem][campoOutro]) * 100
    );

    const complementaresValidas = resumoCascataModal.camposComplementares.filter(
      (c) => c.keySelecionada && c.abatidoCents > 0
    );

    // 1) Atualiza (ou substitui se 0,00 total) a 1ª portaria selecionada pelo usuário
    let posInsercao = idxLinhaOrigem + 1;
    if (abatido1Cents === 0 && outroValor1Cents === 0) {
      novaLista.splice(idxLinhaOrigem, 1);
      posInsercao = idxLinhaOrigem;
    } else {
      novaLista[idxLinhaOrigem][campoAlvo] =
        abatido1Cents > 0 ? numberToMoedaInput(abatido1Cents / 100) : "";
    }

    // 2) Aplica cada portaria complementar (2ª, 3ª, Nª...) em ordem exata de cascata
    for (const comp of complementaresValidas) {
      const idxExist = novaLista.findIndex(
        (p) => p.fonteKey === comp.keySelecionada
      );
      if (idxExist >= 0) {
        const atualCents = Math.round(
          parseMoedaInput(novaLista[idxExist][campoAlvo]) * 100
        );
        novaLista[idxExist][campoAlvo] = numberToMoedaInput(
          (atualCents + comp.abatidoCents) / 100
        );
      } else {
        novaLista.splice(posInsercao, 0, {
          fonteKey: comp.keySelecionada,
          custeioStr: ehCap ? "" : numberToMoedaInput(comp.abatidoCents / 100),
          capitalStr: ehCap ? numberToMoedaInput(comp.abatidoCents / 100) : "",
        });
        posInsercao += 1;
      }
    }

    return novaLista;
  }

  const somaCusteio = parcelas.reduce(
    (acc, p) => acc + parseMoedaInput(p.custeioStr),
    0
  );
  const somaCapital = parcelas.reduce(
    (acc, p) => acc + parseMoedaInput(p.capitalStr),
    0
  );
  const totalNota = somaCusteio + somaCapital;
  const totalNovosArquivos = osFiles.length + nfFiles.length + cpFiles.length;

  async function executarPersistenciaDespesa(
    listaParcelasAlvo = parcelas,
    { ignorarConflitoCronoRateio = false } = {}
  ) {
    const compData = extrairCompetenciaDeDataIso(dataPagamento);
    if (!compData) {
      setDestacarCampoData(true);
      exibirMensagemPremium({
        tipo: "ALERTA",
        titulo: "Data de Pagamento Inválida",
        mensagem:
          "Informe uma Data de Pagamento válida no calendário antes de confirmar o lançamento.",
      });
      return false;
    }
    if (compData.ano < ANO_MARCO_ZERO) {
      setDestacarCampoData(true);
      exibirMensagemPremium({
        tipo: "ALERTA",
        titulo: `Data Anterior ao Marco Zero (${ANO_MARCO_ZERO})`,
        mensagem: `A data informada (${formatDataBR(
          dataPagamento
        )}) pertence ao exercício ${
          compData.ano
        }, anterior ao Marco Zero do PDAF (${ANO_MARCO_ZERO}). Corrija o campo Data Pagto.`,
      });
      return false;
    }

    // Gerenciamento automático de competência: impede gravar despesa em trimestre/ano divergente da data!
    if (
      compData.ano !== Number(exercicio) ||
      compData.trimestre !== Number(trimestre)
    ) {
      abrirMiniModalDivergencia(dataPagamento, exercicio, trimestre, {
        origemIdentificacao: "DIGITACAO_MANUAL",
        salvarAoConfirmar: true,
      });
      return false;
    }

    // Toda parcela precisa de uma Portaria/Fonte escolhida entre as elegíveis
    if (listaParcelasAlvo.some((p) => !p.fonteKey)) {
      exibirMensagemPremium({
        tipo: "ALERTA",
        titulo:
          opcoesFonteElegiveis.length === 0
            ? "Nenhuma Portaria Creditada até esta Data"
            : "Selecione a Portaria / Fonte Pagadora",
        mensagem:
          opcoesFonteElegiveis.length === 0
            ? `Não há Portaria, Emenda ou Rendimento com crédito em conta até ${formatDataBR(
                dataPagamento
              )} e saldo disponível. Confira a Data de Pagamento ou a Data do Crédito na Conta das portarias.`
            : "Escolha a Portaria / Fonte Pagadora de cada parcela do lançamento antes de confirmar.",
      });
      return false;
    }

    // Bloqueio cronológico: nenhuma parcela pode usar portaria creditada após a Data Pagto
    const mapaOpcoesCrono = new Map(opcoesFonte.map((o) => [o.key, o]));
    const idxConflitoAlvo = listaParcelasAlvo.findIndex((p) => {
      const opt = mapaOpcoesCrono.get(p.fonteKey);
      return Boolean(
        opt?.data_credito_efetiva && opt.data_credito_efetiva > dataPagamento
      );
    });
    if (idxConflitoAlvo >= 0) {
      setModalRateioSaldo(null);
      setModalConflitoCredito({
        aberto: true,
        idxParcela: idxConflitoAlvo,
        selecaoKey: "",
      });
      return false;
    }

    const somaCustAlvo = listaParcelasAlvo.reduce(
      (acc, p) => acc + parseMoedaInput(p.custeioStr),
      0
    );
    const somaCapAlvo = listaParcelasAlvo.reduce(
      (acc, p) => acc + parseMoedaInput(p.capitalStr),
      0
    );
    const totalAlvo = somaCustAlvo + somaCapAlvo;

    if (totalAlvo <= 0) {
      exibirMensagemPremium({
        tipo: "ALERTA",
        titulo: "Valor do Lançamento Obrigatório",
        mensagem:
          "Informe um valor maior que zero em Custeio e/ou Capital antes de confirmar o lançamento.",
      });
      return false;
    }

    // Bloqueia saldo negativo abrindo obrigatoriamente o Modal Prêmium de Rateio em Cascata!
    const analiseAlvo = avaliarSaldosParcelasLista(
      listaParcelasAlvo,
      opcoesFonte
    );
    if (analiseAlvo.temEstouro) {
      const novoModal = montarEstadoModalRateio(analiseAlvo);
      if (novoModal) {
        setModalRateioSaldo(novoModal);
      }
      return false;
    }

    if (!fornecedor.trim() || !descricaoGeral.trim()) {
      exibirMensagemPremium({
        tipo: "ALERTA",
        titulo: "Campos Obrigatórios Pendentes",
        mensagem:
          "Preencha os campos obrigatórios (Fornecedor e Descrição Geral da Compra) para concluir o salvamento.",
      });
      return false;
    }

    const rateiosMontados = [];
    for (const p of listaParcelasAlvo) {
      const vc = parseMoedaInput(p.custeioStr);
      const vk = parseMoedaInput(p.capitalStr);
      if (vc + vk <= 0) {
        exibirMensagemPremium({
          tipo: "ALERTA",
          titulo: "Parcela sem Valor Informado",
          mensagem:
            "Todas as portarias/fontes listadas no lançamento devem ter valor maior que zero. Preencha o valor ou remova a linha em branco.",
        });
        return false;
      }
      if (p.fonteKey === "RENDIMENTO") {
        rateiosMontados.push({
          fonte_recurso: "RENDIMENTO",
          portaria_id: null,
          valor_custeio: vc,
          valor_capital: vk,
        });
      } else if (String(p.fonteKey).startsWith("PORT_")) {
        const pid = Number(String(p.fonteKey).replace("PORT_", ""));
        const opt = opcoesFonte.find((o) => o.portaria_id === pid);
        rateiosMontados.push({
          fonte_recurso: opt?.fonte_recurso || "ORDINARIO",
          portaria_id: pid,
          valor_custeio: vc,
          valor_capital: vk,
        });
      }
    }

    // Alerta Prêmium de Incoerência Cronológica (ratear/zerar portaria com despesa posterior ou usar portaria já rateada antes)
    if (!ignorarConflitoCronoRateio) {
      const conflitosSalvar = avaliarConflitosCronologicosPortaria(
        listaParcelasAlvo,
        { forcarModoRateio: listaParcelasAlvo.length >= 2 }
      );
      if (conflitosSalvar.length > 0) {
        setModalConflitoCronoRateio({
          aberto: true,
          conflitos: conflitosSalvar,
          parcelasPendentes: listaParcelasAlvo.map((p) => ({ ...p })),
        });
        return false;
      }
    }

    setSalvando(true);
    try {
      const basePayload = {
        exercicio,
        trimestre: Number(trimestre),
        compra: compra.trim(),
        data_pagamento: dataPagamento,
        documento_fiscal: documentoFiscal.trim() || null,
        ordem_servico_orcamentos: ordemServicoOrcamentos.trim() || null,
        fornecedor: fornecedor.trim(),
        cnpj_cpf: cnpjCpf.trim() || null,
        descricao_geral: descricaoGeral.trim(),
        processo_incorporacao: processoIncorporacao.trim() || null,
        metadados_extracao: resultadoExtracao
          ? {
              carimbo_nf: resultadoExtracao.carimbo_nf || null,
              resumo_por_card: resultadoExtracao.resumo_por_card || null,
              conciliacao: resultadoExtracao.conciliacao || null,
              modelo_ia: resultadoExtracao.modelo_ia || null,
              hidratado_do_dossie_salvo: Boolean(
                resultadoExtracao.hidratado_do_dossie_salvo
              ),
            }
          : null,
      };

      if (despesaEdicao?.id) {
        const unico = rateiosMontados[0];
        const bodyFinal = {
          ...basePayload,
          ...unico,
          rateios: rateiosMontados,
        };

        if (totalNovosArquivos > 0) {
          const fd = new FormData();
          fd.append("payload_json", JSON.stringify(bodyFinal));
          osFiles.forEach((f) => fd.append("os_files", f));
          nfFiles.forEach((f) => fd.append("nf_files", f));
          cpFiles.forEach((f) => fd.append("cp_files", f));
          await api.put(
            `/api/financeiro/pdaf/despesas/${despesaEdicao.id}`,
            fd,
            { timeout: 90000 }
          );
        } else {
          await api.put(
            `/api/financeiro/pdaf/despesas/${despesaEdicao.id}`,
            bodyFinal
          );
        }
      } else {
        const bodyFinal = { ...basePayload, rateios: rateiosMontados };

        if (totalNovosArquivos > 0) {
          const fd = new FormData();
          fd.append("payload_json", JSON.stringify(bodyFinal));
          osFiles.forEach((f) => fd.append("os_files", f));
          nfFiles.forEach((f) => fd.append("nf_files", f));
          cpFiles.forEach((f) => fd.append("cp_files", f));
          await api.post("/api/financeiro/pdaf/despesas", fd, {
            timeout: 90000,
          });
        } else {
          await api.post("/api/financeiro/pdaf/despesas", bodyFinal);
        }
      }

      setModalRateioSaldo(null);
      if (onSalvo) await onSalvo(compData.exercicio);
      onFechar();
      return true;
    } catch (err) {
      const respData = err?.response?.data;
      if (
        err?.response?.status === 409 &&
        respData?.code === "DOCUMENTO_DUPLICADO" &&
        Array.isArray(respData.duplicidades) &&
        respData.duplicidades.length > 0
      ) {
        const tiposConflito = new Set(
          respData.duplicidades.map((c) => c.tipo_doc)
        );
        if (tiposConflito.has("OS_ORCAMENTOS")) setOsFiles([]);
        if (tiposConflito.has("NOTA_FISCAL")) setNfFiles([]);
        if (tiposConflito.has("COMPROVANTE")) setCpFiles([]);

        setModalRateioSaldo(null);
        setModalDuplicidade({
          aberto: true,
          conflitos: respData.duplicidades,
          cardOrigem: null,
        });
      } else if (
        err?.response?.status === 422 &&
        respData?.code === "CREDITO_POSTERIOR_A_DESPESA"
      ) {
        const pidViolado = Number(respData?.violacao_credito?.portaria_id || 0);
        const idxLocal = listaParcelasAlvo.findIndex(
          (p) => p.fonteKey === `PORT_${pidViolado}`
        );
        setModalRateioSaldo(null);
        if (idxLocal >= 0) {
          setModalConflitoCredito({
            aberto: true,
            idxParcela: idxLocal,
            selecaoKey: "",
            dataCreditoServidor:
              respData?.violacao_credito?.data_credito_portaria || null,
          });
        } else {
          exibirMensagemPremium({
            tipo: "ERRO",
            titulo: "Bloqueio Contábil • Crédito Posterior à Despesa",
            mensagem: respData?.message || "A portaria selecionada ainda não estava creditada na data desta despesa.",
          });
        }
      } else if (
        err?.response?.status === 422 &&
        respData?.code === "SALDO_INSUFICIENTE_FONTE"
      ) {
        const abriu = abrirModalRateioInsuficiente();
        if (!abriu) {
          exibirMensagemPremium({
            tipo: "ERRO",
            titulo: "Saldo Insuficiente na Fonte Selecionada",
            mensagem:
              respData?.message ||
              "O valor informado excede o saldo disponível da portaria selecionada.",
          });
        }
      } else {
        exibirMensagemPremium({
          tipo: "ERRO",
          titulo: "Não Foi Possível Salvar o Lançamento",
          mensagem: respData?.message || "Erro ao salvar despesa.",
        });
      }
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function handleConfirmarRateioDoModal({ salvarDireto = false } = {}) {
    const novasParcelas = construirParcelasPosRateioModal();
    if (!novasParcelas) return;

    setParcelas(novasParcelas);

    // Verifica se ainda restou estouro em outra natureza/linha (ex.: Custeio resolvido, mas Capital também tinha estouro)
    const analiseRestante = avaliarSaldosParcelasLista(
      novasParcelas,
      opcoesFonte
    );
    if (analiseRestante.temEstouro) {
      const proximoModal = montarEstadoModalRateio(analiseRestante);
      setModalRateioSaldo(proximoModal);
      return;
    }

    setModalRateioSaldo(null);

    if (salvarDireto) {
      await executarPersistenciaDespesa(novasParcelas);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await executarPersistenciaDespesa(parcelas);
  }

  // ── Ações do Modal Prêmium de Bloqueio Cronológico ──
  function handleSubstituirPortariaConflito() {
    if (!modalConflitoCredito?.selecaoKey) return;
    const idx = modalConflitoCredito.idxParcela;
    const novaKey = modalConflitoCredito.selecaoKey;
    setParcelas((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, fonteKey: novaKey } : p))
    );
    setModalConflitoCredito(null);
    // Após a troca, verifica imediatamente se o valor cabe no saldo da nova portaria
    setChecarEstouroPosExtracao(true);
  }

  function handleCorrigirDataPorConflito() {
    setModalConflitoCredito(null);
    setDestacarCampoData(true);
    setTimeout(() => {
      inputDataPagtoRef.current?.focus();
    }, 80);
  }

  function renderCardUpload({
    codigoCurto,
    tipoBanco,
    numeroPasso,
    titulo,
    subtitulo,
    accept,
    inputRef,
    arquivosNovos,
    badgeExtra = null,
  }) {
    const salvosDoCard = docsSalvos.filter((d) => d.tipo_doc === tipoBanco);
    const temAlgum = salvosDoCard.length + arquivosNovos.length > 0;
    const isDragging = dragCardAtivo === codigoCurto;

    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragCardAtivo(codigoCurto);
        }}
        onDragLeave={() => setDragCardAtivo(null)}
        onDrop={(e) => {
          e.preventDefault();
          setDragCardAtivo(null);
          adicionarArquivosCard(codigoCurto, e.dataTransfer?.files);
        }}
        className={`rounded-xl border-2 p-3 transition flex flex-col justify-between ${
          isDragging
            ? "border-blue-500 bg-blue-50"
            : temAlgum
            ? "border-emerald-300 bg-emerald-50/40"
            : "border-dashed border-slate-300 bg-white hover:border-blue-400"
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-1.5">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-800">
                Card {numeroPasso}
              </span>
              <h4 className="text-xs font-extrabold text-slate-900 leading-tight">
                {titulo}
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">{subtitulo}</p>
            </div>
            {temAlgum && (
              <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
          </div>

          {badgeExtra && <div className="mt-1.5">{badgeExtra}</div>}

          {/* Lista de arquivos já salvos no servidor (modo edição) */}
          {salvosDoCard.length > 0 && (
            <div className="mt-2 space-y-1">
              {salvosDoCard.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-1 bg-white border border-emerald-200 rounded-lg px-2 py-1 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => handleAbrirDocSalvo(doc)}
                    className="flex items-center gap-1 text-emerald-900 hover:underline truncate font-semibold cursor-pointer"
                    title={`Abrir ${doc.nome_original}`}
                  >
                    <EyeIcon className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                    <span className="truncate">{doc.nome_original}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoverDocSalvo(doc)}
                    className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                    title="Excluir anexo salvo"
                  >
                    <XMarkIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Lista de novos arquivos selecionados localmente */}
          {arquivosNovos.length > 0 && (
            <div className="mt-2 space-y-1">
              {arquivosNovos.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between gap-1 bg-white border border-blue-200 rounded-lg px-2 py-1 text-[11px]"
                >
                  <div className="flex items-center gap-1 truncate text-slate-800 font-medium">
                    <DocumentTextIcon className="w-3.5 h-3.5 shrink-0 text-blue-600" />
                    <span className="truncate" title={f.name}>
                      {f.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removerArquivoNovo(codigoCurto, idx)}
                    className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                    title="Remover arquivo"
                  >
                    <XMarkIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-200/70">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={accept}
            onChange={(e) => {
              adicionarArquivosCard(codigoCurto, e.target.files);
              e.target.value = "";
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={verificandoCardDup === codigoCurto}
            onClick={() => inputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            <ArrowUpTrayIcon className="w-3.5 h-3.5" />
            {verificandoCardDup === codigoCurto
              ? "Verificando..."
              : temAlgum
              ? "Adicionar / Trocar"
              : "Importar Arquivo"}
          </button>
        </div>
      </div>
    );
  }

  const carimboInfo = resultadoExtracao?.carimbo_nf || null;
  const badgeCarimboNf = carimboInfo ? (
    carimboInfo.detectado ? (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
        🏷️ Carimbo:{" "}
        {carimboInfo.portaria_lida
          ? `Port. ${carimboInfo.portaria_lida}`
          : "Detectado"}
      </span>
    ) : (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
        ⚠️ Sem carimbo na NF
      </span>
    )
  ) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden relative">
        {/* Cabeçalho */}
        <div className="px-6 py-4 bg-blue-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <DocumentPlusIcon className="w-6 h-6 text-blue-200" />
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                {trimestre}º Trimestre / {exercicio}
              </span>
              <h2 className="text-lg font-bold">
                {despesaEdicao
                  ? "Editar Despesa & Dossiê UNIAG"
                  : "Registrar Despesa Realizada"}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1"
        >
          {/* ══════════════════════════════════════════════════════════════════
              BLOCO DE 3 CARDS DE UPLOAD + LEITURA AUTOMÁTICA DE DADOS E CARIMBO
             ══════════════════════════════════════════════════════════════════ */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <SparklesIcon className="w-4 h-4 text-blue-600" />
                  Dossiê Digital & Preenchimento Automático (Auditoria UNIAG)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Importe os 3 arquivos da compra para preencher os campos automaticamente e arquivar o dossiê para a Regional.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {despesaEdicao?.id && (
                  <button
                    type="button"
                    disabled={verificandoTrimestre || analisando}
                    onClick={handleReverTrimestre}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 shadow-sm disabled:opacity-50 transition cursor-pointer"
                    title="Verificar automaticamente nos documentos anexados se esta despesa está alocada no trimestre correto"
                  >
                    <CalendarDaysIcon className="w-4 h-4" />
                    {verificandoTrimestre
                      ? "Verificando Trimestre..."
                      : "Rever Trimestre"}
                  </button>
                )}

                {totalNovosArquivos > 0 && (
                  <button
                    type="button"
                    disabled={analisando || verificandoTrimestre}
                    onClick={() =>
                      executarAnaliseArquivos(osFiles, nfFiles, cpFiles)
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    {analisando
                      ? "Lendo Arquivos e Carimbo..."
                      : "Extrair Dados dos Arquivos"}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {renderCardUpload({
                codigoCurto: "OS",
                tipoBanco: "OS_ORCAMENTOS",
                numeroPasso: 1,
                titulo: "Ordem de Serviço / 3 Orçamentos",
                subtitulo: "PDF do portal EDUCADF ou cotações",
                accept: ".pdf,image/*",
                inputRef: inputOsRef,
                arquivosNovos: osFiles,
              })}

              {renderCardUpload({
                codigoCurto: "NF",
                tipoBanco: "NOTA_FISCAL",
                numeroPasso: 2,
                titulo: "Nota Fiscal (c/ Carimbo)",
                subtitulo: "NF-e / NFS-e (PDF, Scan ou XML)",
                accept: ".pdf,.xml,image/*",
                inputRef: inputNfRef,
                arquivosNovos: nfFiles,
                badgeExtra: badgeCarimboNf,
              })}

              {renderCardUpload({
                codigoCurto: "CP",
                tipoBanco: "COMPROVANTE",
                numeroPasso: 3,
                titulo: "Comprovante(s) de Pagamento",
                subtitulo: "Recibo Cartão BRB, PIX ou DAR",
                accept: ".pdf,image/*",
                inputRef: inputCpRef,
                arquivosNovos: cpFiles,
              })}
            </div>

            {analisando && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs font-semibold text-blue-900 flex items-center gap-2.5 animate-pulse">
                <SparklesIcon className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  Inspecionando OS, Nota Fiscal (incluindo leitura óptica do carimbo à caneta) e Comprovante de Pagamento...
                </span>
              </div>
            )}

            {/* Diagnóstico de Conciliação Cruzada OS × NF × CP */}
            {!analisando &&
              resultadoExtracao?.conciliacao?.itens?.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {resultadoExtracao.conciliacao.itens.map((item, idx) => {
                    const isErro = item.nivel === "ERRO";
                    const isOk = item.nivel === "OK";
                    const ehDivergenciaTri =
                      item.codigo === "DATA_FORA_DO_TRIMESTRE";
                    return (
                      <div
                        key={`${item.codigo}-${idx}`}
                        className={`rounded-xl px-3 py-2 text-xs border flex items-center justify-between gap-3 ${
                          isErro
                            ? "bg-rose-50 text-rose-900 border-rose-200"
                            : isOk
                            ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                            : "bg-amber-50 text-amber-900 border-amber-200"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {isOk ? (
                            <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <ExclamationTriangleIcon
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                isErro ? "text-rose-600" : "text-amber-600"
                              }`}
                            />
                          )}
                          <div>
                            <strong className="font-extrabold">
                              {item.titulo}:
                            </strong>{" "}
                            <span>{item.detalhe}</span>
                          </div>
                        </div>

                        {ehDivergenciaTri && dataPagamento && (
                          <button
                            type="button"
                            onClick={() =>
                              abrirMiniModalDivergencia(
                                dataPagamento,
                                exercicio,
                                trimestre
                              )
                            }
                            className="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition cursor-pointer"
                          >
                            Confirmar Trimestre
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
          </div>

          {/* Linha 1: Compra (Sequência Automática), Data, Doc Fiscal, OS / 3 Orçamentos */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Compra{" "}
                <span className="text-[10px] font-semibold text-slate-400">
                  (Auto)
                </span>
              </label>
              <input
                type="text"
                value={compraAutomatica}
                readOnly
                disabled
                tabIndex={-1}
                aria-readonly="true"
                title={`Sequência automática cronológica do ${trimestre}º Trimestre/${exercicio}`}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-extrabold text-center text-blue-950 select-none cursor-not-allowed"
              />
              {infoCompraCronologica.retroativa && (
                <div className="mt-1 text-[10px] font-semibold leading-tight text-amber-700">
                  Encaixada por data — as compras seguintes serão renumeradas.
                </div>
              )}
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Data Pagto *
              </label>
              <input
                ref={inputDataPagtoRef}
                type="date"
                value={dataPagamento}
                onChange={(e) => {
                  setDataPagamento(e.target.value);
                  setDestacarCampoData(false);
                }}
                required
                className={`w-full rounded-xl px-3 py-2 text-sm text-slate-900 transition ${
                  destacarCampoData || dataDivergeTrimestre
                    ? "border-2 border-amber-500 bg-amber-50/50 ring-2 ring-amber-200"
                    : "border border-slate-300"
                }`}
              />
              {dataDivergeTrimestre && (
                <button
                  type="button"
                  onClick={() =>
                    abrirMiniModalDivergencia(
                      dataPagamento,
                      exercicio,
                      trimestre,
                      { origemIdentificacao: "DIGITACAO_MANUAL" }
                    )
                  }
                  className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200 transition cursor-pointer"
                  title="Esta data pertence a outro trimestre. Clique para alocar automaticamente."
                >
                  ↪ {competenciaDataAtual.trimestre}º Tri/
                  {competenciaDataAtual.ano} (Alocar)
                </button>
              )}
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nº Doc. Fiscal
              </label>
              <input
                type="text"
                value={documentoFiscal}
                onChange={(e) => setDocumentoFiscal(e.target.value)}
                placeholder="Ex.: NF-e 171"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nº OS / 3 Orçamentos
              </label>
              <input
                type="text"
                value={ordemServicoOrcamentos}
                onChange={(e) => setOrdemServicoOrcamentos(e.target.value)}
                placeholder="Ex.: OS 102631 ou 3 Orçamentos"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          {/* Linha 2: Fornecedor + CNPJ/CPF */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-7">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Fornecedor *
              </label>
              <input
                type="text"
                value={fornecedor}
                onChange={(e) => setFornecedor(e.target.value)}
                placeholder="Razão social ou nome do fornecedor"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                CNPJ / CPF *
              </label>
              <input
                type="text"
                value={cnpjCpf}
                onChange={(e) => setCnpjCpf(maskCpfCnpj(e.target.value))}
                placeholder="00.000.000/0001-00"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
              />
            </div>
          </div>

          {/* Linha 3: Descrição + Processo Incorporação */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-7">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Descrição Geral da Compra *
              </label>
              <input
                type="text"
                value={descricaoGeral}
                onChange={(e) => setDescricaoGeral(e.target.value)}
                placeholder="Ex.: Aquisição de 03 cargas de gás GLP P45..."
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nº Processo Incorporação (Capital)
              </label>
              <input
                type="text"
                value={processoIncorporacao}
                onChange={(e) => setProcessoIncorporacao(e.target.value)}
                placeholder="Obrigatório p/ bens de Capital"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          {/* Alocação por Portaria / Rendimentos (Suporta Rateio Manual e Automático!) */}
          <div
            className={`rounded-2xl border p-4 space-y-3 transition ${
              temEstouroSaldo
                ? "border-rose-300 bg-rose-50/40"
                : "border-blue-200 bg-blue-50/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    temEstouroSaldo ? "text-rose-900" : "text-blue-900"
                  }`}
                >
                  Portaria / Fonte Pagadora
                </span>
                {resultadoExtracao?.campos_sugeridos?.valor_total > 0 &&
                  parcelas.length > 1 && (
                    <span className="text-[11px] font-bold text-blue-700 bg-white px-2 py-0.5 rounded-md border border-blue-200">
                      Total nos documentos:{" "}
                      {formatBRL(resultadoExtracao.campos_sugeridos.valor_total)}
                    </span>
                  )}
              </div>
              {dataTemValorValido && (
                <button
                  type="button"
                  onClick={adicionarParcelaRateio}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-white text-blue-800 border border-blue-300 hover:bg-blue-100 cursor-pointer"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  Ratear com outra Portaria / Fonte
                </button>
              )}
            </div>

            {opcoesFonte.length === 1 && opcoesFonte[0].key === "RENDIMENTO" && (
              <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                <ExclamationTriangleIcon className="w-4 h-4 shrink-0" />
                <span>
                  Nenhuma Portaria cadastrada neste trimestre ainda. Para pagar com PDAF Ordinário ou Emenda, cadastre primeiro na etapa{" "}
                  <strong>1. Portarias & Emendas</strong>.
                </span>
              </div>
            )}

            {!dataTemValorValido ? (
              /* Estado de espera: portarias só são liberadas após a Data de Pagamento */
              <div className="rounded-xl border-2 border-dashed border-blue-300 bg-white px-4 py-5 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                  <CalendarDaysIcon className="w-5 h-5 text-blue-700" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                    Informe primeiro a Data de Pagamento
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Preencha o campo <strong>Data Pagto</strong> acima — ou importe os
                    arquivos do dossiê — para que o sistema libere somente as Portarias
                    já <strong>creditadas em conta até a data da despesa</strong> e com{" "}
                    <strong>saldo disponível</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDestacarCampoData(true);
                      inputDataPagtoRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-extrabold text-white bg-blue-700 hover:bg-blue-800 shadow-sm transition cursor-pointer"
                  >
                    Ir para Data Pagto
                  </button>
                </div>
              </div>
            ) : (
            <div className="space-y-2.5">
              {opcoesFonteElegiveis.length === 0 && (
                <div className="flex items-start gap-2 text-xs text-rose-900 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5">
                  <ShieldExclamationIcon className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                  <span>
                    Nenhuma Portaria, Emenda ou Rendimento com{" "}
                    <strong>crédito em conta até {formatDataBR(dataPagamento)}</strong>{" "}
                    e saldo disponível. Confira a Data de Pagamento ou a Data do Crédito
                    na Conta cadastrada nas portarias.
                  </span>
                </div>
              )}
              {parcelas.map((parc, idx) => {
                const diagLinha = analiseSaldosParcelas.porLinha[idx] || null;
                const estourouCust =
                  (diagLinha?.excedenteCustCents || 0) > 0;
                const estourouCap =
                  (diagLinha?.excedenteCapCents || 0) > 0;
                const conflitoLinha =
                  conflitosCredito.find((c) => c.idx === idx) || null;
                // Mantém visível a fonte já vinculada (edição/OCR) mesmo se inelegível, marcada com ⛔
                const opcaoAtualForaLista =
                  parc.fonteKey &&
                  !opcoesFonteElegiveis.some((o) => o.key === parc.fonteKey)
                    ? opcoesFonte.find((o) => o.key === parc.fonteKey) || null
                    : null;

                return (
                  <div
                    key={idx}
                    className={`bg-white p-3 rounded-xl space-y-2.5 transition ${
                      diagLinha?.temEstouroLinha
                        ? "border-2 border-rose-400 shadow-sm"
                        : "border border-slate-200"
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-6">
                        <div className="flex items-center justify-between gap-1.5 mb-1">
                          <label className="block text-[11px] font-bold text-slate-600">
                            Fonte / Portaria{" "}
                            {parcelas.length > 1 ? `#${idx + 1}` : ""} *
                          </label>
                          {(diagLinha?.zerouCust || diagLinha?.zerouCap) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircleIcon className="w-3 h-3" />
                              Saldo{" "}
                              {diagLinha.zerouCust && diagLinha.zerouCap
                                ? "Custeio/Capital"
                                : diagLinha.zerouCust
                                ? "Custeio"
                                : "Capital"}{" "}
                              zerado
                            </span>
                          )}
                        </div>
                        <select
                          value={parc.fonteKey}
                          onChange={(e) =>
                            atualizarParcela(idx, "fonteKey", e.target.value)
                          }
                          className={`w-full rounded-lg border bg-white px-2.5 py-2 text-xs font-bold text-slate-900 ${
                            conflitoLinha ? "border-rose-400" : "border-slate-300"
                          }`}
                        >
                          <option value="">Selecione a Portaria / Fonte...</option>
                          {opcaoAtualForaLista && (
                            <option value={opcaoAtualForaLista.key}>
                              ⛔ {opcaoAtualForaLista.label}
                            </option>
                          )}
                          {opcoesFonteElegiveis.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <label
                          className={`block text-[11px] font-bold mb-1 ${
                            estourouCust ? "text-rose-700" : "text-blue-800"
                          }`}
                        >
                          Custeio (R$)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={parc.custeioStr}
                          onChange={(e) =>
                            atualizarParcela(
                              idx,
                              "custeioStr",
                              maskMoedaInput(e.target.value)
                            )
                          }
                          placeholder="0,00"
                          className={`w-full rounded-lg border px-2.5 py-2 text-sm font-bold text-right ${
                            estourouCust
                              ? "border-rose-400 bg-rose-50/50 text-rose-900 focus:border-rose-600 focus:outline-none"
                              : "border-slate-300 text-slate-900"
                          }`}
                        />
                      </div>

                      <div className="sm:col-span-3 flex items-center gap-1.5">
                        <div className="flex-1">
                          <label
                            className={`block text-[11px] font-bold mb-1 ${
                              estourouCap ? "text-rose-700" : "text-emerald-800"
                            }`}
                          >
                            Capital (R$)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={parc.capitalStr}
                            onChange={(e) =>
                              atualizarParcela(
                                idx,
                                "capitalStr",
                                maskMoedaInput(e.target.value)
                              )
                            }
                            placeholder="0,00"
                            className={`w-full rounded-lg border px-2.5 py-2 text-sm font-bold text-right ${
                              estourouCap
                                ? "border-rose-400 bg-rose-50/50 text-rose-900 focus:border-rose-600 focus:outline-none"
                                : "border-slate-300 text-slate-900"
                            }`}
                          />
                        </div>

                        {parcelas.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removerParcelaRateio(idx)}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer mt-4"
                            title="Remover parcela"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Bloqueio cronológico inline: portaria creditada após a data da despesa */}
                    {conflitoLinha && (
                      <div className="rounded-xl bg-rose-50/90 border border-rose-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-rose-950">
                          <ShieldExclamationIcon className="w-4 h-4 text-rose-700 shrink-0" />
                          <span>
                            <strong>Crédito posterior à despesa:</strong>{" "}
                            portaria creditada em{" "}
                            <strong>{formatDataBR(conflitoLinha.dataCredito)}</strong>,
                            pagamento em <strong>{formatDataBR(dataPagamento)}</strong>.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setModalConflitoCredito({
                              aberto: true,
                              idxParcela: idx,
                              selecaoKey: "",
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-extrabold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition cursor-pointer"
                        >
                          Trocar Portaria
                        </button>
                      </div>
                    )}

                    {/* Chamada compacta que abre o Modal Prêmium de Rateio Inteligente */}
                    {diagLinha?.temEstouroLinha &&
                      diagLinha.estouros.map((bloco) => (
                        <div
                          key={bloco.natureza}
                          className="rounded-xl bg-rose-50/90 border border-rose-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 text-xs text-rose-950">
                            <ShieldExclamationIcon className="w-4 h-4 text-rose-700 shrink-0" />
                            <span>
                              <strong>Saldo insuficiente ({bloco.naturezaLabel}):</strong>{" "}
                              disponível{" "}
                              <strong>{formatBRL(bloco.disponivelReais)}</strong>{" "}
                              • faltam{" "}
                              <strong className="underline">
                                {formatBRL(bloco.excedenteReais)}
                              </strong>
                              .
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              abrirModalRateioInsuficiente(idx, bloco.natureza)
                            }
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-extrabold text-white bg-amber-600 hover:bg-amber-700 shadow-sm transition cursor-pointer"
                          >
                            ⚡ Selecionar Portaria(s) de Rateio
                          </button>
                        </div>
                      ))}

                    {/* Alerta Prêmium inline: ratear/zerar portaria com despesa posterior OU usar portaria já rateada antes */}
                    {conflitosCronologicosForm
                      .filter((c) => c.idxParcela === idx)
                      .map((conf) => (
                        <div
                          key={conf.key}
                          className="rounded-xl bg-amber-50/95 border-2 border-amber-400 p-3 space-y-2"
                        >
                          <div className="flex items-start gap-2 text-xs text-amber-950 leading-relaxed">
                            <ExclamationTriangleIcon className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <div className="space-y-1 flex-1">
                              {conf.tipo === "USO_POSTERIOR_AO_ZERAR_OU_RATEAR" ? (
                                <p>
                                  <strong>
                                    Alerta Cronológico ({conf.nomeFonte} • {conf.naturezaLabel}):
                                  </strong>{" "}
                                  você está prestes a{" "}
                                  <strong>
                                    {conf.estaRateando && conf.vaiZerar
                                      ? "ratear e zerar o saldo"
                                      : conf.estaRateando
                                      ? "ratear"
                                      : "zerar o saldo"}
                                  </strong>{" "}
                                  desta portaria em{" "}
                                  <strong>{formatDataBR(dataPagamento)}</strong>, porém já{" "}
                                  {conf.comprasConflitantes.length > 1
                                    ? "existem despesas com datas posteriores"
                                    : "existe uma despesa com data posterior"}{" "}
                                  utilizando esta mesma portaria
                                  {conf.saldoRealNaDataReais !== null
                                    ? ` (sem o consumo posterior de ${formatBRL(
                                        conf.somaPosterioresReais
                                      )}, o saldo nesta data seria ${formatBRL(
                                        conf.saldoRealNaDataReais
                                      )})`
                                    : ""}
                                  :
                                </p>
                              ) : (
                                <p>
                                  <strong>
                                    Alerta Cronológico ({conf.nomeFonte} • {conf.naturezaLabel}):
                                  </strong>{" "}
                                  esta portaria já foi{" "}
                                  <strong>rateada com outra fonte em data anterior</strong>{" "}
                                  (indicando que o saldo já havia sido esgotado antes de{" "}
                                  <strong>{formatDataBR(dataPagamento)}</strong>):
                                </p>
                              )}

                              <div className="space-y-1 pt-0.5">
                                {conf.comprasConflitantes.map((cc) => (
                                  <div
                                    key={`${conf.key}_${cc.despesa_id}_${cc.compra}`}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/90 border border-amber-300 px-2.5 py-1.5"
                                  >
                                    <span className="text-[11px] font-bold text-slate-800">
                                      Compra {cc.compra} • {formatDataBR(cc.data_pagamento)}
                                      {Number(cc.exercicio) !== Number(exercicio) ||
                                      Number(cc.trimestre) !== Number(trimestre)
                                        ? ` (${cc.trimestre}º Tri/${cc.exercicio})`
                                        : ""}{" "}
                                      — {cc.fornecedor} ({formatBRL(cc.valor)})
                                    </span>
                                    {onAbrirDespesaExistente && cc.despesa_id > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onAbrirDespesaExistente({
                                            despesa_id: cc.despesa_id,
                                            exercicio: cc.exercicio,
                                            trimestre: cc.trimestre,
                                            compra: cc.compra,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-extrabold text-amber-950 bg-amber-200 hover:bg-amber-300 border border-amber-400 transition cursor-pointer"
                                      >
                                        <PencilSquareIcon className="w-3.5 h-3.5" />
                                        Abrir Compra {cc.compra}
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                );
              })}

              {/* Aviso informativo (não-bloqueante) quando há saldo real na data da compra,
                  porém rascunhos posteriores em elaboração (ex.: 2026) já usaram a mesma portaria */}
              {(() => {
                const mapaOpt = new Map(opcoesFonte.map((o) => [o.key, o]));
                const avisosFut = [];
                parcelas.forEach((p, idxP) => {
                  const opt = mapaOpt.get(p.fonteKey);
                  if (!opt) return;
                  const vc = parseMoedaInput(p.custeioStr);
                  const vk = parseMoedaInput(p.capitalStr);
                  if (
                    vc > 0 &&
                    vc <= Number(opt.saldo_custeio || 0) &&
                    opt.ref_rascunho_custeio &&
                    vc > Number(opt.livre_pos_rascunho_custeio ?? opt.saldo_custeio)
                  ) {
                    avisosFut.push({
                      key: `${idxP}_C`,
                      nome: opt.nome_curto,
                      natureza: "Custeio",
                      ref: opt.ref_rascunho_custeio,
                    });
                  }
                  if (
                    vk > 0 &&
                    vk <= Number(opt.saldo_capital || 0) &&
                    opt.ref_rascunho_capital &&
                    vk > Number(opt.livre_pos_rascunho_capital ?? opt.saldo_capital)
                  ) {
                    avisosFut.push({
                      key: `${idxP}_K`,
                      nome: opt.nome_curto,
                      natureza: "Capital",
                      ref: opt.ref_rascunho_capital,
                    });
                  }
                });
                if (avisosFut.length === 0) return null;
                return (
                  <div className="rounded-xl bg-amber-50/90 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
                    <strong>Prioridade Cronológica ({trimestre}º Tri/{exercicio}):</strong>{" "}
                    há saldo real disponível nesta data para{" "}
                    <strong>
                      {avisosFut.map((a) => `${a.nome} (${a.natureza})`).join(", ")}
                    </strong>
                    , porém existem despesas posteriores ainda em elaboração (
                    <strong>
                      {Array.from(new Set(avisosFut.map((a) => a.ref))).join(", ")}
                    </strong>
                    ) usando esta mesma portaria. O lançamento atual será salvo normalmente; revise depois a portaria das despesas futuras antes de enviá-las à UNIAG.
                  </div>
                );
              })()}
            </div>
            )}
          </div>

          {/* Rodapé */}
          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <div className="text-xs text-slate-600">
              Total da Compra:{" "}
              <strong className="text-slate-900 text-base">
                {formatBRL(totalNota)}
              </strong>
              {parcelas.length > 1 && (
                <span className="ml-2 text-blue-700 font-semibold">
                  ({parcelas.length} fontes somadas)
                </span>
              )}
              {totalNovosArquivos > 0 && (
                <span className="ml-2 text-emerald-700 font-semibold">
                  • {totalNovosArquivos} arquivo(s) p/ arquivar
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onFechar}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando || analisando}
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-sm transition cursor-pointer"
              >
                {salvando
                  ? "Salvando Dossiê..."
                  : despesaEdicao
                  ? "Salvar Alterações"
                  : "Confirmar e Registrar Despesa"}
              </button>
            </div>
          </div>
        </form>

        {/* ══════════════════════════════════════════════════════════════════════
            MINI-MODAL PRÊMIUM — REVISÃO / CONFIRMAÇÃO DE COMPETÊNCIA TRIMESTRAL
           ══════════════════════════════════════════════════════════════════════ */}
        {modalDivergenciaTri?.aberto && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
              {modalDivergenciaTri.modo === "JA_CORRETO" ? (
                <>
                  {/* Header Esmeralda — Já está no trimestre correto */}
                  <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                        <CheckCircleIcon className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-100">
                          Conferência de Competência PDAF
                        </span>
                        <h3 className="text-base font-extrabold leading-tight">
                          Lançamento no Trimestre Correto
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalDivergenciaTri(null)}
                      className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                      title="Fechar"
                    >
                      <XMarkIcon className="w-4 h-4 text-white" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="rounded-2xl bg-emerald-50/80 border-2 border-emerald-300 p-4 text-center space-y-1">
                      <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                        Competência Validada Automaticamente
                      </span>
                      <div className="text-lg font-extrabold text-emerald-950">
                        {modalDivergenciaTri.triAtual}º Trimestre /{" "}
                        {modalDivergenciaTri.anoAtual}
                      </div>
                      <div className="text-xs font-semibold text-emerald-800">
                        Data de pagamento verificada:{" "}
                        <strong>{modalDivergenciaTri.dataBR}</strong>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed text-center">
                      A identificação automática confirmou que esta despesa já se encontra alocada no trimestre correto. Nenhuma correção é necessária.
                    </p>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setModalDivergenciaTri(null)}
                        className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition cursor-pointer"
                      >
                        Confirmado
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Header Âmbar — Trimestre divergente identificado */}
                  <div className="px-5 py-4 bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                        <CalendarDaysIcon className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-100">
                          Conferência de Competência PDAF
                        </span>
                        <h3 className="text-base font-extrabold leading-tight">
                          Trimestre Divergente Identificado
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={aplicandoCorrecaoTri}
                      onClick={handleManterTrimestreAtual}
                      className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer disabled:opacity-50"
                      title="Fechar"
                    >
                      <XMarkIcon className="w-4 h-4 text-white" />
                    </button>
                  </div>

                  {/* Corpo Comparativo */}
                  <div className="p-5 space-y-4">
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {modalDivergenciaTri.origemIdentificacao ===
                      "DIGITACAO_MANUAL"
                        ? "A data de pagamento informada "
                        : "A identificação automática localizou pagamento em "}
                      <strong className="font-extrabold text-slate-950">
                        {modalDivergenciaTri.dataBR}
                      </strong>{" "}
                      pertence obrigatoriamente a outro trimestre de competência:
                    </p>

                    <div className="grid grid-cols-11 items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                      <div className="col-span-5 bg-white rounded-xl border border-slate-200 p-2.5 text-center">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Filtro Selecionado
                        </span>
                        <strong className="block text-sm font-extrabold text-slate-700 mt-0.5">
                          {modalDivergenciaTri.triAtual}º Trimestre
                        </strong>
                        <span className="block text-xs font-semibold text-slate-500">
                          {modalDivergenciaTri.anoAtual}
                        </span>
                      </div>

                      <div className="col-span-1 flex justify-center">
                        <ArrowRightIcon className="w-4 h-4 text-amber-600 stroke-[2.5]" />
                      </div>

                      <div className="col-span-5 bg-amber-50 rounded-xl border-2 border-amber-400 p-2.5 text-center shadow-sm">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                          Competência Correta
                        </span>
                        <strong className="block text-sm font-extrabold text-amber-950 mt-0.5">
                          {modalDivergenciaTri.triIdentificado}º Trimestre
                        </strong>
                        <span className="block text-xs font-bold text-amber-800">
                          {modalDivergenciaTri.anoIdentificado}
                        </span>
                      </div>
                    </div>

                    {modalDivergenciaTri.abaixoMarcoZero ? (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                        <strong>Atenção:</strong> O exercício{" "}
                        <strong>{modalDivergenciaTri.anoIdentificado}</strong> é anterior ao Marco Zero do sistema (2025). Corrija a data de pagamento informada.
                      </div>
                    ) : modalDivergenciaTri.bloqueadoDestino ? (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
                        <strong>Trimestre bloqueado:</strong> O{" "}
                        <strong>
                          {modalDivergenciaTri.triIdentificado}º Trimestre/
                          {modalDivergenciaTri.anoIdentificado}
                        </strong>{" "}
                        já consta como enviado/validado pela UNIAG e não permite novos lançamentos sem reabertura.
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Para impedir erro contábil na prestação de contas, o
                        sistema alocará automaticamente este lançamento no{" "}
                        <strong className="text-slate-900">
                          {modalDivergenciaTri.triIdentificado}º Trimestre /{" "}
                          {modalDivergenciaTri.anoIdentificado}
                        </strong>
                        . Caso a data tenha sido digitada por engano, clique em{" "}
                        <strong>Corrigir Data</strong>.
                      </p>
                    )}

                    {/* Ações */}
                    <div className="flex flex-col sm:flex-row-reverse gap-2.5 pt-1">
                      {!modalDivergenciaTri.abaixoMarcoZero &&
                        !modalDivergenciaTri.bloqueadoDestino && (
                          <button
                            type="button"
                            disabled={aplicandoCorrecaoTri}
                            onClick={handleConfirmarMudancaTrimestre}
                            className="w-full sm:flex-1 py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-blue-700 hover:bg-blue-800 shadow-md transition cursor-pointer disabled:opacity-50"
                          >
                            {aplicandoCorrecaoTri
                              ? "Alocando..."
                              : modalDivergenciaTri.salvarAoConfirmar
                              ? `Alocar e Salvar no ${modalDivergenciaTri.triIdentificado}º Tri/${modalDivergenciaTri.anoIdentificado}`
                              : `Alocar no ${modalDivergenciaTri.triIdentificado}º Tri/${modalDivergenciaTri.anoIdentificado}`}
                          </button>
                        )}

                      <button
                        type="button"
                        disabled={aplicandoCorrecaoTri}
                        onClick={handleManterTrimestreAtual}
                        className="w-full sm:flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition cursor-pointer disabled:opacity-50"
                      >
                        Corrigir Data de Pagamento
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            MODAL PRÊMIUM ANTI-DUPLICIDADE — BLOQUEIO DE OS / NF / COMPROVANTE JÁ VINCULADO
           ══════════════════════════════════════════════════════════════════════ */}
        {modalDuplicidade?.aberto &&
          Array.isArray(modalDuplicidade.conflitos) &&
          modalDuplicidade.conflitos.length > 0 && (() => {
            const principal = modalDuplicidade.conflitos[0];
            const vinculo = principal?.vinculo || {};
            const mesmoLanc = Boolean(principal?.mesmo_lancamento);

            return (
              <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
                <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
                  {/* Cabeçalho Institucional Escudo Anti-Duplicidade */}
                  <div className="px-5 py-4 bg-gradient-to-r from-rose-700 via-rose-600 to-red-600 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                        <ShieldExclamationIcon className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-100">
                          Proteção Inteligente • Zero Duplicidade
                        </span>
                        <h3 className="text-base font-extrabold leading-tight">
                          {mesmoLanc
                            ? "Arquivo Já Anexado Nesta Compra"
                            : "Documento Já Vinculado em Outro Lançamento"}
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalDuplicidade(null)}
                      className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                      title="Fechar"
                    >
                      <XMarkIcon className="w-4 h-4 text-white" />
                    </button>
                  </div>

                  {/* Corpo do Diagnóstico */}
                  <div className="p-5 space-y-4">
                    {/* Identificação do(s) documento(s) bloqueado(s) */}
                    <div className="space-y-2">
                      {modalDuplicidade.conflitos.map((conf, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-rose-50/80 border border-rose-200 p-3 flex items-start justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-rose-800">
                              {conf.tipo_label || "Documento"}
                            </span>
                            <div
                              className="text-xs font-extrabold text-slate-900 truncate"
                              title={conf.nome_arquivo}
                            >
                              {conf.nome_arquivo}
                            </div>
                            <p className="text-[11px] text-rose-900 mt-0.5 leading-snug">
                              {conf.motivo}
                            </p>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                            Bloqueado
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* 3 Cards Prêmium destacando ANO / TRIMESTRE / Nº DA COMPRA */}
                    {vinculo?.exercicio && (
                      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 text-center">
                          Localização Exata do Vínculo Existente
                        </div>

                        <div className="grid grid-cols-3 gap-2.5 text-center">
                          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-sm">
                            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                              Ano
                            </span>
                            <strong className="block text-base font-extrabold text-blue-950 mt-0.5">
                              {vinculo.exercicio}
                            </strong>
                          </div>

                          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-sm">
                            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                              Trimestre
                            </span>
                            <strong className="block text-base font-extrabold text-blue-950 mt-0.5">
                              {vinculo.trimestre}º Trimestre
                            </strong>
                          </div>

                          <div className="bg-amber-50 rounded-xl border-2 border-amber-400 p-2.5 shadow-sm">
                            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                              Nº da Compra
                            </span>
                            <strong className="block text-base font-extrabold text-amber-950 mt-0.5">
                              {vinculo.compra}
                            </strong>
                          </div>
                        </div>

                        {(vinculo.fornecedor || vinculo.valor_total > 0) && (
                          <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                            <span className="font-semibold text-slate-800 truncate max-w-[65%]">
                              {vinculo.fornecedor}
                            </span>
                            <span className="font-extrabold text-slate-900">
                              {formatBRL(vinculo.valor_total || 0)}
                              {vinculo.data_pagamento
                                ? ` • ${formatDataBR(vinculo.data_pagamento)}`
                                : ""}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Sugestão Executiva de Edição ou Correção */}
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {mesmoLanc ? (
                        <>
                          Este arquivo já consta salvo nesta mesma compra e não foi duplicado. Se deseja substituí-lo por uma nova versão (ex.: nota carimbada), remova o anexo anterior ou selecione o novo arquivo.
                        </>
                      ) : (
                        <>
                          O sistema bloqueou automaticamente a duplicação deste documento. Caso queira{" "}
                          <strong className="text-slate-900">
                            editar, complementar anexos ou corrigir
                          </strong>{" "}
                          o lançamento original, abra diretamente a{" "}
                          <strong className="text-slate-900">
                            Compra {vinculo.compra}
                          </strong>
                          ; ou selecione outro arquivo caso tenha clicado no documento errado.
                        </>
                      )}
                    </p>

                    {/* Botões de Ação */}
                    <div className="flex flex-col sm:flex-row-reverse gap-2.5 pt-1">
                      {!mesmoLanc && vinculo?.despesa_id && onAbrirDespesaExistente && (
                        <button
                          type="button"
                          onClick={async () => {
                            const alvo = { ...vinculo };
                            setModalDuplicidade(null);
                            await onAbrirDespesaExistente(alvo);
                          }}
                          className="w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-blue-700 hover:bg-blue-800 shadow-md transition cursor-pointer"
                        >
                          <PencilSquareIcon className="w-4 h-4" />
                          {vinculo.bloqueado_edicao
                            ? `Ver Compra ${vinculo.compra} (${vinculo.trimestre}º Tri/${vinculo.exercicio})`
                            : `Editar Compra ${vinculo.compra} (${vinculo.trimestre}º Tri/${vinculo.exercicio})`}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const origem = modalDuplicidade.cardOrigem;
                          setModalDuplicidade(null);
                          if (origem === "OS") inputOsRef.current?.click();
                          else if (origem === "NF") inputNfRef.current?.click();
                          else if (origem === "CP") inputCpRef.current?.click();
                        }}
                        className="w-full sm:flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition cursor-pointer"
                      >
                        {modalDuplicidade.cardOrigem
                          ? "Corrigir / Importar Outro Arquivo"
                          : "Voltar e Corrigir"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        {/* ══════════════════════════════════════════════════════════════════════
            MODAL PRÊMIUM — SALDO INSUFICIENTE & RATEIO INTELIGENTE EM CASCATA
            Mantém a 1ª portaria selecionada pelo usuário (zerando seu saldo) e
            renderiza automaticamente os campos da 2ª, 3ª, Nª portarias até 100%.
           ══════════════════════════════════════════════════════════════════════ */}
        {modalRateioSaldo?.aberto && resumoCascataModal && (
          <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
              {/* Cabeçalho Prêmium */}
              <div
                className={`px-5 py-4 text-white flex items-center justify-between shrink-0 ${
                  resumoCascataModal.coberturaCompleta
                    ? "bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600"
                    : "bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    {resumoCascataModal.coberturaCompleta ? (
                      <CheckCircleIcon className="w-6 h-6 text-white" />
                    ) : (
                      <ShieldExclamationIcon className="w-6 h-6 text-white" />
                    )}
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                      Proteção Contábil PDAF • Rateio Inteligente ({modalRateioSaldo.naturezaLabel})
                    </span>
                    <h3 className="text-base font-extrabold leading-tight">
                      {resumoCascataModal.coberturaCompleta
                        ? `Rateio 100% Coberto em ${resumoCascataModal.quantidadeFontesAtivas} Fontes`
                        : "Saldo Insuficiente na Portaria Selecionada"}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => setModalRateioSaldo(null)}
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer disabled:opacity-50"
                  title="Fechar"
                >
                  <XMarkIcon className="w-4 h-4 text-white" />
                </button>
              </div>

              {/* Corpo Rolável do Assistente em Cascata */}
              <div className="p-5 space-y-4 overflow-y-auto">
                {/* Alerta Prêmium de Conflito Cronológico dentro do Modal de Rateio */}
                {conflitosNoModalRateio.length > 0 && (
                  <div className="rounded-xl bg-rose-50 border-2 border-rose-400 p-3.5 space-y-2.5 shadow-sm">
                    {conflitosNoModalRateio.map((conf) => (
                      <div key={`modal_${conf.key}`} className="space-y-2">
                        <div className="flex items-start gap-2 text-xs text-rose-950 leading-relaxed">
                          <ShieldExclamationIcon className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                          <div className="space-y-1 flex-1">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-800">
                              Incoerência Cronológica Detectada • {conf.nomeFonte} ({conf.naturezaLabel})
                            </div>
                            {conf.tipo === "USO_POSTERIOR_AO_ZERAR_OU_RATEAR" ? (
                              <p>
                                Não faz sentido ratear e zerar o saldo desta portaria em{" "}
                                <strong>{formatDataBR(dataPagamento)}</strong> enquanto existir
                                despesa com <strong>data posterior</strong> utilizando esta mesma
                                portaria
                                {conf.saldoRealNaDataReais !== null ? (
                                  <>
                                    {" "}
                                    (sem o lançamento posterior de{" "}
                                    <strong>{formatBRL(conf.somaPosterioresReais)}</strong>, o
                                    saldo disponível em {formatDataBR(dataPagamento)} seria{" "}
                                    <strong>{formatBRL(conf.saldoRealNaDataReais)}</strong>)
                                  </>
                                ) : null}
                                :
                              </p>
                            ) : (
                              <p>
                                Esta portaria já foi{" "}
                                <strong>rateada com outra fonte em data anterior</strong> a{" "}
                                <strong>{formatDataBR(dataPagamento)}</strong>:
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1.5 pl-0 sm:pl-7">
                          {conf.comprasConflitantes.map((cc) => (
                            <div
                              key={`mrat_${conf.key}_${cc.despesa_id}_${cc.compra}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-rose-200 px-3 py-2"
                            >
                              <div className="text-xs text-slate-800">
                                <strong className="text-rose-950">
                                  Compra {cc.compra} • {formatDataBR(cc.data_pagamento)}
                                </strong>
                                {Number(cc.exercicio) !== Number(exercicio) ||
                                Number(cc.trimestre) !== Number(trimestre)
                                  ? ` (${cc.trimestre}º Tri/${cc.exercicio})`
                                  : ""}{" "}
                                — {cc.fornecedor}{" "}
                                <strong className="text-rose-800">
                                  ({formatBRL(cc.valor)})
                                </strong>
                              </div>
                              {onAbrirDespesaExistente && cc.despesa_id > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModalRateioSaldo(null);
                                    onAbrirDespesaExistente({
                                      despesa_id: cc.despesa_id,
                                      exercicio: cc.exercicio,
                                      trimestre: cc.trimestre,
                                      compra: cc.compra,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition cursor-pointer"
                                >
                                  <PencilSquareIcon className="w-3.5 h-3.5" />
                                  Abrir Compra {cc.compra} p/ Ajustar
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Mensagem Executiva de Bloqueio Preventivo */}
                <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 text-xs text-amber-950 leading-relaxed">
                  O lançamento de{" "}
                  <strong>{modalRateioSaldo.naturezaLabel}</strong> no valor de{" "}
                  <strong>
                    {formatBRL(resumoCascataModal.valorTotalCents / 100)}
                  </strong>{" "}
                  excede o saldo disponível em{" "}
                  <strong>{resumoCascataModal.fonte1.nome}</strong> (
                  <strong>
                    {formatBRL(resumoCascataModal.fonte1.disponivelCents / 100)}
                  </strong>
                  {modalRateioSaldo.triLimitadorFuturo
                    ? ` — já descontado consumo do ${modalRateioSaldo.triLimitadorFuturo}º Trimestre`
                    : ""}
                  ). Para impedir saldo negativo, mantivemos a portaria inicial
                  zerada e habilitamos abaixo a seleção da(s) portaria(s)
                  complementar(es):
                </div>

                {/* Painel Resumo em 3 Cards */}
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      Valor do Lançamento
                    </span>
                    <strong className="block text-sm sm:text-base font-extrabold text-slate-900 mt-0.5">
                      {formatBRL(resumoCascataModal.valorTotalCents / 100)}
                    </strong>
                  </div>

                  <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-2.5">
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-blue-800">
                      Total Coberto
                    </span>
                    <strong className="block text-sm sm:text-base font-extrabold text-blue-950 mt-0.5">
                      {formatBRL(resumoCascataModal.totalCobertoCents / 100)}
                    </strong>
                  </div>

                  <div
                    className={`rounded-xl border-2 p-2.5 transition ${
                      resumoCascataModal.coberturaCompleta
                        ? "bg-emerald-50 border-emerald-400"
                        : "bg-rose-50 border-rose-400"
                    }`}
                  >
                    <span
                      className={`block text-[10px] font-extrabold uppercase tracking-wider ${
                        resumoCascataModal.coberturaCompleta
                          ? "text-emerald-800"
                          : "text-rose-800"
                      }`}
                    >
                      {resumoCascataModal.coberturaCompleta
                        ? "Diferença Liquidada"
                        : "Falta Ratear"}
                    </span>
                    <strong
                      className={`block text-sm sm:text-base font-extrabold mt-0.5 ${
                        resumoCascataModal.coberturaCompleta
                          ? "text-emerald-950"
                          : "text-rose-950"
                      }`}
                    >
                      {formatBRL(resumoCascataModal.restanteFinalCents / 100)}
                    </strong>
                  </div>
                </div>

                {/* Pilha de Portarias (1ª Mantida + 2ª, 3ª, Nª em Cascata Automática) */}
                <div className="space-y-3">
                  {/* CAMPO #1 — Portaria Original Mantida e Zerada */}
                  <div className="rounded-xl bg-slate-50 border-2 border-slate-300 p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                        1ª Portaria / Fonte (Mantida)
                      </span>
                      {resumoCascataModal.fonte1.zerouFonte ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                          <CheckCircleIcon className="w-3.5 h-3.5" />
                          Saldo da portaria zerado (R$ 0,00)
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                          Sem saldo disponível em {modalRateioSaldo.naturezaLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900">
                        {resumoCascataModal.fonte1.nome}
                      </div>
                      <div className="text-right">
                        <span className="block text-[10px] font-bold uppercase text-slate-500">
                          Valor Abatido desta Fonte
                        </span>
                        <strong className="text-sm font-extrabold text-blue-950">
                          {formatBRL(resumoCascataModal.fonte1.abatidoCents / 100)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* CAMPOS #2, #3, #N — Renderizados Automaticamente em Cascata */}
                  {resumoCascataModal.camposComplementares.map((campo) => (
                    <div
                      key={campo.slotIdx}
                      className={`rounded-xl p-3.5 space-y-2.5 transition ${
                        campo.keySelecionada
                          ? "bg-emerald-50/50 border-2 border-emerald-300"
                          : "bg-amber-50/50 border-2 border-amber-400 shadow-sm"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                          {campo.numeroOrdem}ª Portaria / Fonte Pagadora *
                        </label>
                        {campo.keySelecionada ? (
                          campo.zerouFonte ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                              <CheckCircleIcon className="w-3.5 h-3.5" />
                              Saldo desta fonte também zerado
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-900 border border-blue-300">
                              <CheckCircleIcon className="w-3.5 h-3.5" />
                              Cobre 100% do saldo restante
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-900 border border-rose-300">
                            Cobrir {formatBRL(campo.restanteAntesCents / 100)} de{" "}
                            {modalRateioSaldo.naturezaLabel}
                          </span>
                        )}
                      </div>

                      {campo.opcoesDisponiveis.length > 0 ? (
                        <>
                          <select
                            value={campo.keySelecionada}
                            onChange={(e) =>
                              selecionarFonteNoModalRateio(
                                campo.slotIdx,
                                e.target.value
                              )
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-extrabold text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none cursor-pointer"
                          >
                            <option value="">
                              Selecione a {campo.numeroOrdem}ª Portaria / Fonte com
                              saldo de {modalRateioSaldo.naturezaLabel}...
                            </option>
                            {campo.opcoesDisponiveis.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.nome} — Disp.: {formatBRL(opt.livreReais)}{" "}
                                {opt.cobreRestante
                                  ? `(abate ${formatBRL(opt.abateReais)} • cobre 100%)`
                                  : `(abate ${formatBRL(
                                      opt.abateReais
                                    )} • restarão ${formatBRL(
                                      opt.faltaDepoisReais
                                    )} p/ ${campo.numeroOrdem + 1}ª fonte)`}
                              </option>
                            ))}
                          </select>

                          {campo.keySelecionada && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                              <span className="text-slate-600 font-semibold">
                                Saldo remanescente na fonte após esta compra:{" "}
                                <strong className="text-slate-900">
                                  {formatBRL(campo.sobraFonteCents / 100)}
                                </strong>
                              </span>
                              <span className="font-extrabold text-emerald-900">
                                Abatido:{" "}
                                {formatBRL(campo.abatidoCents / 100)}
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-950 font-semibold leading-relaxed">
                          Não há mais nenhuma Portaria, Emenda ou Rendimento com
                          saldo disponível de{" "}
                          <strong>{modalRateioSaldo.naturezaLabel}</strong> neste
                          trimestre para cobrir os{" "}
                          <strong>
                            {formatBRL(campo.restanteAntesCents / 100)}
                          </strong>{" "}
                          restantes. Volte para revisar o valor ou cadastre a
                          Portaria/Rendimento correspondente antes de lançar.
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Rodapé de Ação do Modal Prêmium */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => setModalRateioSaldo(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition cursor-pointer disabled:opacity-50"
                >
                  Voltar e Revisar Valor
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!resumoCascataModal.coberturaCompleta || salvando}
                    onClick={() =>
                      handleConfirmarRateioDoModal({ salvarDireto: false })
                    }
                    className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-300 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    Aplicar no Formulário
                  </button>

                  <button
                    type="button"
                    disabled={!resumoCascataModal.coberturaCompleta || salvando}
                    onClick={() =>
                      handleConfirmarRateioDoModal({ salvarDireto: true })
                    }
                    className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm transition cursor-pointer"
                  >
                    {salvando
                      ? "Salvando Rateio..."
                      : despesaEdicao
                      ? "Confirmar Rateio e Salvar Alterações"
                      : "Confirmar Rateio e Registrar Despesa"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            MODAL PRÊMIUM — BLOQUEIO CRONOLÓGICO (CRÉDITO DA PORTARIA APÓS A DESPESA)
            Bloqueia o lançamento e já oferece, dentro do próprio modal, somente as
            portarias creditadas até a Data Pagto e com saldo disponível.
           ══════════════════════════════════════════════════════════════════════ */}
        {modalConflitoCredito?.aberto && (() => {
          const idxC = modalConflitoCredito.idxParcela;
          const parcC = parcelas[idxC];
          if (!parcC) return null;
          const optAtual = opcoesFonte.find((o) => o.key === parcC.fonteKey) || null;
          const dataCreditoC =
            optAtual?.data_credito_efetiva ||
            modalConflitoCredito.dataCreditoServidor ||
            null;
          const usadasOutras = new Set(
            parcelas
              .filter((_, i) => i !== idxC)
              .map((p) => p.fonteKey)
              .filter(Boolean)
          );
          const opcoesTroca = opcoesFonteElegiveis.filter(
            (o) => o.key !== parcC.fonteKey && !usadasOutras.has(o.key)
          );
          const valorParcela =
            parseMoedaInput(parcC.custeioStr) + parseMoedaInput(parcC.capitalStr);

          return (
            <div className="fixed inset-0 z-[68] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
              <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
                <div className="px-5 py-4 bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 text-white flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                      <ShieldExclamationIcon className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                        Bloqueio Contábil • Crédito Posterior à Despesa
                      </span>
                      <h3 className="text-base font-extrabold leading-tight">
                        Portaria Ainda Não Creditada na Data da Despesa
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalConflitoCredito(null)}
                    className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                    title="Fechar"
                  >
                    <XMarkIcon className="w-4 h-4 text-white" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    A{" "}
                    <strong className="text-slate-950">
                      {optAtual?.nome_curto || "portaria selecionada"}
                    </strong>{" "}
                    ainda não estava disponível na conta bancária da escola na data de
                    pagamento desta despesa
                    {parcelas.length > 1 ? ` (parcela #${idxC + 1})` : ""}
                    {valorParcela > 0 ? ` — ${formatBRL(valorParcela)}` : ""}. Lançar
                    assim geraria pagamento com recurso inexistente em conta.
                  </p>

                  <div className="grid grid-cols-11 items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                    <div className="col-span-5 bg-white rounded-xl border border-slate-200 p-2.5 text-center">
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Data da Despesa
                      </span>
                      <strong className="block text-sm font-extrabold text-slate-900 mt-0.5">
                        {formatDataBR(dataPagamento)}
                      </strong>
                    </div>
                    <div className="col-span-1 flex justify-center">
                      <span className="text-rose-600 font-extrabold text-lg">&lt;</span>
                    </div>
                    <div className="col-span-5 bg-rose-50 rounded-xl border-2 border-rose-400 p-2.5 text-center shadow-sm">
                      <span className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-800">
                        Crédito da Portaria
                      </span>
                      <strong className="block text-sm font-extrabold text-rose-950 mt-0.5">
                        {dataCreditoC ? formatDataBR(dataCreditoC) : "—"}
                      </strong>
                      {optAtual && !optAtual.credito_confirmado && (
                        <span className="block text-[10px] font-semibold text-rose-700">
                          (data da portaria — crédito não confirmado)
                        </span>
                      )}
                    </div>
                  </div>

                  {opcoesTroca.length > 0 ? (
                    <div className="rounded-xl bg-emerald-50/50 border-2 border-emerald-300 p-3.5 space-y-2">
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                        Substituir por Portaria já creditada até {formatDataBR(dataPagamento)} *
                      </label>
                      <select
                        value={modalConflitoCredito.selecaoKey}
                        onChange={(e) =>
                          setModalConflitoCredito((prev) =>
                            prev ? { ...prev, selecaoKey: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-extrabold text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none cursor-pointer"
                      >
                        <option value="">Selecione a nova Portaria / Fonte...</option>
                        {opcoesTroca.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-600">
                        Se o valor exceder o saldo da portaria escolhida, o Rateio
                        Inteligente abrirá automaticamente em seguida.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-950 font-semibold leading-relaxed">
                      Nenhuma outra Portaria, Emenda ou Rendimento tinha crédito em conta
                      até <strong>{formatDataBR(dataPagamento)}</strong> com saldo
                      disponível. Revise a Data de Pagamento ou a Data do Crédito na Conta
                      cadastrada na portaria.
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row-reverse gap-2.5 pt-1">
                    {opcoesTroca.length > 0 && (
                      <button
                        type="button"
                        disabled={!modalConflitoCredito.selecaoKey}
                        onClick={handleSubstituirPortariaConflito}
                        className="w-full sm:flex-1 py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Substituir Portaria e Continuar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCorrigirDataPorConflito}
                      className="w-full sm:flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition cursor-pointer"
                    >
                      Corrigir Data da Despesa
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ══════════════════════════════════════════════════════════════════════
            MODAL PRÊMIUM — CONFIRMAÇÃO DE CONFLITO CRONOLÓGICO DE RATEIO / SALDO ZERADO
            Intercepta o salvamento quando a portaria é rateada/zerada antes de uma
            despesa posterior que também a utiliza, ou após um rateio anterior.
           ══════════════════════════════════════════════════════════════════════ */}
        {modalConflitoCronoRateio?.aberto && (
          <div className="fixed inset-0 z-[76] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-rose-800 via-rose-700 to-amber-600 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    <ShieldExclamationIcon className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-100">
                      Auditoria Cronológica de Portarias • {formatDataBR(dataPagamento)}
                    </span>
                    <h3 className="text-base font-extrabold leading-tight">
                      Incoerência Cronológica no Rateio / Saldo da Portaria
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => setModalConflitoCronoRateio(null)}
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                  title="Fechar"
                >
                  <XMarkIcon className="w-4 h-4 text-white" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto">
                {modalConflitoCronoRateio.conflitos.map((conf) => (
                  <div
                    key={`gate_${conf.key}`}
                    className="rounded-xl bg-amber-50/90 border border-amber-300 p-3.5 space-y-2.5"
                  >
                    <div className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                      {conf.tipo === "USO_POSTERIOR_AO_ZERAR_OU_RATEAR" ? (
                        <>
                          Você está{" "}
                          <strong className="text-rose-800">
                            {conf.estaRateando && conf.vaiZerar
                              ? "rateando e zerando o saldo"
                              : conf.estaRateando
                              ? "rateando"
                              : "zerando o saldo"}
                          </strong>{" "}
                          de <strong>{conf.nomeFonte}</strong> ({conf.naturezaLabel}) em{" "}
                          <strong>{formatDataBR(dataPagamento)}</strong>, porém existe
                          lançamento com <strong>data posterior</strong> utilizando esta
                          mesma portaria
                          {conf.saldoRealNaDataReais !== null ? (
                            <>
                              {" "}
                              (sem esse consumo posterior de{" "}
                              <strong>{formatBRL(conf.somaPosterioresReais)}</strong>, o
                              saldo real em {formatDataBR(dataPagamento)} seria{" "}
                              <strong>{formatBRL(conf.saldoRealNaDataReais)}</strong>)
                            </>
                          ) : null}
                          :
                        </>
                      ) : (
                        <>
                          Você selecionou <strong>{conf.nomeFonte}</strong> (
                          {conf.naturezaLabel}) em{" "}
                          <strong>{formatDataBR(dataPagamento)}</strong>, porém esta
                          portaria já foi{" "}
                          <strong className="text-rose-800">
                            rateada com outra fonte em data anterior
                          </strong>{" "}
                          (indicando esgotamento prévio do saldo):
                        </>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {conf.comprasConflitantes.map((cc) => (
                        <div
                          key={`gate_cc_${conf.key}_${cc.despesa_id}_${cc.compra}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-amber-300 px-3 py-2"
                        >
                          <div className="text-xs text-slate-800">
                            <strong className="text-slate-950">
                              Compra {cc.compra} • {formatDataBR(cc.data_pagamento)}
                            </strong>
                            {Number(cc.exercicio) !== Number(exercicio) ||
                            Number(cc.trimestre) !== Number(trimestre)
                              ? ` (${cc.trimestre}º Tri/${cc.exercicio})`
                              : ""}{" "}
                            — {cc.fornecedor}{" "}
                            <strong className="text-rose-700">
                              ({formatBRL(cc.valor)})
                            </strong>
                          </div>
                          {onAbrirDespesaExistente && cc.despesa_id > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setModalConflitoCronoRateio(null);
                                onAbrirDespesaExistente({
                                  despesa_id: cc.despesa_id,
                                  exercicio: cc.exercicio,
                                  trimestre: cc.trimestre,
                                  compra: cc.compra,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold text-white bg-blue-800 hover:bg-blue-900 shadow-sm transition cursor-pointer"
                            >
                              <PencilSquareIcon className="w-3.5 h-3.5" />
                              Abrir Compra {cc.compra} p/ Corrigir
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <p className="text-xs text-slate-600 leading-relaxed">
                  Recomendação contábil: altere a portaria da despesa posterior (ou escolha outra portaria com saldo integral para esta compra) para não manter uma portaria rateada/esgotada antes de outro pagamento que a utiliza.
                </p>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => setModalConflitoCronoRateio(null)}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 transition cursor-pointer"
                >
                  Voltar e Revisar Portaria
                </button>

                <button
                  type="button"
                  disabled={salvando}
                  onClick={async () => {
                    const pendentes = modalConflitoCronoRateio.parcelasPendentes;
                    setModalConflitoCronoRateio(null);
                    await executarPersistenciaDespesa(pendentes, {
                      ignorarConflitoCronoRateio: true,
                    });
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-400 transition cursor-pointer"
                >
                  Registrar Mesmo Assim (Revisar Depois)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            MINI-MODAL PRÊMIUM — MENSAGENS, ALERTAS E CONFIRMAÇÕES DO MÓDULO
            Substitui 100% dos alertas padrão de navegador e toasts de erro.
           ══════════════════════════════════════════════════════════════════════ */}
        {modalMensagemPremium?.aberto && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
              <div
                className={`px-5 py-4 text-white flex items-center justify-between ${
                  modalMensagemPremium.tipo === "ERRO"
                    ? "bg-gradient-to-r from-rose-700 via-rose-600 to-red-600"
                    : modalMensagemPremium.tipo === "SUCESSO"
                    ? "bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600"
                    : "bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    {modalMensagemPremium.tipo === "ERRO" ? (
                      <ShieldExclamationIcon className="w-6 h-6 text-white" />
                    ) : modalMensagemPremium.tipo === "SUCESSO" ? (
                      <CheckCircleIcon className="w-6 h-6 text-white" />
                    ) : (
                      <InformationCircleIcon className="w-6 h-6 text-white" />
                    )}
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                      Gestão Financeira PDAF
                    </span>
                    <h3 className="text-base font-extrabold leading-tight">
                      {modalMensagemPremium.titulo}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalMensagemPremium(null)}
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                  title="Fechar"
                >
                  <XMarkIcon className="w-4 h-4 text-white" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {modalMensagemPremium.mensagem}
                </p>

                {modalMensagemPremium.modo === "CONFIRMACAO" ? (
                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setModalMensagemPremium(null)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const fn = modalMensagemPremium.onConfirmar;
                        setModalMensagemPremium(null);
                        if (fn) await fn();
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition cursor-pointer"
                    >
                      {modalMensagemPremium.textoConfirmar || "Confirmar"}
                    </button>
                  </div>
                ) : (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setModalMensagemPremium(null)}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white shadow-sm transition cursor-pointer ${
                        modalMensagemPremium.tipo === "ERRO"
                          ? "bg-rose-600 hover:bg-rose-700"
                          : modalMensagemPremium.tipo === "SUCESSO"
                          ? "bg-emerald-600 hover:bg-emerald-700"
                          : "bg-amber-600 hover:bg-amber-700"
                      }`}
                    >
                      Entendi
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
