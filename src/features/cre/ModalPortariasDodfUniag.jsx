// src/features/cre/ModalPortariasDodfUniag.jsx
// ============================================================================
// EDUCA.MELHOR — Modal Prêmium de Portarias Oficiais do DODF (UNIAG / CRE)
// - Chefia da UNIAG importa o PDF oficial do Diário Oficial do Distrito Federal;
// - O motor extrai automaticamente todas as Portarias PDAF (Ordinário e Emendas)
//   e vincula as cotas às escolas da Regional (ex.: CEF 04 DE PLANALTINA -> CEF04-CCMDF);
// - Acompanha em tempo real quais escolas já receberam o crédito no BRB vs
//   quais ainda aguardam tramitação do processo SEI de liberação.
// ============================================================================

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  XMarkIcon,
  DocumentArrowUpIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  TrashIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DocumentTextIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import { formatBRL, formatDataBR } from "../financeiro/financeiroUtils";

const SITUACAO_UEX_BADGE = {
  CREDITADA_CONFORME: {
    label: "Creditada no BRB • 100% conforme",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-300",
  },
  AGUARDANDO_LIBERACAO_SEI: {
    label: "Aguardando liberação SEI / depósito BRB",
    cls: "bg-sky-50 text-sky-800 border-sky-300",
  },
  DIVERGENCIA_VALOR: {
    label: "Divergência DODF × lançamento UEx",
    cls: "bg-rose-50 text-rose-800 border-rose-300",
  },
  SEM_VINCULO_PORTAL: {
    label: "UE ainda não cadastrada no portal",
    cls: "bg-slate-100 text-slate-600 border-slate-300",
  },
};

