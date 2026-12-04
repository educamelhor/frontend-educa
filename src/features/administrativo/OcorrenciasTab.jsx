// src/features/administrativo/OcorrenciasTab.jsx
// ============================================================================
// Aba 3: CENTRAL DE REGISTROS ADMINISTRATIVOS & GESTÃO DE LANÇAMENTOS EM LOTE
// - Lista dedicada de Lançamentos em Lote (Feriado, Ponto Facultativo, Recesso,
//   Dia Letivo Móvel, Paralisação, etc.) com Edição Coletiva, Cancelamento e Exclusão.
// - Abonos de Ponto (controle dos 5 abonos anuais regulamentares Art. 151 LC 840)
// - Atestados Médicos & Licenças (período, dias, CID, Médico/CRM, documento)
// - Ausências, Faltas & Atrasos
// - Negociações Internas / Acordos com a Direção (controle de reposição)
// ============================================================================

import React, { useState, useMemo } from "react";
import { toast } from "react-hot-toast";
import {
  PlusIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  TrashIcon,
  NoSymbolIcon,
  ArrowPathIcon,
  CalendarDaysIcon,
  Square2StackIcon,
  UserGroupIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  TIPOS_OCORRENCIA_ADMIN,
  LIMITE_ABONOS_ANUAL,
} from "./useAdministrativoData";

