// src/features/plataforma/PlataformaFaturamentoHorariosTab.jsx
// ============================================================================
// EDUCA.MELHOR — Aba Executiva CEO: Assinaturas Anuais Educa Horários (Escolas)
// - KPIs de ARR, MRR Equivalente, Receita Liquidada, Escolas Pagantes vs Trial
// - Edição em Tempo Real das Faixas de Turmas (P, M, G, Rede)
// - Concessão de Cortesia CEO, Baixa Manual Auditada e Upgrade 1-Clique p/ ERP Completo
// ============================================================================

import React, { useState, useEffect, useCallback } from "react";
import api from "../../services/api";

function formatBRL(v) {
  return Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function PlataformaFaturamentoHorariosTab() {
  const [dados, setDados] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const [modalPlanos, setModalPlanos] = useState(false);
  const [planosEdit, setPlanosEdit] = useState([]);
  const [badgeEdit, setBadgeEdit] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/plataforma/faturamento/horarios-resumo");
      setDados(data);
    } catch (err) {
      setMsg({ tipo: "erro", texto: err?.response?.data?.message || "Erro ao carregar assinaturas de horários." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const abrirModalPlanos = () => {
    setPlanosEdit((dados?.precificacao?.planos || []).map((p) => ({ ...p })));
    setBadgeEdit(dados?.precificacao?.lote_fundador_badge || "SAFRA 2027 • CONDIÇÃO DE LANÇAMENTO");
    setModalPlanos(true);
  };

  const salvarPlanos = async (e) => {
    e.preventDefault();
    setSalvando(true);
    try {
      const { data } = await api.put("/api/plataforma/faturamento/horarios-planos", {
        lote_fundador_ativo: true,
        lote_fundador_badge: badgeEdit,
        planos: planosEdit,
      });
      setMsg({ tipo: "ok", texto: data?.message || "Planos atualizados!" });
      setModalPlanos(false);
      carregar();
    } catch (err) {
      setMsg({ tipo: "erro", texto: err?.response?.data?.message || "Erro ao salvar planos." });
    } finally {
      setSalvando(false);
    }
  };

  const toggleCortesia = async (esc) => {
    const ativar = !Number(esc.cortesia_ceo);
    const motivo = window.prompt(
      ativar ? `Motivo da cortesia para ${esc.nome}:` : `Confirmar remoção da cortesia de ${esc.nome}?`,
      "Parceria Institucional CEO"
    );
    if (motivo === null) return;
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/cortesia`,
        { ativo: ativar, motivo }
      );
      setMsg({ tipo: "ok", texto: data?.message });
      carregar();
    } catch (err) {
      setMsg({ tipo: "erro", texto: err?.response?.data?.message || "Erro ao alterar cortesia." });
    }
  };

  const promoverParaErp = async (esc) => {
    if (
      !window.confirm(
        `Promover "${esc.nome}" do modo HORÁRIOS ISOLADO para o ERP COMPLETO (sistemaeducamelhor.com.br)?\n\nTodas as turmas, disciplinas, professores e grades já serão mantidas!`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/upgrade-erp`
      );
      setMsg({ tipo: "ok", texto: data?.message });
      carregar();
    } catch (err) {
      setMsg({ tipo: "erro", texto: err?.response?.data?.message || "Erro no upgrade." });
    }
  };

  const confirmarBaixaFatura = async (fat) => {
    const motivo = window.prompt(`Informe o comprovante/motivo para baixar manualmente a Fatura #${fat.id}:`);
    if (!motivo || motivo.trim().length < 5) return;
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-faturas/${fat.id}/confirmar-baixa`,
        { motivo }
      );
      setMsg({ tipo: "ok", texto: data?.message });
      carregar();
    } catch (err) {
      setMsg({ tipo: "erro", texto: err?.response?.data?.message || "Erro na baixa manual." });
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500 font-semibold">Carregando assinaturas do Educa Horários…</div>;
  }

  const kpis = dados?.kpis || {};
  const planos = dados?.precificacao?.planos || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Educa Horários — Assinaturas Anuais Diretas por Escola
          </h2>
          <p className="text-xs text-slate-600">
            Concorrência direta com o Urânia: auto-cadastro de Diretores, Trial na tela e anuidade por Faixa de Turmas via Asaas.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirModalPlanos}
          className="px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold shadow-sm cursor-pointer"
        >
          ⚙️ Editar Faixas Anuais de Turmas
        </button>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold ${
            msg.tipo === "erro" ? "bg-red-50 border-red-200 text-red-700" : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {msg.texto}
        </div>
      )}

      {/* KPIs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase">ARR Ativo (Horários)</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{formatBRL(kpis.arr_ativo)}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase">Receita Liquidada Caixa</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{formatBRL(kpis.receita_liquidada)}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase">Escolas Pagantes Ativas</div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">{kpis.escolas_pagantes || 0}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-bold text-slate-500 uppercase">Escolas em Teste (Trial)</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{kpis.escolas_trial || 0}</div>
        </div>
      </div>

      {/* Faixas Vigentes */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {planos.map((p) => (
          <div key={p.codigo} className="bg-white p-4 rounded-2xl border border-slate-200">
            <div className="text-[11px] font-extrabold text-indigo-600 uppercase">
              Até {p.max_turmas} turmas
            </div>
            <div className="font-bold text-sm text-slate-900">{p.nome_plano}</div>
            <div className="mt-2 text-lg font-extrabold text-emerald-700">
              {formatBRL(p.valor_anual)}/ano
            </div>
          </div>
        ))}
      </div>

      {/* Escolas Cadastradas no Educa Horários */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <h3 className="font-extrabold text-sm text-slate-900">
          Escolas no Módulo Horários ({(dados?.escolas || []).length})
        </h3>
        {(dados?.escolas || []).length === 0 ? (
          <p className="text-xs text-slate-400 italic">Nenhuma escola auto-cadastrada em modo Horários Standalone ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="p-2.5 text-left">Escola</th>
                  <th className="p-2.5 text-center">Rede / UF</th>
                  <th className="p-2.5 text-center">Turmas</th>
                  <th className="p-2.5 text-center">Status Assinatura</th>
                  <th className="p-2.5 text-right">Ações CEO</th>
                </tr>
              </thead>
              <tbody>
                {dados.escolas.map((esc) => (
                  <tr key={esc.escola_id} className="border-b border-slate-100">
                    <td className="p-2.5 font-bold text-slate-900">
                      {esc.nome}
                      <span className="block text-[10px] font-normal text-slate-500">
                        Modo: {esc.modo_contratacao}
                      </span>
                    </td>
                    <td className="p-2.5 text-center uppercase text-slate-600">
                      {esc.origem} • {esc.cidade}/{esc.estado}
                    </td>
                    <td className="p-2.5 text-center font-extrabold">{esc.qtd_turmas || 0}</td>
                    <td className="p-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] ${
                          Number(esc.cortesia_ceo)
                            ? "bg-purple-100 text-purple-800"
                            : esc.status_assinatura === "ATIVA"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {Number(esc.cortesia_ceo) ? "CORTESIA CEO" : esc.status_assinatura}
                      </span>
                    </td>
                    <td className="p-2.5 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => toggleCortesia(esc)}
                        className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 font-bold cursor-pointer"
                      >
                        {Number(esc.cortesia_ceo) ? "Remover Cortesia" : "Dar Cortesia"}
                      </button>
                      {esc.modo_contratacao === "HORARIOS_STANDALONE" && (
                        <button
                          type="button"
                          onClick={() => promoverParaErp(esc)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold cursor-pointer"
                        >
                          Upgrade ERP ↗
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Faturas Escolares */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <h3 className="font-extrabold text-sm text-slate-900">Faturas Emitidas (Educa Horários)</h3>
        {(dados?.faturas || []).length === 0 ? (
          <p className="text-xs text-slate-400 italic">Nenhuma fatura escolar emitida.</p>
        ) : (
          <div className="space-y-2">
            {dados.faturas.map((f) => (
              <div key={f.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <strong>#{f.id} — {f.escola_nome}</strong> ({f.nome_plano}) •{" "}
                  <span className="text-emerald-700 font-extrabold">{formatBRL(f.valor_total)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold">{f.status}</span>
                  {f.status !== "PAGO" && (
                    <button
                      type="button"
                      onClick={() => confirmarBaixaFatura(f)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Baixa Manual
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Edição das Faixas Anuais */}
      {modalPlanos && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={salvarPlanos}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-slate-900">
              Editar Faixas Anuais do Educa Horários
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Badge Promocional</label>
              <input
                type="text"
                value={badgeEdit}
                onChange={(e) => setBadgeEdit(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-xs font-bold"
              />
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {planosEdit.map((p, idx) => (
                <div key={p.codigo} className="grid grid-cols-4 gap-2 items-center bg-slate-50 p-3 rounded-xl border text-xs">
                  <input
                    type="text"
                    value={p.nome_plano}
                    onChange={(e) => {
                      const next = [...planosEdit];
                      next[idx] = { ...p, nome_plano: e.target.value };
                      setPlanosEdit(next);
                    }}
                    className="col-span-2 px-2 py-1.5 border rounded-lg font-bold bg-white"
                  />
                  <div>
                    <span className="text-[10px] text-slate-500 block">Máx. Turmas</span>
                    <input
                      type="number"
                      value={p.max_turmas}
                      onChange={(e) => {
                        const next = [...planosEdit];
                        next[idx] = { ...p, max_turmas: Number(e.target.value) };
                        setPlanosEdit(next);
                      }}
                      className="w-full px-2 py-1 border rounded-lg font-bold bg-white"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Valor Anual (R$)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={p.valor_anual}
                      onChange={(e) => {
                        const next = [...planosEdit];
                        next[idx] = { ...p, valor_anual: Number(e.target.value) };
                        setPlanosEdit(next);
                      }}
                      className="w-full px-2 py-1 border rounded-lg font-extrabold text-emerald-700 bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalPlanos(false)}
                className="px-4 py-2 rounded-xl border text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {salvando ? "Salvando..." : "Salvar Faixas Anuais"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
