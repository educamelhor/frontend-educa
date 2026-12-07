// src/features/financeiro/ModalRecursosPropriosPdaf.jsx
// ============================================================================
// Modal Prêmium — Ressarcimento / Recomposição com Recursos Próprios (PDAF / UEx)
// - Permite registrar devolução/aporte de recursos próprios em Custeio ou Capital
// - Competência (Exercício + Trimestre) derivada automaticamente da Data do Depósito
// - Recompõe Portaria/Emenda específica, Rendimentos ou rubrica própria no Ordinário
// - Importação de Comprovante (PDF / Imagem) com blindagem anti-duplicidade SHA-256
// - Zero alertas nativos de navegador ou toasts: 100% Mini-Modais Prêmium
// ============================================================================

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  XMarkIcon,
  BanknotesIcon,
  ArrowUpTrayIcon,
  DocumentTextIcon,
  CheckCircleIcon,
  EyeIcon,
  ShieldExclamationIcon,
  InformationCircleIcon,
  CalendarDaysIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import {
  formatBRL,
  formatDataBR,
  maskMoedaInput,
  numberToMoedaInput,
  parseMoedaInput,
  abrirDocumentoDossiePdaf,
} from "./financeiroUtils";

const ANO_MARCO_ZERO = 2025;

function extrairCompetenciaData(dataIso) {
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
  return { dataIso: s, ano, trimestre: Math.ceil(mes / 3) };
}