export default function ModalPortariasDodfUniag({
  aberto,
  onFechar,
  exercicio,
  ehChefia = false,
  regionalNome = "",
  onAtualizado,
}) {
  const fileInputRef = useRef(null);
  const [exercicioFiltro, setExercicioFiltro] = useState(Number(exercicio) || new Date().getFullYear());
  const [portariasSalvas, setPortariasSalvas] = useState([]);
  const [carregandoLista, setCarregandoLista] = useState(false);
  const [expandidaId, setExpandidaId] = useState(null);

  // Fluxo de upload e prévia do PDF do DODF
  const [analisandoPdf, setAnalisandoPdf] = useState(false);
  const [previa, setPrevia] = useState(null);
  const [confirmando, setConfirmando] = useState(false);

  // Mensagem / confirmação prêmium interna (zero alert/confirm de navegador)
  const [avisoModal, setAvisoModal] = useState(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState(null);
  const [excluindoId, setExcluindoId] = useState(null);

  const carregarLista = useCallback(async (anoAlvo = exercicioFiltro) => {
    if (!aberto) return;
    setCarregandoLista(true);
    try {
      const { data } = await api.get("/api/cre/uniag/portarias-dodf", {
        params: { exercicio: anoAlvo },
      });
      if (data?.ok) {
        setPortariasSalvas(Array.isArray(data.portarias) ? data.portarias : []);
      }
    } catch (err) {
      setAvisoModal({
        tipo: "ERRO",
        titulo: "Erro ao Carregar Portarias do DODF",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível consultar as portarias oficiais da Regional.",
      });
    } finally {
      setCarregandoLista(false);
    }
  }, [aberto, exercicioFiltro]);

  useEffect(() => {
    if (aberto) {
      setExercicioFiltro(Number(exercicio) || new Date().getFullYear());
      setPrevia(null);
      setAvisoModal(null);
      setConfirmarExclusao(null);
    }
  }, [aberto, exercicio]);

  useEffect(() => {
    if (aberto) {
      carregarLista(exercicioFiltro);
    }
  }, [aberto, exercicioFiltro, carregarLista]);

  if (!aberto) return null;

  async function handleSelecionarPdf(e) {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = "";
    if (!file) return;

    setAnalisandoPdf(true);
    setAvisoModal(null);
    try {
      const fd = new FormData();
      fd.append("arquivo", file);
      const { data } = await api.post(
        "/api/cre/uniag/portarias-dodf/analisar-pdf",
        fd,
        { timeout: 60000 }
      );
      if (data?.ok) {
        setPrevia({
          arquivo_nome: data.arquivo_nome || file.name,
          sha256_pdf: data.sha256_pdf || null,
          paginas_lidas: data.paginas_lidas || 0,
          escolas_disponiveis: Array.isArray(data.escolas_disponiveis)
            ? data.escolas_disponiveis
            : [],
          portarias: (data.portarias_com_cotas_na_regional || []).map((p) => ({
            ...p,
            selecionada: true,
          })),
        });
      }
    } catch (err) {
      setAvisoModal({
        tipo: "ERRO",
        titulo: "Não Foi Possível Extrair Portarias deste PDF",
        mensagem:
          err?.response?.data?.message ||
          "Verifique se o arquivo enviado é a página oficial em PDF do Diário Oficial do Distrito Federal (DODF).",
      });
    } finally {
      setAnalisandoPdf(false);
    }
  }

  function handleAlterarVinculoCota(pIdx, cIdx, novoEscolaId) {
    setPrevia((prev) => {
      if (!prev) return prev;
      const novasPortarias = prev.portarias.map((p, i) => {
        if (i !== pIdx) return p;
        const novasCotas = p.cotas_regional.map((c, j) => {
          if (j !== cIdx) return c;
          const idNum = novoEscolaId ? Number(novoEscolaId) : null;
          const esc = prev.escolas_disponiveis.find((x) => x.id === idNum);
          return {
            ...c,
            escola_id: idNum,
            escola_apelido: esc ? esc.label : null,
          };
        });
        return { ...p, cotas_regional: novasCotas };
      });
      return { ...prev, portarias: novasPortarias };
    });
  }

  async function handleConfirmarImportacao() {
    if (!previa) return;
    const escolhidas = previa.portarias.filter((p) => p.selecionada);
    if (escolhidas.length === 0) {
      setAvisoModal({
        tipo: "ALERTA",
        titulo: "Selecione ao Menos uma Portaria",
        mensagem: "Marque ao menos uma Portaria extraída do DODF para gravar na base oficial da Regional.",
      });
      return;
    }

    setConfirmando(true);
    try {
      const { data } = await api.post("/api/cre/uniag/portarias-dodf/confirmar", {
        arquivo_nome: previa.arquivo_nome,
        sha256_pdf: previa.sha256_pdf,
        portarias: escolhidas,
      });
      const anoImportado = Number(escolhidas[0]?.exercicio) || exercicioFiltro;
      setPrevia(null);
      setExercicioFiltro(anoImportado);
      setAvisoModal({
        tipo: "SUCESSO",
        titulo: "Portaria(s) Oficial(is) Registrada(s)",
        mensagem:
          data?.message ||
          "As cotas do DODF foram salvas e já estão ativas no cruzamento automático de todas as escolas da Regional.",
      });
      await carregarLista(anoImportado);
      if (onAtualizado) onAtualizado();
    } catch (err) {
      setAvisoModal({
        tipo: "ERRO",
        titulo: "Falha ao Salvar Portarias do DODF",
        mensagem:
          err?.response?.data?.message ||
          "Ocorreu um erro ao registrar as cotas oficiais no banco de dados.",
      });
    } finally {
      setConfirmando(false);
    }
  }

  async function executarExclusaoPortaria(portaria) {
    setExcluindoId(portaria.id);
    try {
      await api.delete(`/api/cre/uniag/portarias-dodf/${portaria.id}`);
      setConfirmarExclusao(null);
      await carregarLista();
      if (onAtualizado) onAtualizado();
    } catch (err) {
      setConfirmarExclusao(null);
      setAvisoModal({
        tipo: "ERRO",
        titulo: "Erro ao Remover Portaria",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível remover esta Portaria da base da Regional.",
      });
    } finally {
      setExcluindoId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Cabeçalho Institucional Prêmium */}
        <div className="bg-gradient-to-r from-violet-950 via-violet-900 to-indigo-900 px-6 py-4 text-white flex items-center justify-between gap-4 shrink-0">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-violet-200">
              Base Oficial do Diário Oficial (DODF) • {regionalNome || "CRE / UNIAG"} • Exercício {exercicio}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold">
              Portarias de Descentralização PDAF &amp; Emendas Parlamentares
            </h2>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo Rolável */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Alerta / Feedback Prêmium */}
          {avisoModal && (
            <div
              className={`rounded-xl p-4 border flex items-start justify-between gap-3 ${
                avisoModal.tipo === "SUCESSO"
                  ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                  : avisoModal.tipo === "ERRO"
                  ? "bg-rose-50 border-rose-300 text-rose-950"
                  : "bg-amber-50 border-amber-300 text-amber-950"
              }`}
            >
              <div className="space-y-0.5 text-xs sm:text-sm">
                <div className="font-extrabold">{avisoModal.titulo}</div>
                <div>{avisoModal.mensagem}</div>
              </div>
              <button
                type="button"
                onClick={() => setAvisoModal(null)}
                className="text-xs font-bold underline shrink-0 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          )}

          {/* Área de Importação de PDF do DODF (Exclusiva da Chefia da UNIAG) */}
          {ehChefia && (
            <div className="rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-extrabold text-violet-950 flex items-center gap-2">
                  <DocumentArrowUpIcon className="w-5 h-5 text-violet-700" />
                  <span>Importar Publicação Oficial do DODF (.pdf)</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Envie o PDF da página ou edição do Diário Oficial do DF. O motor identifica automaticamente as Portarias da SEEDF (Ordinário e Emendas), separa as colunas de Custeio e Capital e vincula os valores destinados a cada escola desta Regional.
                </p>
              </div>

              <div className="shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleSelecionarPdf}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={analisandoPdf}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-sm transition cursor-pointer"
                >
                  {analisandoPdf ? "Lendo PDF do DODF..." : "Selecionar PDF do DODF"}
                </button>
              </div>
            </div>
          )}

          {/* Prévia Interativa do PDF Recém-Lido */}
          {previa && (
            <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/40 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                    Leitura Concluída • {previa.arquivo_nome} ({previa.paginas_lidas} pág.)
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {previa.portarias.length} Portaria(s) com recursos para esta Regional identificada(s)
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrevia(null)}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={confirmando}
                    onClick={handleConfirmarImportacao}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-sm cursor-pointer"
                  >
                    {confirmando ? "Gravando Cotas..." : "Confirmar e Ativar Cruzamento"}
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {previa.portarias.map((p, pIdx) => (
                  <div
                    key={p.numero_portaria}
                    className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.selecionada}
                          onChange={(e) =>
                            setPrevia((prev) => ({
                              ...prev,
                              portarias: prev.portarias.map((item, idx) =>
                                idx === pIdx ? { ...item, selecionada: e.target.checked } : item
                              ),
                            }))
                          }
                          className="w-4 h-4 rounded text-emerald-600"
                        />
                        <span className="text-sm font-extrabold text-slate-900">
                          Portaria nº {p.numero_portaria}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            p.tipo === "EMENDA"
                              ? "bg-violet-50 text-violet-800 border-violet-200"
                              : "bg-blue-50 text-blue-800 border-blue-200"
                          }`}
                        >
                          {p.tipo === "EMENDA" ? "Emenda Parlamentar" : "PDAF Ordinário"}
                        </span>
                        <span className="text-xs text-slate-500">
                          Publicação: {formatDataBR(p.data_portaria)} • Exercício {p.exercicio}
                        </span>
                      </label>

                      <div className="text-xs font-extrabold text-emerald-900">
                        {p.cotas_regional.length} unidade(s) na CRE • Total:{" "}
                        {formatBRL(p.valor_total_regional)}
                      </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[10px]">
                            <th className="py-2 px-3">Nome no DODF</th>
                            <th className="py-2 px-3">Vínculo no Portal Educa.Melhor</th>
                            <th className="py-2 px-3 text-right">Custeio</th>
                            <th className="py-2 px-3 text-right">Capital</th>
                            <th className="py-2 px-3 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {p.cotas_regional.map((c, cIdx) => (
                            <tr key={`${c.nome_dodf}_${cIdx}`} className="hover:bg-slate-50">
                              <td className="py-1.5 px-3 font-semibold text-slate-800">
                                {c.nome_dodf}
                              </td>
                              <td className="py-1.5 px-3">
                                <select
                                  value={c.escola_id || ""}
                                  onChange={(e) =>
                                    handleAlterarVinculoCota(pIdx, cIdx, e.target.value)
                                  }
                                  className={`rounded-lg border px-2 py-1 text-xs font-semibold max-w-[230px] ${
                                    c.escola_id
                                      ? "border-emerald-300 bg-emerald-50/70 text-emerald-950"
                                      : "border-slate-300 bg-white text-slate-500"
                                  }`}
                                >
                                  <option value="">— Ainda não cadastrada no portal —</option>
                                  {previa.escolas_disponiveis.map((esc) => (
                                    <option key={esc.id} value={esc.id}>
                                      {esc.eh_uex_regional ? "🏛️ " : "🏫 "}
                                      {esc.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono">
                                {formatBRL(c.valor_custeio)}
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono">
                                {formatBRL(c.valor_capital)}
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-900">
                                {formatBRL(c.valor_total)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lista de Portarias do DODF Já Ativas no Exercício */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Portarias Oficiais Registradas na Regional
                </h3>
                <select
                  value={exercicioFiltro}
                  onChange={(e) => setExercicioFiltro(Number(e.target.value))}
                  aria-label="Exercício das Portarias Registradas"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-extrabold text-violet-950 focus:outline-none focus:ring-2 focus:ring-violet-500 cursor-pointer"
                >
                  {Array.from(
                    new Set([
                      new Date().getFullYear() + 1,
                      new Date().getFullYear(),
                      new Date().getFullYear() - 1,
                      2025,
                      Number(exercicio) || 2026,
                      exercicioFiltro,
                    ])
                  )
                    .sort((a, b) => b - a)
                    .map((anoOpt) => (
                      <option key={anoOpt} value={anoOpt}>
                        Exercício {anoOpt}
                      </option>
                    ))}
                </select>
              </div>
              <span className="text-xs font-bold text-slate-600">
                {portariasSalvas.length} portaria(s)
              </span>
            </div>

            {carregandoLista ? (
              <div className="py-8 text-center text-sm text-slate-500">
                Carregando base oficial de portarias...
              </div>
            ) : portariasSalvas.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs sm:text-sm text-slate-500">
                Nenhuma Portaria do DODF foi importada para o exercício de {exercicioFiltro} até o momento.
              </div>
            ) : (
              <div className="space-y-3">
                {portariasSalvas.map((p) => {
                  const aberta = expandidaId === p.id;
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
                    >
                      <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <DocumentTextIcon className="w-4 h-4 text-violet-700" />
                            <span className="text-sm font-extrabold text-slate-900">
                              Portaria nº {p.numero_portaria}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                p.tipo === "EMENDA"
                                  ? "bg-violet-50 text-violet-800 border-violet-200"
                                  : "bg-blue-50 text-blue-800 border-blue-200"
                              }`}
                            >
                              {p.tipo === "EMENDA" ? "Emenda Parlamentar" : "PDAF Ordinário"}
                            </span>
                            <span className="text-xs text-slate-500">
                              DODF: {formatDataBR(p.data_portaria)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                            <span className="text-slate-700">
                              Total CRE: {formatBRL(p.valor_total_regional)} ({p.total_unidades_regional} UEs)
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircleIcon className="w-3.5 h-3.5" />
                              {p.creditadas_conforme} creditada(s) no BRB
                            </span>
                            {p.aguardando_sei > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200">
                                <ClockIcon className="w-3.5 h-3.5" />
                                {p.aguardando_sei} aguardando liberação SEI
                              </span>
                            )}
                            {p.com_divergencia > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200">
                                <ExclamationTriangleIcon className="w-3.5 h-3.5" />
                                {p.com_divergencia} com divergência
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandidaId(aberta ? null : p.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                          >
                            {aberta ? (
                              <>
                                Ocultar Escolas <ChevronUpIcon className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                Ver Escolas ({p.cotas?.length || 0}){" "}
                                <ChevronDownIcon className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>

                          {ehChefia && (
                            <button
                              type="button"
                              onClick={() => setConfirmarExclusao(p)}
                              title="Remover portaria da base oficial da Regional"
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {aberta && Array.isArray(p.cotas) && (
                        <div className="border-t border-slate-200 max-h-64 overflow-y-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 text-slate-600 font-extrabold uppercase text-[10px]">
                                <th className="py-2 px-3">Unidade no DODF</th>
                                <th className="py-2 px-3">Escola no Portal</th>
                                <th className="py-2 px-3 text-right">Custeio</th>
                                <th className="py-2 px-3 text-right">Capital</th>
                                <th className="py-2 px-3">Situação Liberação / BRB</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {p.cotas.map((c) => {
                                const badge =
                                  SITUACAO_UEX_BADGE[c.situacao_uex] ||
                                  SITUACAO_UEX_BADGE.SEM_VINCULO_PORTAL;
                                return (
                                  <tr key={c.id} className="hover:bg-slate-50">
                                    <td className="py-1.5 px-3 font-semibold text-slate-800">
                                      {c.nome_dodf}
                                    </td>
                                    <td className="py-1.5 px-3 text-slate-700 font-bold">
                                      {c.escola_apelido || "—"}
                                    </td>
                                    <td className="py-1.5 px-3 text-right font-mono">
                                      {formatBRL(c.valor_custeio)}
                                    </td>
                                    <td className="py-1.5 px-3 text-right font-mono">
                                      {formatBRL(c.valor_capital)}
                                    </td>
                                    <td className="py-1.5 px-3">
                                      <span
                                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badge.cls}`}
                                      >
                                        {badge.label}
                                        {c.data_credito_uex
                                          ? ` (${formatDataBR(c.data_credito_uex)})`
                                          : ""}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Rodapé */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onFechar}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>

      {/* Sub-Modal Prêmium de Confirmação de Exclusão */}
      {confirmarExclusao && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900">
              Remover Portaria nº {confirmarExclusao.numero_portaria}?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Esta ação remove apenas o espelho oficial do DODF na Regional (não apaga lançamentos já realizados pelas escolas). Você pode importar o PDF novamente a qualquer momento.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmarExclusao(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={excluindoId === confirmarExclusao.id}
                onClick={() => executarExclusaoPortaria(confirmarExclusao)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                {excluindoId === confirmarExclusao.id ? "Removendo..." : "Sim, Remover"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