function fmtDataBR(iso) {
  if (!iso) return "—";
  const parts = String(iso).slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getStatusBadge(status) {
  const map = {
    aprovado: {
      label: "Deferido / Aprovado",
      bg: "bg-emerald-100",
      text: "text-emerald-800",
    },
    homologado: {
      label: "Homologado / Arquivado",
      bg: "bg-blue-100",
      text: "text-blue-800",
    },
    registrado: {
      label: "Registrado em Folha",
      bg: "bg-slate-100",
      text: "text-slate-700",
    },
    pendente_reposicao: {
      label: "⏳ Pendente de Reposição",
      bg: "bg-amber-100",
      text: "text-amber-800",
    },
    compensado: {
      label: "✅ Reposição Cumprida",
      bg: "bg-emerald-100",
      text: "text-emerald-800",
    },
    pendente_documento: {
      label: "⚠️ Aguardando Comprovante",
      bg: "bg-orange-100",
      text: "text-orange-800",
    },
    cancelado: {
      label: "🚫 Cancelado",
      bg: "bg-red-100",
      text: "text-red-700",
    },
  };
  const cfg = map[status] || {
    label: status || "Registrado",
    bg: "bg-slate-100",
    text: "text-slate-700",
  };
  return (
    <span
      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${cfg.bg} ${cfg.text}`}
    >
      {cfg.label}
    </span>
  );
}

export default function OcorrenciasTab({
  ocorrencias = [],
  statsPorServidor = {},
  onAbrirModalNovo,
  onAbrirModalEditar,
  onAbrirModalEditarLote,
  onAtualizarStatus,
  onAtualizarStatusLote,
  onExcluirOcorrencia,
  onExcluirLote,
}) {
  const [abaTipo, setAbaTipo] = useState("todos"); // todos | lotes | abono | atestado | licenca | afastamento | ausencia | negociacao
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [filtroMes, setFiltroMes] = useState("");
  const [ocultarLinhasDeLoteNaTabela, setOcultarLinhasDeLoteNaTabela] =
    useState(false);

  // Modal de confirmação segura para Cancelar ou Excluir um Lançamento em Lote
  // { lote: obj, acao: "cancelar" | "excluir" }
  const [confirmacaoLote, setConfirmacaoLote] = useState(null);

  // Agrupa todos os Lançamentos em Lote cadastrados (por lote_id ou chave compatível para registros anteriores)
  const lotesAgrupados = useMemo(() => {
    const mapa = new Map();

    ocorrencias.forEach((occ) => {
      if (!occ.lote_id && !occ.lancamento_em_lote) return;
      const chaveLote =
        occ.lote_id ||
        `legacy-${occ.tipo}-${occ.subtipo}-${occ.data_inicio}-${occ.data_fim}-${occ.criado_em || ""}`;

      if (!mapa.has(chaveLote)) {
        mapa.set(chaveLote, {
          lote_id: chaveLote,
          lote_id_real: occ.lote_id || "",
          tipo: occ.tipo || "negociacao",
          subtipo: occ.subtipo || "",
          data_inicio: occ.data_inicio || "",
          data_fim: occ.data_fim || occ.data_inicio || "",
          dias: occ.dias || 1,
          motivo: occ.motivo || "",
          autorizado_por: occ.autorizado_por || "Direção",
          resumo_lote_categoria:
            occ.resumo_lote_categoria || "Lote Coletivo",
          cid: occ.cid || "",
          medico: occ.medico || "",
          documento_ref: occ.documento_ref || "",
          horas_ausencia: occ.horas_ausencia || "",
          data_compensacao: occ.data_compensacao || "",
          forma_compensacao: occ.forma_compensacao || "",
          criado_em: occ.criado_em || "",
          ids_ocorrencias: [],
          servidores_ids: [],
          servidores_nomes: [],
          qtdAtivos: 0,
          qtdCancelados: 0,
          status: occ.status || "registrado",
        });
      }

      const grupo = mapa.get(chaveLote);
      grupo.ids_ocorrencias.push(occ.id);
      if (occ.servidor_id && !grupo.servidores_ids.includes(occ.servidor_id)) {
        grupo.servidores_ids.push(occ.servidor_id);
      }
      if (occ.servidor_nome) {
        grupo.servidores_nomes.push(occ.servidor_nome);
      }
      if (occ.status === "cancelado") {
        grupo.qtdCancelados += 1;
      } else {
        grupo.qtdAtivos += 1;
        grupo.status = occ.status || "registrado";
      }
    });

    return Array.from(mapa.values())
      .map((g) => ({
        ...g,
        statusConsolidado:
          g.qtdAtivos === 0 && g.qtdCancelados > 0 ? "cancelado" : g.status,
      }))
      .sort((a, b) =>
        String(b.data_inicio || "").localeCompare(String(a.data_inicio || ""))
      );
  }, [ocorrencias]);

  // Filtra os lotes conforme busca, mês e situação
  const lotesFiltrados = useMemo(() => {
    return lotesAgrupados.filter((lote) => {
      if (filtroStatus !== "todos" && lote.statusConsolidado !== filtroStatus) {
        return false;
      }
      if (filtroMes && !String(lote.data_inicio || "").startsWith(filtroMes)) {
        return false;
      }
      if (!busca.trim()) return true;
      const q = busca.toLowerCase().trim();
      return (
        String(lote.subtipo || "").toLowerCase().includes(q) ||
        String(lote.motivo || "").toLowerCase().includes(q) ||
        String(lote.resumo_lote_categoria || "").toLowerCase().includes(q) ||
        String(lote.autorizado_por || "").toLowerCase().includes(q) ||
        lote.servidores_nomes.some((n) => String(n).toLowerCase().includes(q))
      );
    });
  }, [lotesAgrupados, filtroStatus, filtroMes, busca]);

  // Contadores por tipo
  const contadores = useMemo(() => {
    const c = {
      todos: ocorrencias.length,
      lotes: lotesAgrupados.length,
      abono: 0,
      atestado: 0,
      licenca: 0,
      afastamento: 0,
      ausencia: 0,
      negociacao: 0,
      negociacaoPendente: 0,
    };
    ocorrencias.forEach((o) => {
      if (c[o.tipo] !== undefined) c[o.tipo] += 1;
      if (o.tipo === "negociacao" && o.status === "pendente_reposicao") {
        c.negociacaoPendente += 1;
      }
    });
    return c;
  }, [ocorrencias, lotesAgrupados.length]);

  // Filtragem de registros nominais
  const ocorrenciasFiltradas = useMemo(() => {
    if (abaTipo === "lotes") return [];
    return ocorrencias
      .filter((o) => {
        if (
          ocultarLinhasDeLoteNaTabela &&
          (o.lote_id || o.lancamento_em_lote)
        ) {
          return false;
        }
        if (abaTipo !== "todos" && o.tipo !== abaTipo) return false;
        if (filtroStatus !== "todos" && o.status !== filtroStatus) return false;
        if (filtroMes && !String(o.data_inicio || "").startsWith(filtroMes)) {
          return false;
        }

        if (!busca.trim()) return true;
        const q = busca.toLowerCase().trim();
        return (
          (o.servidor_nome || "").toLowerCase().includes(q) ||
          (o.servidor_cargo || "").toLowerCase().includes(q) ||
          (o.subtipo || "").toLowerCase().includes(q) ||
          (o.motivo || "").toLowerCase().includes(q) ||
          (o.cid || "").toLowerCase().includes(q) ||
          (o.medico || "").toLowerCase().includes(q) ||
          (o.documento_ref || "").toLowerCase().includes(q) ||
          (o.forma_compensacao || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        String(b.data_inicio || "").localeCompare(String(a.data_inicio || ""))
      );
  }, [
    ocorrencias,
    abaTipo,
    filtroStatus,
    filtroMes,
    busca,
    ocultarLinhasDeLoteNaTabela,
  ]);

  const exibirPainelLotes =
    abaTipo === "lotes" ||
    (lotesAgrupados.length > 0 &&
      (abaTipo === "todos" || abaTipo === "negociacao"));

  const handleConfirmarAcaoLote = async () => {
    if (!confirmacaoLote?.lote) return;
    const { lote, acao } = confirmacaoLote;
    if (acao === "cancelar") {
      await onAtualizarStatusLote?.(
        lote.lote_id_real || lote.lote_id,
        "cancelado",
        lote.ids_ocorrencias
      );
      toast.success(
        `Lote "${lote.subtipo}" cancelado nas ${lote.ids_ocorrencias.length} folhas de ponto!`
      );
    } else if (acao === "excluir") {
      await onExcluirLote?.(
        lote.lote_id_real || lote.lote_id,
        lote.ids_ocorrencias
      );
      toast.success(
        `Lote "${lote.subtipo}" excluído definitivamente (${lote.ids_ocorrencias.length} registros removidos).`
      );
    }
    setConfirmacaoLote(null);
  };

  return (
    <div className="space-y-6">
      {/* ── Sub-Abas de Categoria de Ocorrência + Botão Lançamentos em Lote + Novo Registro ── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAbaTipo("todos")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${
              abaTipo === "todos"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <span>Todos os Registros</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/20">
              {contadores.todos}
            </span>
          </button>

          {/* Sub-Aba Dedicada: Lançamentos em Lote */}
          <button
            type="button"
            onClick={() => setAbaTipo("lotes")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 border ${
              abaTipo === "lotes"
                ? "bg-purple-700 text-white border-purple-800 shadow-sm scale-[1.02]"
                : "bg-purple-50 text-purple-900 border-purple-300 hover:bg-purple-100"
            }`}
          >
            <Square2StackIcon className="h-4 w-4" />
            <span>Lançamentos em Lote</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                abaTipo === "lotes"
                  ? "bg-white text-purple-800"
                  : "bg-purple-200 text-purple-950"
              }`}
            >
              {contadores.lotes}
            </span>
          </button>

          {TIPOS_OCORRENCIA_ADMIN.map((t) => {
            const ativo = abaTipo === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setAbaTipo(t.value)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 border ${
                  ativo ? "shadow-sm scale-[1.02]" : "bg-white hover:bg-slate-50"
                }`}
                style={{
                  backgroundColor: ativo ? t.bg : undefined,
                  color: ativo ? t.cor : "#475569",
                  borderColor: ativo ? t.cor : "#e2e8f0",
                }}
              >
                <span>{t.label}</span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                  style={{
                    backgroundColor: ativo ? "#ffffff" : t.bg,
                    color: t.cor,
                  }}
                >
                  {contadores[t.value] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Botões Rápidos de Lançamento */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onAbrirModalNovo(
                null,
                abaTipo === "todos"
                  ? "abono"
                  : abaTipo === "lotes"
                  ? "negociacao"
                  : abaTipo
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-md hover:opacity-95 transition"
            style={{
              background: "linear-gradient(135deg, #0f172a, #2563eb)",
            }}
          >
            <PlusIcon className="h-4 w-4" />
            Novo Registro Administrativo
          </button>
        </div>
      </div>

      {/* ── Barra de Busca e Filtros ── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <MagnifyingGlassIcon className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por evento (ex: Feriado, Ponto Facultativo), servidor, motivo, CID ou SEI..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={filtroStatus}
          onChange={(e) => setFiltroStatus(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
        >
          <option value="todos">📌 Todas as Situações</option>
          <option value="aprovado">✅ Deferido / Aprovado</option>
          <option value="homologado">📋 Homologado / Arquivado</option>
          <option value="pendente_reposicao">
            ⏳ Pendente de Reposição (Acordos)
          </option>
          <option value="compensado">✅ Reposição Cumprida</option>
          <option value="registrado">📌 Registrado em Folha</option>
          <option value="cancelado">🚫 Cancelado</option>
        </select>

        <input
          type="month"
          value={filtroMes}
          onChange={(e) => setFiltroMes(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
        />
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          LISTA DEDICADA DE LANÇAMENTOS EM LOTE CADASTRADOS (EDIÇÃO / CANCELAMENTO / EXCLUSÃO)
         ══════════════════════════════════════════════════════════════════════ */}
      {exibirPainelLotes && (
        <div className="bg-white rounded-2xl border-2 border-purple-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 bg-gradient-to-r from-purple-50 via-indigo-50/60 to-white border-b border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-purple-700 text-white flex items-center justify-center shadow-sm flex-shrink-0">
                <Square2StackIcon className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Lançamentos em Lote Cadastrados
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-purple-100 text-purple-900 border border-purple-300">
                    {lotesFiltrados.length}{" "}
                    {lotesFiltrados.length === 1 ? "lote" : "lotes"}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Edite, cancele ou exclua de uma só vez lançamentos coletivos aplicados em múltiplas folhas de ponto (ex.: Feriado, Ponto Facultativo, Recesso, Dia Letivo Móvel).
                </p>
              </div>
            </div>

            {abaTipo !== "lotes" && lotesAgrupados.length > 0 && (
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-purple-200 text-xs font-bold text-slate-700 cursor-pointer select-none self-start sm:self-auto">
                <input
                  type="checkbox"
                  checked={ocultarLinhasDeLoteNaTabela}
                  onChange={(e) =>
                    setOcultarLinhasDeLoteNaTabela(e.target.checked)
                  }
                  className="h-4 w-4 rounded border-purple-400 text-purple-700 focus:ring-purple-500"
                />
                <span>Ocultar linhas de lote na tabela individual abaixo</span>
              </label>
            )}
          </div>

          {lotesFiltrados.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Square2StackIcon className="h-10 w-10 text-purple-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                Nenhum lançamento em lote encontrado
              </div>
              <p className="text-xs text-slate-500">
                Para criar um lançamento coletivo, clique em &ldquo;Novo Registro Administrativo&rdquo; → &ldquo;Negociação &amp; Calendário&rdquo; e marque &ldquo;Lançamento em lote&rdquo;.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-purple-100 text-[11px] font-extrabold uppercase tracking-wider text-purple-950 bg-purple-50/40">
                    <th className="py-3 px-4">Evento Coletivo (Lote)</th>
                    <th className="py-3 px-4">Período & Duração</th>
                    <th className="py-3 px-4">Folhas Contempladas</th>
                    <th className="py-3 px-4">Justificativa & Autorização</th>
                    <th className="py-3 px-4">Situação</th>
                    <th className="py-3 px-4 text-right">
                      Edição / Cancelamento
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {lotesFiltrados.map((lote) => {
                    const isCancelado = lote.statusConsolidado === "cancelado";
                    return (
                      <tr
                        key={lote.lote_id}
                        className={`transition ${
                          isCancelado
                            ? "bg-red-50/30 opacity-75"
                            : "hover:bg-purple-50/35"
                        }`}
                      >
                        {/* Evento */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-900 border border-purple-300">
                              Lançamento em Lote
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm font-extrabold text-slate-900 mt-1">
                            {lote.subtipo}
                          </div>
                        </td>

                        {/* Período */}
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-bold text-slate-800">
                            {fmtDataBR(lote.data_inicio)}
                            {lote.data_fim && lote.data_fim !== lote.data_inicio
                              ? ` a ${fmtDataBR(lote.data_fim)}`
                              : ""}
                          </div>
                          <div className="text-[11px] font-semibold text-purple-700 mt-0.5">
                            {lote.dias || 1} dia{Number(lote.dias) > 1 ? "s" : ""}
                          </div>
                        </td>

                        {/* Abrangência */}
                        <td className="py-3.5 px-4">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-extrabold border border-slate-200">
                            <UserGroupIcon className="h-3.5 w-3.5 text-purple-700" />
                            <span>
                              {lote.servidores_ids.length} servidor
                              {lote.servidores_ids.length === 1 ? "" : "es"}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {lote.resumo_lote_categoria}
                          </div>
                        </td>

                        {/* Justificativa */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="text-xs text-slate-700 line-clamp-2">
                            {lote.motivo || "—"}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Autorizado por: {lote.autorizado_por}
                          </div>
                        </td>

                        {/* Situação */}
                        <td className="py-3.5 px-4">
                          {getStatusBadge(lote.statusConsolidado)}
                        </td>

                        {/* Ações Coletivas do Lote */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => onAbrirModalEditarLote?.(lote)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-xs font-bold transition"
                              title="Editar este lançamento em lote para todas as folhas contempladas"
                            >
                              <PencilSquareIcon className="h-4 w-4" />
                              <span>Editar Lote</span>
                            </button>

                            {isCancelado ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onAtualizarStatusLote?.(
                                    lote.lote_id_real || lote.lote_id,
                                    "registrado",
                                    lote.ids_ocorrencias
                                  );
                                  toast.success(
                                    `Lote "${lote.subtipo}" reativado nas ${lote.ids_ocorrencias.length} folhas!`
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-xs font-bold transition"
                                title="Reativar lançamento em lote"
                              >
                                <ArrowPathIcon className="h-4 w-4" />
                                <span>Reativar</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmacaoLote({
                                    lote,
                                    acao: "cancelar",
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-200 text-xs font-bold transition"
                                title="Cancelar este lote (remove da impressão das folhas mantendo histórico)"
                              >
                                <NoSymbolIcon className="h-4 w-4" />
                                <span>Cancelar</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmacaoLote({
                                  lote,
                                  acao: "excluir",
                                })
                              }
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition"
                              title="Excluir definitivamente este lote de todas as folhas"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Lista / Tabela Individual de Ocorrências por Servidor ── */}
      {abaTipo !== "lotes" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          {ocorrenciasFiltradas.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <CalendarDaysIcon className="h-12 w-12 text-slate-300 mx-auto" />
              <div className="text-base font-bold text-slate-700">
                Nenhum registro administrativo individual encontrado
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Utilize o botão &ldquo;Novo Registro Administrativo&rdquo; para lançar abonos de ponto, atestados médicos, ausências ou negociações internas.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 bg-slate-50">
                    <th className="py-3.5 px-4">Servidor / Cargo</th>
                    <th className="py-3.5 px-4">Natureza & Subtipo</th>
                    <th className="py-3.5 px-4">Período & Duração</th>
                    <th className="py-3.5 px-4">
                      Detalhamento / Acordo / Atestado
                    </th>
                    <th className="py-3.5 px-4">Situação</th>
                    <th className="py-3.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {ocorrenciasFiltradas.map((occ) => {
                    const meta =
                      TIPOS_OCORRENCIA_ADMIN.find((t) => t.value === occ.tipo) ||
                      TIPOS_OCORRENCIA_ADMIN[0];
                    const stSrv = statsPorServidor[occ.servidor_id] || {
                      abonosUsados: 0,
                    };
                    const loteVinculado =
                      occ.lote_id || occ.lancamento_em_lote
                        ? lotesAgrupados.find(
                            (l) =>
                              (occ.lote_id && l.lote_id === occ.lote_id) ||
                              l.ids_ocorrencias.includes(occ.id)
                          )
                        : null;
                    const mostrarBlocoReposicao =
                      occ.tipo === "negociacao" &&
                      (String(occ.subtipo || "")
                        .toUpperCase()
                        .includes("NEGOCIAÇÃO INTERNA") ||
                        Boolean(occ.forma_compensacao) ||
                        Boolean(occ.data_compensacao));

                    return (
                      <tr
                        key={occ.id}
                        className="hover:bg-blue-50/30 transition"
                      >
                        {/* Servidor */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-800 text-xs">
                            {occ.servidor_nome}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {occ.servidor_cargo}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Autorizado por: {occ.autorizado_por || "Direção"}
                          </div>
                        </td>

                        {/* Tipo & Subtipo */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                              style={{
                                backgroundColor: meta.bg,
                                color: meta.cor,
                              }}
                            >
                              {meta.label}
                            </span>
                            {(occ.lancamento_em_lote || occ.lote_id) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (loteVinculado) {
                                    onAbrirModalEditarLote?.(loteVinculado);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 hover:bg-purple-200 text-purple-800 border border-purple-300 transition"
                                title="Clique para editar todo este Lançamento em Lote"
                              >
                                <Square2StackIcon className="h-3 w-3" />
                                <span>Lançamento em Lote</span>
                              </button>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-700 mt-1 flex flex-wrap items-center gap-1.5">
                            <span>{occ.subtipo}</span>
                            {occ.turno_ocorrencia && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                Turno: {occ.turno_ocorrencia}
                              </span>
                            )}
                          </div>
                          {occ.tipo === "abono" && (
                            <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                              Cota anual do servidor: {stSrv.abonosUsados}/
                              {LIMITE_ABONOS_ANUAL}
                            </div>
                          )}
                        </td>

                        {/* Período */}
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-bold text-slate-800">
                            {fmtDataBR(occ.data_inicio)}
                            {occ.data_fim && occ.data_fim !== occ.data_inicio
                              ? ` a ${fmtDataBR(occ.data_fim)}`
                              : ""}
                          </div>
                          <div className="text-[11px] font-semibold text-blue-700 mt-0.5">
                            {occ.dias || 1} dia{Number(occ.dias) > 1 ? "s" : ""}
                            {occ.horas_ausencia
                              ? ` (${occ.horas_ausencia})`
                              : ""}
                          </div>
                        </td>

                        {/* Detalhamento */}
                        <td className="py-3.5 px-4 max-w-md">
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {occ.motivo}
                          </p>

                          {(occ.tipo === "atestado" ||
                            occ.tipo === "licenca" ||
                            occ.tipo === "afastamento") &&
                            (occ.cid || occ.medico || occ.documento_ref) && (
                              <div className="mt-1.5 p-2 rounded-lg bg-blue-50/80 border border-blue-100 text-[11px] text-blue-800">
                                {occ.medico && (
                                  <span>
                                    <strong>Médico/Perícia:</strong>{" "}
                                    {occ.medico}{" "}
                                  </span>
                                )}
                                {occ.cid && (
                                  <span>
                                    • <strong>CID:</strong> {occ.cid}{" "}
                                  </span>
                                )}
                                {occ.documento_ref && (
                                  <span>
                                    • <strong>Doc/SEI:</strong>{" "}
                                    {occ.documento_ref}
                                  </span>
                                )}
                              </div>
                            )}

                          {mostrarBlocoReposicao && (
                            <div className="mt-1.5 p-2 rounded-lg bg-purple-50/80 border border-purple-100 text-[11px] text-purple-900">
                              <div>
                                <strong>Plano de Reposição:</strong>{" "}
                                {occ.forma_compensacao ||
                                  "Acordo interno com a gestão"}
                              </div>
                              {occ.data_compensacao && (
                                <div className="mt-0.5">
                                  <strong>
                                    Data Prevista p/ Cumprimento:
                                  </strong>{" "}
                                  {fmtDataBR(occ.data_compensacao)}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Situação */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col items-start gap-1.5">
                            {getStatusBadge(occ.status)}
                            {occ.tipo === "negociacao" &&
                              occ.status === "pendente_reposicao" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAtualizarStatus(occ.id, "compensado");
                                    toast.success(
                                      "Negociação marcada como Compensada/Cumprida!"
                                    );
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition shadow-sm"
                                >
                                  ✓ Confirmar Reposição
                                </button>
                              )}
                          </div>
                        </td>

                        {/* Ações */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {loteVinculado && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAbrirModalEditarLote?.(loteVinculado)
                                }
                                className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white transition"
                                title="Editar Lote Completo (todas as folhas deste lançamento)"
                              >
                                <Square2StackIcon className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAbrirModalEditar(occ)}
                              className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white transition"
                              title="Editar Apenas Este Servidor"
                            >
                              <PencilSquareIcon className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onExcluirOcorrencia(occ.id);
                                toast.success(
                                  "Registro administrativo individual excluído."
                                );
                              }}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition"
                              title="Excluir Apenas Este Servidor"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── MODAL DE CONFIRMAÇÃO PARA CANCELAR OU EXCLUIR LANÇAMENTO EM LOTE ── */}
      {confirmacaoLote?.lote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div
              className="px-5 py-4 text-white flex items-center justify-between"
              style={{
                background:
                  confirmacaoLote.acao === "excluir"
                    ? "linear-gradient(135deg, #7f1d1d, #dc2626)"
                    : "linear-gradient(135deg, #78350f, #d97706)",
              }}
            >
              <div className="flex items-center gap-2.5">
                <ExclamationTriangleIcon className="h-5 w-5 text-white" />
                <h4 className="text-sm sm:text-base font-extrabold">
                  {confirmacaoLote.acao === "excluir"
                    ? "Excluir Lançamento em Lote"
                    : "Cancelar Lançamento em Lote"}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmacaoLote(null)}
                className="p-1 rounded-lg hover:bg-white/20 text-white"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-extrabold text-slate-900 text-sm">
                  {confirmacaoLote.lote.subtipo}
                </div>
                <div className="text-slate-600">
                  Período:{" "}
                  <strong>
                    {fmtDataBR(confirmacaoLote.lote.data_inicio)}
                    {confirmacaoLote.lote.data_fim &&
                    confirmacaoLote.lote.data_fim !==
                      confirmacaoLote.lote.data_inicio
                      ? ` a ${fmtDataBR(confirmacaoLote.lote.data_fim)}`
                      : ""}
                  </strong>
                </div>
                <div className="text-purple-800 font-bold">
                  Abrangência:{" "}
                  {confirmacaoLote.lote.ids_ocorrencias.length} folha(s) de
                  ponto ({confirmacaoLote.lote.resumo_lote_categoria})
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmacaoLote.acao === "excluir" ? (
                  <>
                    Esta ação removerá definitivamente este lançamento das{" "}
                    <strong>
                      {confirmacaoLote.lote.ids_ocorrencias.length} folhas de
                      ponto
                    </strong>{" "}
                    e da listagem administrativa.
                  </>
                ) : (
                  <>
                    Ao cancelar o lote, ele deixará imediatamente de ser
                    impresso nas{" "}
                    <strong>
                      {confirmacaoLote.lote.ids_ocorrencias.length} folhas de
                      ponto
                    </strong>
                    , mantendo o registro no histórico (com opção de reativar).
                  </>
                )}
              </p>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmacaoLote(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarAcaoLote}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold shadow-md transition ${
                    confirmacaoLote.acao === "excluir"
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {confirmacaoLote.acao === "excluir"
                    ? "Confirmar Exclusão do Lote"
                    : "Confirmar Cancelamento do Lote"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