export default function ModalRecursosPropriosPdaf({
  aberto,
  onFechar,
  exercicio,
  trimestre = 1,
  portarias = [],
  todosTrimestres = null,
  itemEdicao = null,
  onSalvo,
}) {
  const [dataDeposito, setDataDeposito] = useState("");
  const [valorStr, setValorStr] = useState("");
  const [natureza, setNatureza] = useState("CUSTEIO");
  const [destinoKey, setDestinoKey] = useState("ORDINARIO_PROPRIO");
  const [motivo, setMotivo] = useState("");

  // Arquivos de Comprovante (novos locais + já salvos no servidor)
  const [cpFiles, setCpFiles] = useState([]);
  const [docsSalvos, setDocsSalvos] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [verificandoDup, setVerificandoDup] = useState(false);
  const [salvando, setSalvando] = useState(false);

  // Mini-Modais Prêmium (alertas, confirmações e bloqueio anti-duplicidade)
  const [modalMensagem, setModalMensagem] = useState(null);
  const [modalDuplicidade, setModalDuplicidade] = useState(null);

  const inputCpRef = useRef(null);

  const competenciaDeposito = useMemo(
    () => extrairCompetenciaData(dataDeposito),
    [dataDeposito]
  );
  const dataValida = Boolean(
    competenciaDeposito && competenciaDeposito.ano >= ANO_MARCO_ZERO
  );

  // Monta lista de destinos elegíveis conforme a Data do Depósito
  const opcoesDestino = useMemo(() => {
    const lista = [];
    const catalogadas = new Map();

    // Reúne portarias conhecidas do exercício (excluindo a rubrica automática REC-PROPRIOS/*)
    for (const p of portarias || []) {
      const pid = Number(p.id || p.portaria_id || 0);
      const num = String(p.numero_portaria || "");
      if (!pid || num.startsWith("REC-PROPRIOS/")) continue;
      const credEfetiva =
        p.data_pagamento_credito ||
        p.data_credito_efetiva ||
        (p.data_portaria &&
        Number(String(p.data_portaria).slice(0, 4)) <=
          Number(p.exercicio_origem || p.exercicio || exercicio)
          ? p.data_portaria
          : null);
      catalogadas.set(pid, {
        portaria_id: pid,
        tipo: p.tipo || "ORDINARIO",
        numero_portaria: num,
        eh_reprogramado: Boolean(p.eh_reprogramado),
        eh_transporte_anual: Boolean(p.eh_transporte_anual),
        ano_transporte_origem: p.ano_transporte_origem || null,
        data_credito_efetiva: credEfetiva ? String(credEfetiva).slice(0, 10) : null,
      });
    }

    if (todosTrimestres && typeof todosTrimestres === "object") {
      for (let t = 1; t <= 4; t++) {
        const tObj = todosTrimestres[t];
        for (const l of [
          ...(tObj?.ordinario?.linhas || []),
          ...(tObj?.emendas?.linhas || []),
        ]) {
          const pid = Number(l.portaria_id || 0);
          const num = String(l.numero_portaria || "");
          if (!pid || num.startsWith("REC-PROPRIOS/") || catalogadas.has(pid)) {
            continue;
          }
          catalogadas.set(pid, {
            portaria_id: pid,
            tipo: l.tipo || "ORDINARIO",
            numero_portaria: num,
            eh_reprogramado: Boolean(l.eh_reprogramado),
            eh_transporte_anual: Boolean(l.eh_transporte_anual),
            ano_transporte_origem: l.ano_transporte_origem || null,
            data_credito_efetiva: l.data_credito_efetiva || null,
          });
        }
      }
    }

    for (const item of catalogadas.values()) {
      if (
        dataValida &&
        item.data_credito_efetiva &&
        item.data_credito_efetiva > competenciaDeposito.dataIso
      ) {
        continue;
      }
      const prefixo = item.tipo === "EMENDA" ? "Emenda" : "Ordinário";
      const tagOrig = item.eh_transporte_anual
        ? ` [Saldo ${item.ano_transporte_origem || exercicio - 1}]`
        : item.eh_reprogramado
        ? " [Saldo 2024]"
        : "";
      const tagCred = item.data_credito_efetiva
        ? ` • Créd. ${formatDataBR(item.data_credito_efetiva)}`
        : "";
      lista.push({
        key: `PORT_${item.portaria_id}`,
        destino_tipo: "PORTARIA",
        portaria_id: item.portaria_id,
        label: `Recompor ${prefixo} • Portaria ${item.numero_portaria}${tagOrig}${tagCred}`,
      });
    }

    lista.push({
      key: "RENDIMENTO",
      destino_tipo: "RENDIMENTO",
      portaria_id: null,
      label: "Recompor Saldo de Rendimentos de Aplicação Financeira",
    });

    lista.push({
      key: "ORDINARIO_PROPRIO",
      destino_tipo: "ORDINARIO_PROPRIO",
      portaria_id: null,
      label: "Rubrica Própria: Recursos Próprios (bloco PDAF Ordinário)",
    });

    return lista;
  }, [portarias, todosTrimestres, exercicio, dataValida, competenciaDeposito]);

  useEffect(() => {
    if (!aberto) {
      setModalMensagem(null);
      setModalDuplicidade(null);
      setDragging(false);
      return;
    }

    setCpFiles([]);
    setModalMensagem(null);
    setModalDuplicidade(null);
    setVerificandoDup(false);

    if (itemEdicao) {
      setDataDeposito(itemEdicao.data_deposito || "");
      setValorStr(numberToMoedaInput(itemEdicao.valor));
      setNatureza(
        String(itemEdicao.natureza || "CUSTEIO").toUpperCase() === "CAPITAL"
          ? "CAPITAL"
          : "CUSTEIO"
      );
      const dtTipo = String(
        itemEdicao.destino_tipo || "ORDINARIO_PROPRIO"
      ).toUpperCase();
      if (dtTipo === "RENDIMENTO") {
        setDestinoKey("RENDIMENTO");
      } else if (dtTipo === "ORDINARIO_PROPRIO") {
        setDestinoKey("ORDINARIO_PROPRIO");
      } else if (itemEdicao.portaria_id) {
        setDestinoKey(`PORT_${itemEdicao.portaria_id}`);
      } else {
        setDestinoKey("ORDINARIO_PROPRIO");
      }
      setMotivo(itemEdicao.motivo || "");
      setDocsSalvos(
        Array.isArray(itemEdicao.documentos) ? itemEdicao.documentos : []
      );
    } else {
      setDataDeposito("");
      setValorStr("");
      setNatureza("CUSTEIO");
      setDestinoKey("ORDINARIO_PROPRIO");
      setMotivo("");
      setDocsSalvos([]);
    }
  }, [aberto, itemEdicao]);

  // Se o usuário mudar a Data do Depósito para antes do crédito de uma portaria selecionada,
  // reverte de forma limpa para Rubrica Própria
  useEffect(() => {
    if (!aberto || !dataValida) return;
    if (!opcoesDestino.some((o) => o.key === destinoKey)) {
      setDestinoKey(opcoesDestino[0]?.key || "ORDINARIO_PROPRIO");
    }
  }, [aberto, dataValida, opcoesDestino, destinoKey]);

  if (!aberto) return null;

  const valorNumerico = parseMoedaInput(valorStr);
  const divergeTrimestreTela = Boolean(
    dataValida &&
      (competenciaDeposito.ano !== Number(exercicio) ||
        competenciaDeposito.trimestre !== Number(trimestre))
  );

  function exibirAlerta({
    tipo = "ALERTA",
    titulo = "Atenção Contábil PDAF",
    mensagem = "",
  }) {
    setModalMensagem({
      aberto: true,
      modo: "MENSAGEM",
      tipo,
      titulo,
      mensagem,
    });
  }

  function exibirConfirmacao({
    titulo = "Confirmar Ação",
    mensagem = "",
    textoConfirmar = "Confirmar",
    onConfirmar = null,
  }) {
    setModalMensagem({
      aberto: true,
      modo: "CONFIRMACAO",
      tipo: "ALERTA",
      titulo,
      mensagem,
      textoConfirmar,
      onConfirmar,
    });
  }

  async function adicionarComprovantes(fileList) {
    const novos = Array.from(fileList || []);
    if (novos.length === 0) return;

    setVerificandoDup(true);
    try {
      const fd = new FormData();
      if (itemEdicao?.id) {
        fd.append("ignorar_recurso_proprio_id", String(itemEdicao.id));
      }
      novos.forEach((f) => fd.append("cp_files", f));

      const { data } = await api.post(
        "/api/financeiro/pdaf/documentos/verificar-duplicidade",
        fd,
        { timeout: 30000 }
      );

      if (
        data?.tem_duplicidade &&
        Array.isArray(data.duplicidades) &&
        data.duplicidades.length > 0
      ) {
        const nomesBloq = new Set(
          data.duplicidades.map((d) => String(d.nome_arquivo || "").trim())
        );
        const aprovados = novos.filter(
          (f) => !nomesBloq.has(String(f.name || "").trim())
        );
        if (aprovados.length > 0) {
          setCpFiles((prev) => {
            const mapa = new Map(prev.map((f) => [`${f.name}:${f.size}`, f]));
            for (const f of aprovados) mapa.set(`${f.name}:${f.size}`, f);
            return Array.from(mapa.values()).slice(0, 6);
          });
        }
        setModalDuplicidade({
          aberto: true,
          conflitos: data.duplicidades,
        });
        return;
      }
    } catch {
      // Caso haja oscilação de rede, a trava Zero-Trust do POST/PUT no backend protege o salvamento
    } finally {
      setVerificandoDup(false);
    }

    setCpFiles((prev) => {
      const mapa = new Map(prev.map((f) => [`${f.name}:${f.size}`, f]));
      for (const f of novos) mapa.set(`${f.name}:${f.size}`, f);
      return Array.from(mapa.values()).slice(0, 6);
    });
  }

  function removerComprovanteNovo(idx) {
    setCpFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleRemoverDocSalvo(doc) {
    exibirConfirmacao({
      titulo: "Remover Comprovante Anexado",
      mensagem: `Confirma remover o comprovante "${doc.nome_original}" deste registro?`,
      textoConfirmar: "Remover Comprovante",
      onConfirmar: async () => {
        try {
          await api.delete(`/api/financeiro/pdaf/documentos/${doc.id}`);
          setDocsSalvos((prev) => prev.filter((d) => d.id !== doc.id));
          if (onSalvo) await onSalvo();
        } catch (err) {
          exibirAlerta({
            tipo: "ERRO",
            titulo: "Erro ao Remover Comprovante",
            mensagem:
              err?.response?.data?.message ||
              "Não foi possível remover o comprovante.",
          });
        }
      },
    });
  }

  async function handleAbrirDocSalvo(doc) {
    try {
      await abrirDocumentoDossiePdaf(api, doc.id);
    } catch (err) {
      exibirAlerta({
        tipo: "ERRO",
        titulo: "Erro ao Abrir Comprovante",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível abrir o comprovante anexado.",
      });
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!competenciaDeposito) {
      exibirAlerta({
        titulo: "Data do Depósito Obrigatória",
        mensagem:
          "Informe a data em que o valor foi depositado/transferido para a conta bancária da Unidade Executora.",
      });
      return;
    }
    if (competenciaDeposito.ano < ANO_MARCO_ZERO) {
      exibirAlerta({
        titulo: `Data Anterior ao Marco Zero (${ANO_MARCO_ZERO})`,
        mensagem: `A data informada (${formatDataBR(
          competenciaDeposito.dataIso
        )}) é anterior ao Marco Zero do módulo (${ANO_MARCO_ZERO}).`,
      });
      return;
    }
    if (valorNumerico <= 0) {
      exibirAlerta({
        titulo: "Valor Ressarcido Obrigatório",
        mensagem:
          "Informe o valor em reais (maior que zero) depositado na conta da escola.",
      });
      return;
    }

    const optDestino = opcoesDestino.find((o) => o.key === destinoKey);
    if (!optDestino) {
      exibirAlerta({
        titulo: "Selecione a Fonte Recomposta",
        mensagem:
          "Escolha qual Portaria, Emenda, Rendimento ou Rubrica de Recursos Próprios receberá este valor.",
      });
      return;
    }

    if (motivo.trim().length < 5) {
      exibirAlerta({
        titulo: "Motivo do Ressarcimento Obrigatório",
        mensagem:
          "Relate de forma clara o motivo da recomposição (ex.: devolução de diferença paga a maior na Compra 08, cobertura de tarifa/encargo, etc.).",
      });
      return;
    }

    if (docsSalvos.length + cpFiles.length === 0) {
      exibirAlerta({
        titulo: "Comprovante Bancário Obrigatório",
        mensagem:
          "Importe o comprovante do depósito/PIX/transferência bancária na conta da UEx para respaldar a auditoria da UNIAG.",
      });
      return;
    }

    const payload = {
      data_deposito: competenciaDeposito.dataIso,
      valor: valorNumerico,
      natureza,
      destino_tipo: optDestino.destino_tipo,
      portaria_id: optDestino.portaria_id,
      motivo: motivo.trim(),
    };

    setSalvando(true);
    try {
      let resp;
      if (cpFiles.length > 0) {
        const fd = new FormData();
        fd.append("payload_json", JSON.stringify(payload));
        cpFiles.forEach((f) => fd.append("cp_files", f));
        if (itemEdicao?.id) {
          resp = await api.put(
            `/api/financeiro/pdaf/recursos-proprios/${itemEdicao.id}`,
            fd,
            { timeout: 60000 }
          );
        } else {
          resp = await api.post("/api/financeiro/pdaf/recursos-proprios", fd, {
            timeout: 60000,
          });
        }
      } else if (itemEdicao?.id) {
        resp = await api.put(
          `/api/financeiro/pdaf/recursos-proprios/${itemEdicao.id}`,
          payload
        );
      } else {
        resp = await api.post("/api/financeiro/pdaf/recursos-proprios", payload);
      }

      const anoDestino = Number(
        resp?.data?.exercicio || competenciaDeposito.ano
      );
      const triDestino = Number(
        resp?.data?.trimestre || competenciaDeposito.trimestre
      );

      if (onSalvo) {
        await onSalvo({ exercicio: anoDestino, trimestre: triDestino });
      }
      onFechar();
    } catch (err) {
      const respData = err?.response?.data;
      if (
        err?.response?.status === 409 &&
        respData?.code === "DOCUMENTO_DUPLICADO" &&
        Array.isArray(respData.duplicidades) &&
        respData.duplicidades.length > 0
      ) {
        setCpFiles([]);
        setModalDuplicidade({
          aberto: true,
          conflitos: respData.duplicidades,
        });
      } else {
        exibirAlerta({
          tipo: "ERRO",
          titulo: "Não Foi Possível Registrar o Ressarcimento",
          mensagem:
            respData?.message ||
            "Erro ao salvar ressarcimento com Recursos Próprios.",
        });
      }
    } finally {
      setSalvando(false);
    }
  }

  const temComprovante = docsSalvos.length + cpFiles.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[93vh] flex flex-col overflow-hidden relative">
        {/* Cabeçalho Prêmium */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-950 via-blue-900 to-teal-800 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <BanknotesIcon className="w-6 h-6 text-emerald-200" />
            </div>
            <div>
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-teal-200">
                PDAF • Recomposição &amp; Ressarcimento à Conta da UEx
              </span>
              <h2 className="text-lg font-extrabold leading-tight">
                {itemEdicao
                  ? "Editar Ressarcimento — Recursos Próprios"
                  : "Registrar Recursos Próprios"}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            title="Fechar"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1"
        >
          {/* Nota Executiva */}
          <div className="rounded-xl bg-blue-50/70 border border-blue-200 px-4 py-3 text-xs text-slate-700 leading-relaxed">
            Utilize este registro quando houver{" "}
            <strong className="text-blue-950">
              devolução ou recomposição de valor na conta bancária do PDAF
            </strong>{" "}
            (ex.: diferença paga a maior, glosa ou tarifa indevida). O valor é
            acrescentado automaticamente ao trimestre da data do depósito e à
            modalidade selecionada (<strong>Custeio</strong> ou{" "}
            <strong>Capital</strong>), com transporte automático para os
            trimestres seguintes.
          </div>

          {/* Linha 1: Data do Depósito + Valor + Modalidade (Custeio / Capital) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Data do Depósito *
              </label>
              <input
                type="date"
                value={dataDeposito}
                min={`${ANO_MARCO_ZERO}-01-01`}
                onChange={(e) => setDataDeposito(e.target.value)}
                required
                className={`w-full rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none ${
                  divergeTrimestreTela
                    ? "border-2 border-amber-500 bg-amber-50/50"
                    : "border border-slate-300 focus:border-blue-600"
                }`}
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Valor Ressarcido (R$) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={valorStr}
                onChange={(e) => setValorStr(maskMoedaInput(e.target.value))}
                placeholder="0,00"
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-extrabold text-right text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Modalidade *
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNatureza("CUSTEIO")}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                    natureza === "CUSTEIO"
                      ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-blue-50"
                  }`}
                >
                  Custeio
                </button>
                <button
                  type="button"
                  onClick={() => setNatureza("CAPITAL")}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                    natureza === "CAPITAL"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-emerald-50"
                  }`}
                >
                  Capital
                </button>
              </div>
            </div>
          </div>

          {/* Selo automático de competência trimestral pela Data do Depósito */}
          {dataValida && (
            <div
              className={`rounded-xl border px-3.5 py-2 flex items-center gap-2 text-xs ${
                divergeTrimestreTela
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : "bg-emerald-50/70 border-emerald-200 text-emerald-950"
              }`}
            >
              <CalendarDaysIcon
                className={`w-4 h-4 shrink-0 ${
                  divergeTrimestreTela ? "text-amber-700" : "text-emerald-700"
                }`}
              />
              {divergeTrimestreTela ? (
                <span>
                  Depósito em{" "}
                  <strong>{formatDataBR(competenciaDeposito.dataIso)}</strong> →
                  será alocado automaticamente no{" "}
                  <strong>
                    {competenciaDeposito.trimestre}º Trimestre/
                    {competenciaDeposito.ano}
                  </strong>{" "}
                  e transportado para os trimestres seguintes.
                </span>
              ) : (
                <span>
                  Competência confirmada:{" "}
                  <strong>
                    {competenciaDeposito.trimestre}º Trimestre/
                    {competenciaDeposito.ano}
                  </strong>{" "}
                  • Modalidade{" "}
                  <strong>
                    {natureza === "CAPITAL" ? "Capital" : "Custeio"}
                  </strong>
                  .
                </span>
              )}
            </div>
          )}

          {/* Linha 2: Fonte / Portaria Recomposta */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Fonte Recomposta no Motor Contábil &amp; Planilha SEI *
            </label>
            {!dataValida ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                Informe primeiro a <strong>Data do Depósito</strong> acima para
                listar as Portarias/Fontes já creditadas até aquela data.
              </div>
            ) : (
              <select
                value={destinoKey}
                onChange={(e) => setDestinoKey(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-900 focus:border-blue-600 focus:outline-none cursor-pointer"
              >
                {opcoesDestino.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Linha 3: Relato do Motivo */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Motivo / Relato do Ressarcimento *
            </label>
            <textarea
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Descreva o motivo do ressarcimento (ex.: devolução de diferença paga a maior na Compra 08, ressarcimento de encargo/tarifa bancária, etc.)..."
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {/* Linha 4: Card de Importação do Comprovante Bancário */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              adicionarComprovantes(e.dataTransfer?.files);
            }}
            className={`rounded-xl border-2 p-3.5 transition ${
              dragging
                ? "border-blue-500 bg-blue-50"
                : temComprovante
                ? "border-emerald-300 bg-emerald-50/40"
                : "border-dashed border-slate-300 bg-slate-50/60 hover:border-blue-400"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-800">
                  Documento Comprobatório Obrigatório
                </span>
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  Comprovante de Depósito / PIX / Transferência na Conta da UEx *
                </h4>
                <p className="text-[11px] text-slate-500">
                  Arraste o PDF ou imagem do comprovante bancário ou clique em
                  Importar Comprovante.
                </p>
              </div>

              <div>
                <input
                  ref={inputCpRef}
                  type="file"
                  multiple
                  accept=".pdf,image/*"
                  onChange={(e) => {
                    adicionarComprovantes(e.target.files);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={verificandoDup}
                  onClick={() => inputCpRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-white hover:bg-blue-600 text-blue-900 hover:text-white border border-blue-300 shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  <ArrowUpTrayIcon className="w-4 h-4" />
                  {verificandoDup
                    ? "Verificando..."
                    : temComprovante
                    ? "Adicionar / Trocar Comprovante"
                    : "Importar Comprovante"}
                </button>
              </div>
            </div>

            {/* Comprovantes já salvos no servidor */}
            {docsSalvos.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {docsSalvos.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleAbrirDocSalvo(doc)}
                      className="flex items-center gap-1.5 text-emerald-900 hover:underline truncate font-semibold cursor-pointer"
                      title={`Abrir ${doc.nome_original}`}
                    >
                      <EyeIcon className="w-4 h-4 shrink-0 text-emerald-700" />
                      <span className="truncate">{doc.nome_original}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoverDocSalvo(doc)}
                      className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                      title="Remover comprovante"
                    >
                      <XMarkIcon className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Novos comprovantes selecionados localmente */}
            {cpFiles.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {cpFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between gap-2 bg-white border border-blue-200 rounded-lg px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5 truncate text-slate-800 font-semibold">
                      <DocumentTextIcon className="w-4 h-4 shrink-0 text-blue-600" />
                      <span className="truncate" title={f.name}>
                        {f.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removerComprovanteNovo(idx)}
                      className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                      title="Remover arquivo"
                    >
                      <XMarkIcon className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Rodapé */}
          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <div className="text-xs text-slate-600">
              Crédito a recompor:{" "}
              <strong className="text-slate-900 text-base">
                {formatBRL(valorNumerico)}
              </strong>{" "}
              <span
                className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  natureza === "CAPITAL"
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-blue-100 text-blue-900"
                }`}
              >
                {natureza === "CAPITAL" ? "Capital" : "Custeio"}
              </span>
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
                disabled={salvando || verificandoDup}
                className="px-5 py-2 rounded-xl text-sm font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 shadow-sm transition cursor-pointer"
              >
                {salvando
                  ? "Salvando..."
                  : itemEdicao
                  ? "Salvar Alterações"
                  : "Confirmar Recursos Próprios"}
              </button>
            </div>
          </div>
        </form>

        {/* Modal Prêmium Anti-Duplicidade de Comprovante */}
        {modalDuplicidade?.aberto &&
          Array.isArray(modalDuplicidade.conflitos) &&
          modalDuplicidade.conflitos.length > 0 && (() => {
            const principal = modalDuplicidade.conflitos[0];
            const vinculo = principal?.vinculo || {};
            return (
              <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
                <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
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
                          Comprovante Já Vinculado
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModalDuplicidade(null)}
                      className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                    >
                      <XMarkIcon className="w-4 h-4 text-white" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-950 space-y-1">
                      <div className="font-extrabold truncate">
                        {principal.nome_arquivo}
                      </div>
                      <p className="leading-relaxed">{principal.motivo}</p>
                    </div>

                    {vinculo?.exercicio && (
                      <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                        <div className="bg-white rounded-lg border border-slate-200 p-2">
                          <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                            Ano
                          </span>
                          <strong className="text-sm font-extrabold text-blue-950">
                            {vinculo.exercicio}
                          </strong>
                        </div>
                        <div className="bg-white rounded-lg border border-slate-200 p-2">
                          <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                            Trimestre
                          </span>
                          <strong className="text-sm font-extrabold text-blue-950">
                            {vinculo.trimestre}º Tri
                          </strong>
                        </div>
                        <div className="bg-amber-50 rounded-lg border border-amber-300 p-2">
                          <span className="block text-[10px] font-extrabold uppercase text-amber-800">
                            Vínculo
                          </span>
                          <strong className="text-sm font-extrabold text-amber-950">
                            {vinculo.compra || "Registrado"}
                          </strong>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setModalDuplicidade(null);
                        inputCpRef.current?.click();
                      }}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-blue-700 hover:bg-blue-800 shadow-sm transition cursor-pointer"
                    >
                      Selecionar Outro Comprovante
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

        {/* Mini-Modal Prêmium de Mensagens e Confirmações */}
        {modalMensagem?.aberto && (
          <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
              <div
                className={`px-5 py-4 text-white flex items-center justify-between ${
                  modalMensagem.tipo === "ERRO"
                    ? "bg-gradient-to-r from-rose-700 via-rose-600 to-red-600"
                    : modalMensagem.tipo === "SUCESSO"
                    ? "bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600"
                    : "bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    {modalMensagem.tipo === "ERRO" ? (
                      <ShieldExclamationIcon className="w-6 h-6 text-white" />
                    ) : modalMensagem.tipo === "SUCESSO" ? (
                      <CheckCircleIcon className="w-6 h-6 text-white" />
                    ) : (
                      <InformationCircleIcon className="w-6 h-6 text-white" />
                    )}
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                      Recursos Próprios • PDAF
                    </span>
                    <h3 className="text-base font-extrabold leading-tight">
                      {modalMensagem.titulo}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalMensagem(null)}
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <XMarkIcon className="w-4 h-4 text-white" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {modalMensagem.mensagem}
                </p>

                {modalMensagem.modo === "CONFIRMACAO" ? (
                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setModalMensagem(null)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const fn = modalMensagem.onConfirmar;
                        setModalMensagem(null);
                        if (fn) await fn();
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition cursor-pointer"
                    >
                      {modalMensagem.textoConfirmar || "Confirmar"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setModalMensagem(null)}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white shadow-sm transition cursor-pointer ${
                      modalMensagem.tipo === "ERRO"
                        ? "bg-rose-600 hover:bg-rose-700"
                        : "bg-amber-600 hover:bg-amber-700"
                    }`}
                  >
                    Entendi
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
