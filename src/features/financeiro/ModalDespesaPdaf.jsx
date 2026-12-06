// src/features/financeiro/ModalDespesaPdaf.jsx
// ============================================================================
// Modal Clean — Lançamento Automatizado por 3 Documentos (OS + NF c/ Carimbo + CP)
// - Extração automática híbrida + Leitura Óptica do Carimbo PDAF na Nota Fiscal
// - Conciliação cruzada (CNPJ, Valores, Datas e Vínculo Automático de Portaria)
// - Mini-Modal Prêmium para confirmação de Trimestre Divergente identificado
// - Fallback seguro manual e suporte nativo a Rateio (2+ Portarias/Fontes)
// ============================================================================

import React, { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "react-hot-toast";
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

function extrairCompetenciaDeDataIso(dataIso) {
  const s = String(dataIso || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const ano = Number(s.slice(0, 4));
  const mes = Number(s.slice(5, 7));
  if (!ano || mes < 1 || mes > 12) return null;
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

export default function ModalDespesaPdaf({
  aberto,
  onFechar,
  exercicio,
  trimestre = 1,
  dadosTrimestre = null,
  todosTrimestres = null,
  onMudarTrimestreExercicio = null,
  onAbrirDespesaExistente = null,
  despesaEdicao = null,
  despesasExistentes = [],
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

  // Modal Prêmium Anti-Duplicidade (Bloqueia reuso de OS, NF ou Comprovante)
  const [modalDuplicidade, setModalDuplicidade] = useState(null);
  const [verificandoCardDup, setVerificandoCardDup] = useState(null);

  const sessaoInicializadaRef = useRef(null);
  const ultimaAssinaturaAnalisadaRef = useRef("");
  const inputOsRef = useRef(null);
  const inputNfRef = useRef(null);
  const inputCpRef = useRef(null);
  const inputDataPagtoRef = useRef(null);

  // Opções de fontes disponíveis neste trimestre (Portarias ativas + Rendimentos)
  const opcoesFonte = useMemo(() => {
    const lista = [];
    const ord = dadosTrimestre?.ordinario?.linhas || [];
    const eme = dadosTrimestre?.emendas?.linhas || [];

    for (const p of ord) {
      const tagOrigem = p.eh_transporte_anual
        ? ` [Saldo ${p.ano_transporte_origem || exercicio - 1}]`
        : p.eh_reprogramado
        ? " [Saldo 2024]"
        : "";
      lista.push({
        key: `PORT_${p.portaria_id}`,
        fonte_recurso: "ORDINARIO",
        portaria_id: p.portaria_id,
        numero_portaria: p.numero_portaria,
        label: `Ordinário • ${p.numero_portaria}${tagOrigem} (Disp. Cust: ${formatBRL(
          p.saldo_custeio
        )} | Cap: ${formatBRL(p.saldo_capital)})`,
        saldo_custeio: Number(p.saldo_custeio || 0),
        saldo_capital: Number(p.saldo_capital || 0),
      });
    }
    for (const p of eme) {
      const tagOrigem = p.eh_transporte_anual
        ? ` [Saldo ${p.ano_transporte_origem || exercicio - 1}]`
        : p.eh_reprogramado
        ? " [Saldo 2024]"
        : "";
      lista.push({
        key: `PORT_${p.portaria_id}`,
        fonte_recurso: "EMENDA",
        portaria_id: p.portaria_id,
        numero_portaria: p.numero_portaria,
        label: `Emenda • ${p.numero_portaria}${tagOrigem} (Disp. Cust: ${formatBRL(
          p.saldo_custeio
        )} | Cap: ${formatBRL(p.saldo_capital)})`,
        saldo_custeio: Number(p.saldo_custeio || 0),
        saldo_capital: Number(p.saldo_capital || 0),
      });
    }
    const saldoRendCust =
      dadosTrimestre?.rendimentos?.saldo_custeio !== undefined
        ? Number(dadosTrimestre.rendimentos.saldo_custeio || 0)
        : Number(dadosTrimestre?.rendimentos?.saldo_final || 0);
    const saldoRendCap =
      dadosTrimestre?.rendimentos?.saldo_capital !== undefined
        ? Number(dadosTrimestre.rendimentos.saldo_capital || 0)
        : 0;
    lista.push({
      key: "RENDIMENTO",
      fonte_recurso: "RENDIMENTO",
      portaria_id: null,
      numero_portaria: null,
      label: `Rendimentos de Aplicação (Disp. Cust: ${formatBRL(
        saldoRendCust
      )} | Cap: ${formatBRL(saldoRendCap)})`,
      saldo_custeio: saldoRendCust,
      saldo_capital: saldoRendCap,
    });
    return lista;
  }, [dadosTrimestre, exercicio]);

  // Inicializa o formulário APENAS ao abrir o modal ou trocar o item em edição
  // (preserva arquivos e dados extraídos quando o usuário confirma migração de trimestre!)
  useEffect(() => {
    if (!aberto) {
      sessaoInicializadaRef.current = null;
      setModalDivergenciaTri(null);
      setModalDuplicidade(null);
      setVerificandoCardDup(null);
      setDestacarCampoData(false);
      return;
    }

    const chaveSessao = despesaEdicao?.id ? `EDIT_${despesaEdicao.id}` : "NEW";
    if (sessaoInicializadaRef.current === chaveSessao) {
      return;
    }
    sessaoInicializadaRef.current = chaveSessao;

    const defaultKey = opcoesFonte[0]?.key || "RENDIMENTO";

    setOsFiles([]);
    setNfFiles([]);
    setCpFiles([]);
    setAnalisando(false);
    setResultadoExtracao(null);
    setModalDivergenciaTri(null);
    setModalDuplicidade(null);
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
      setDocsSalvos(
        Array.isArray(despesaEdicao.documentos) ? despesaEdicao.documentos : []
      );

      const chaveEdicao =
        despesaEdicao.fonte_recurso === "RENDIMENTO"
          ? "RENDIMENTO"
          : despesaEdicao.portaria_id
          ? `PORT_${despesaEdicao.portaria_id}`
          : defaultKey;

      setParcelas([
        {
          fonteKey: chaveEdicao,
          custeioStr: numberToMoedaInput(despesaEdicao.valor_custeio),
          capitalStr: numberToMoedaInput(despesaEdicao.valor_capital),
        },
      ]);
    } else {
      setCompra(sugerirProximaCompra(despesasExistentes));
      setDataPagamento(dataPadraoTrimestre(exercicio, trimestre));
      setDocumentoFiscal("");
      setOrdemServicoOrcamentos("");
      setFornecedor("");
      setCnpjCpf("");
      setDescricaoGeral("");
      setProcessoIncorporacao("");
      setDocsSalvos([]);

      if (modoRateioInicial && opcoesFonte.length >= 2) {
        setParcelas([
          { fonteKey: opcoesFonte[0].key, custeioStr: "", capitalStr: "" },
          { fonteKey: opcoesFonte[1].key, custeioStr: "", capitalStr: "" },
        ]);
      } else {
        setParcelas([{ fonteKey: defaultKey, custeioStr: "", capitalStr: "" }]);
      }
    }
  }, [
    aberto,
    despesaEdicao,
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
        return { ...p, fonteKey: opcoesFonte[0]?.key || "RENDIMENTO" };
      })
    );
  }, [opcoesFonte, aberto, resultadoExtracao]);

  // Disparo automático quando o usuário completa os 3 cards num novo lançamento
  useEffect(() => {
    if (!aberto || despesaEdicao || analisando) return;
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
      toast.error(
        err?.response?.data?.message ||
          "Não foi possível verificar automaticamente o trimestre."
      );
    } finally {
      setVerificandoTrimestre(false);
    }
  }

  async function handleConfirmarMudancaTrimestre() {
    if (!modalDivergenciaTri) return;
    const { anoIdentificado, triIdentificado, dataBR, dataIso } =
      modalDivergenciaTri;

    // Caso 1: Modo Edição -> Persiste imediatamente a correção de trimestre no banco e muda a tela!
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
        toast.success(
          `Trimestre corrigido! Despesa transferida para o ${triIdentificado}º Trimestre/${anoIdentificado}.`
        );
        onFechar();
        return;
      } catch (err) {
        // Caso exija escolher outra portaria (ex.: mudança de ano), muda a tela e mantém aberto p/ ajuste
        if (onMudarTrimestreExercicio) {
          onMudarTrimestreExercicio(anoIdentificado, triIdentificado);
        }
        setModalDivergenciaTri(null);
        toast.error(
          err?.response?.data?.message ||
            "Ajuste a Portaria/campos e clique em Salvar Alterações para concluir."
        );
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
    toast.success(
      `Transferido para o ${triIdentificado}º Trimestre / ${anoIdentificado}!`
    );
  }

  function handleManterTrimestreAtual() {
    const triMantido = modalDivergenciaTri?.triAtual || trimestre;
    const anoMantido = modalDivergenciaTri?.anoAtual || exercicio;
    setModalDivergenciaTri(null);
    setDestacarCampoData(true);
    toast(
      `Mantido no ${triMantido}º Trimestre/${anoMantido}. Confira o campo Data Pagto se necessário.`,
      { icon: "ℹ️" }
    );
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
    setter((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleRemoverDocSalvo(doc) {
    if (
      !window.confirm(
        `Remover o anexo "${doc.nome_original}" deste lançamento?`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/api/financeiro/pdaf/documentos/${doc.id}`);
      setDocsSalvos((prev) => prev.filter((d) => d.id !== doc.id));
      toast.success("Anexo removido.");
      if (onSalvo) await onSalvo();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Erro ao remover anexo.");
    }
  }

  async function handleAbrirDocSalvo(doc) {
    try {
      await abrirDocumentoDossiePdaf(api, doc.id);
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Erro ao abrir documento."
      );
    }
  }

  async function executarAnaliseArquivos(
    listaOs = osFiles,
    listaNf = nfFiles,
    listaCp = cpFiles
  ) {
    if (listaOs.length + listaNf.length + listaCp.length === 0) {
      toast.error("Selecione ao menos um arquivo nos cards acima.");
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
          const atualKey =
            prev[0]?.fonteKey || opcoesFonte[0]?.key || "RENDIMENTO";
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

      // Verifica divergência de trimestre/exercício e aciona o Mini-Modal Prêmium!
      const comp = extrairCompetenciaDeDataIso(s.data_pagamento);
      if (
        comp &&
        (comp.ano !== Number(exercicio) || comp.trimestre !== Number(trimestre))
      ) {
        abrirMiniModalDivergencia(s.data_pagamento, exercicio, trimestre);
      } else {
        toast.success(
          "Dados extraídos e conciliados! Confira antes de confirmar."
        );
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          "Não foi possível extrair os dados automaticamente. Preencha manualmente abaixo."
      );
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
    const fallbackKey = opcoesFonte[0]?.key || "RENDIMENTO";
    setParcelas((prev) => [
      ...prev,
      { fonteKey: fallbackKey, custeioStr: "", capitalStr: "" },
    ]);
  }

  function removerParcelaRateio(idx) {
    if (parcelas.length <= 1) return;
    setParcelas((prev) => prev.filter((_, i) => i !== idx));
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

  async function handleSubmit(e) {
    e.preventDefault();
    if (!compra.trim() || !fornecedor.trim() || !descricaoGeral.trim()) {
      toast.error("Preencha Compra, Fornecedor e Descrição Geral.");
      return;
    }
    if (totalNota <= 0) {
      toast.error("Informe um valor maior que zero em Custeio e/ou Capital.");
      return;
    }

    const rateiosMontados = [];
    for (const p of parcelas) {
      const vc = parseMoedaInput(p.custeioStr);
      const vk = parseMoedaInput(p.capitalStr);
      if (vc + vk <= 0) {
        toast.error(
          "Todas as parcelas informadas devem ter valor maior que zero."
        );
        return;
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
              carimbo_nf: resultadoExtracao.carimbo_nf,
              conciliacao: resultadoExtracao.conciliacao,
              modelo_ia: resultadoExtracao.modelo_ia,
            }
          : null,
      };

      if (despesaEdicao?.id) {
        const unico = rateiosMontados[0];
        const bodyFinal = { ...basePayload, ...unico };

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
        toast.success("Despesa atualizada com sucesso!");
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
        toast.success(
          rateiosMontados.length > 1
            ? "Despesa rateada e dossiê registrados com sucesso!"
            : "Despesa registrada com sucesso!"
        );
      }

      if (onSalvo) await onSalvo();
      onFechar();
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

        setModalDuplicidade({
          aberto: true,
          conflitos: respData.duplicidades,
          cardOrigem: null,
        });
      } else {
        toast.error(respData?.message || "Erro ao salvar despesa.");
      }
    } finally {
      setSalvando(false);
    }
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

          {/* Linha 1: Compra, Data, Doc Fiscal, OS / 3 Orçamentos */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Compra *
              </label>
              <input
                type="text"
                value={compra}
                onChange={(e) => setCompra(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
              />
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
                  destacarCampoData
                    ? "border-2 border-amber-500 bg-amber-50/50 ring-2 ring-amber-200"
                    : "border border-slate-300"
                }`}
              />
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

          {/* Alocação por Portaria / Rendimentos (Suporta Rateio!) */}
          <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-900">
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
              {!despesaEdicao && (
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

            <div className="space-y-2.5">
              {parcelas.map((parc, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-white p-3 rounded-xl border border-slate-200"
                >
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Fonte / Portaria {parcelas.length > 1 ? `#${idx + 1}` : ""} *
                    </label>
                    <select
                      value={parc.fonteKey}
                      onChange={(e) =>
                        atualizarParcela(idx, "fonteKey", e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
                    >
                      {opcoesFonte.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-blue-800 mb-1">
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
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-bold text-right text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-3 flex items-center gap-1.5">
                    <div className="flex-1">
                      <label className="block text-[11px] font-bold text-emerald-800 mb-1">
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
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-bold text-right text-slate-900"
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
              ))}
            </div>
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
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-sm cursor-pointer"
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
                      A identificação automática localizou pagamento em{" "}
                      <strong className="font-extrabold text-slate-950">
                        {modalDivergenciaTri.dataBR}
                      </strong>
                      , data pertencente a um trimestre diferente do atual:
                    </p>

                    <div className="grid grid-cols-11 items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                      <div className="col-span-5 bg-white rounded-xl border border-slate-200 p-2.5 text-center">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Trimestre Atual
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
                          Identificado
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
                        <strong>{modalDivergenciaTri.anoIdentificado}</strong> é anterior ao Marco Zero do sistema (2025). Confira se a data lida no comprovante está correta.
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
                        {despesaEdicao?.id ? (
                          <>
                            Deseja corrigir agora e transferir esta despesa (com todo o seu dossiê anexado) para o{" "}
                            <strong className="text-slate-900">
                              {modalDivergenciaTri.triIdentificado}º Trimestre /{" "}
                              {modalDivergenciaTri.anoIdentificado}
                            </strong>
                            ?
                          </>
                        ) : (
                          <>
                            Deseja confirmar a identificação e transferir este lançamento (mantendo todos os arquivos e dados já extraídos) para o{" "}
                            <strong className="text-slate-900">
                              {modalDivergenciaTri.triIdentificado}º Trimestre /{" "}
                              {modalDivergenciaTri.anoIdentificado}
                            </strong>
                            ?
                          </>
                        )}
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
                              ? "Transferindo..."
                              : despesaEdicao?.id
                              ? `Sim, corrigir p/ ${modalDivergenciaTri.triIdentificado}º Tri/${modalDivergenciaTri.anoIdentificado}`
                              : `Sim, mudar p/ ${modalDivergenciaTri.triIdentificado}º Tri/${modalDivergenciaTri.anoIdentificado}`}
                          </button>
                        )}

                      <button
                        type="button"
                        disabled={aplicandoCorrecaoTri}
                        onClick={handleManterTrimestreAtual}
                        className="w-full sm:flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition cursor-pointer disabled:opacity-50"
                      >
                        Não, manter no {modalDivergenciaTri.triAtual}º Tri/
                        {modalDivergenciaTri.anoAtual}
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
      </div>
    </div>
  );
}
