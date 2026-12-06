// src/features/financeiro/ModalDespesaPdaf.jsx
// ============================================================================
// Modal Clean — Lançamento Automatizado por 3 Documentos (OS + NF c/ Carimbo + CP)
// - Extração automática híbrida + Leitura Óptica do Carimbo PDAF na Nota Fiscal
// - Conciliação cruzada (CNPJ, Valores, Datas e Vínculo Automático de Portaria)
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
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import {
  formatBRL,
  maskMoedaInput,
  numberToMoedaInput,
  parseMoedaInput,
  maskCpfCnpj,
  sugerirProximaCompra,
  abrirDocumentoDossiePdaf,
} from "./financeiroUtils";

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

export default function ModalDespesaPdaf({
  aberto,
  onFechar,
  exercicio,
  trimestre = 1,
  dadosTrimestre = null,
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

  const ultimaAssinaturaAnalisadaRef = useRef("");
  const inputOsRef = useRef(null);
  const inputNfRef = useRef(null);
  const inputCpRef = useRef(null);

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
        label: `Emenda • ${p.numero_portaria}${tagOrigem} (Disp. Cust: ${formatBRL(
          p.saldo_custeio
        )} | Cap: ${formatBRL(p.saldo_capital)})`,
        saldo_custeio: Number(p.saldo_custeio || 0),
        saldo_capital: Number(p.saldo_capital || 0),
      });
    }
    const saldoRend = Number(dadosTrimestre?.rendimentos?.saldo_final || 0);
    lista.push({
      key: "RENDIMENTO",
      fonte_recurso: "RENDIMENTO",
      portaria_id: null,
      label: `Rendimentos de Aplicação (Disp.: ${formatBRL(saldoRend)})`,
      saldo_custeio: saldoRend,
      saldo_capital: saldoRend,
    });
    return lista;
  }, [dadosTrimestre, exercicio]);

  useEffect(() => {
    if (!aberto) return;
    const defaultKey = opcoesFonte[0]?.key || "RENDIMENTO";

    setOsFiles([]);
    setNfFiles([]);
    setCpFiles([]);
    setAnalisando(false);
    setResultadoExtracao(null);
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

  function adicionarArquivosCard(tipo, fileList) {
    const novos = Array.from(fileList || []);
    if (novos.length === 0) return;

    const setter =
      tipo === "OS"
        ? setOsFiles
        : tipo === "NF"
        ? setNfFiles
        : setCpFiles;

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
      listaOs.forEach((f) => fd.append("os_files", f));
      listaNf.forEach((f) => fd.append("nf_files", f));
      listaCp.forEach((f) => fd.append("cp_files", f));

      const { data } = await api.post(
        "/api/financeiro/pdaf/despesas/analisar-arquivos",
        fd,
        { timeout: 90000 }
      );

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
      const chavePortariaCarimbo = s.portaria_id
        ? `PORT_${s.portaria_id}`
        : null;
      const temPortariaNaLista =
        chavePortariaCarimbo &&
        opcoesFonte.some((o) => o.key === chavePortariaCarimbo);

      setParcelas((prev) => {
        if (prev.length <= 1) {
          const atualKey = prev[0]?.fonteKey || opcoesFonte[0]?.key || "RENDIMENTO";
          return [
            {
              fonteKey: temPortariaNaLista ? chavePortariaCarimbo : atualKey,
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
        // Modo rateio com 2+ parcelas: preenche a 1ª parcela se ainda estiver vazia
        const primeiraVazia =
          !parseMoedaInput(prev[0]?.custeioStr) &&
          !parseMoedaInput(prev[0]?.capitalStr);
        if (!primeiraVazia) return prev;
        const copia = [...prev];
        copia[0] = {
          ...copia[0],
          fonteKey: temPortariaNaLista ? chavePortariaCarimbo : copia[0].fonteKey,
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

      toast.success("Dados extraídos e conciliados! Confira antes de confirmar.");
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
      toast.error(err?.response?.data?.message || "Erro ao salvar despesa.");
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
            onClick={() => inputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 transition cursor-pointer"
          >
            <ArrowUpTrayIcon className="w-3.5 h-3.5" />
            {temAlgum ? "Adicionar / Trocar" : "Importar Arquivo"}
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
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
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

              {totalNovosArquivos > 0 && (
                <button
                  type="button"
                  disabled={analisando}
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
                    return (
                      <div
                        key={`${item.codigo}-${idx}`}
                        className={`rounded-xl px-3 py-2 text-xs border flex items-start gap-2 ${
                          isErro
                            ? "bg-rose-50 text-rose-900 border-rose-200"
                            : isOk
                            ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                            : "bg-amber-50 text-amber-900 border-amber-200"
                        }`}
                      >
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
                type="date"
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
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
      </div>
    </div>
  );
}
