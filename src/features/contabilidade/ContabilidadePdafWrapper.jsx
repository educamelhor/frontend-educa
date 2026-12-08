// src/features/contabilidade/ContabilidadePdafWrapper.jsx
// ============================================================================
// EDUCA.MELHOR — Wrapper Multi-Unidade com School Switcher Instantâneo
// Permite ao Contador alternar em 1 clique entre suas Escolas Públicas (UExL)
// e Regionais CRE (UExR) diretamente acima do motor oficial de Prestação PDAF.
// ============================================================================

import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import PdafPage from "../financeiro/PdafPage";

export default function ContabilidadePdafWrapper() {
  const navigate = useNavigate();
  const [unidadesAtivas, setUnidadesAtivas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [escolaAtualId, setEscolaAtualId] = useState(
    () => Number(localStorage.getItem("escola_id") || 0) || 0
  );

  const carregarUnidades = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/contabilidade/carteira");
      const ativas = (data?.unidades || []).filter((u) => u.liberada_operacao);
      setUnidadesAtivas(ativas);

      const salvoId = Number(localStorage.getItem("escola_id") || 0);
      const encontrada = ativas.find((u) => Number(u.escola_id) === salvoId);

      if (encontrada) {
        setEscolaAtualId(Number(encontrada.escola_id));
      } else if (ativas.length > 0) {
        const primeira = ativas[0];
        const idPrim = Number(primeira.escola_id);
        localStorage.setItem("escola_id", String(idPrim));
        localStorage.setItem("nome_escola", primeira.apelido || primeira.nome);
        window.dispatchEvent(new Event("contabilidade_unidade_changed"));
        setEscolaAtualId(idPrim);
      } else {
        setEscolaAtualId(0);
      }
    } catch {
      setUnidadesAtivas([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregarUnidades();
  }, [carregarUnidades]);

  const trocarUnidadeAtiva = (novoId) => {
    const idNum = Number(novoId);
    const alvo = unidadesAtivas.find((u) => Number(u.escola_id) === idNum);
    if (!alvo) return;
    localStorage.setItem("escola_id", String(idNum));
    localStorage.setItem("nome_escola", alvo.apelido || alvo.nome);
    window.dispatchEvent(new Event("contabilidade_unidade_changed"));
    setEscolaAtualId(idNum);
  };

  if (loading) {
    return (
      <div className="p-10 text-center text-slate-500 text-sm">
        Carregando contexto da Unidade Executora...
      </div>
    );
  }

  if (!escolaAtualId || unidadesAtivas.length === 0) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
        <h2 className="text-lg font-extrabold text-slate-900">
          Nenhuma Unidade Executora ativa selecionada
        </h2>
        <p className="text-xs text-slate-600">
          Vincule e ative ao menos uma Escola Pública (UExL) ou Regional (UExR) na sua carteira para iniciar os lançamentos do PDAF.
        </p>
        <button
          type="button"
          onClick={() => navigate("/contabilidade/carteira")}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
        >
          Ir para Minha Carteira de Unidades
        </button>
      </div>
    );
  }

  const unidadeObj = unidadesAtivas.find((u) => Number(u.escola_id) === Number(escolaAtualId));

  return (
    <div className="space-y-4">
      {/* Barra Superior School Switcher Multi-Unidade */}
      <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 shadow-md border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => navigate("/contabilidade/carteira")}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition"
          >
            ← Minha Carteira ({unidadesAtivas.length})
          </button>

          <div className="text-xs">
            <span className="text-emerald-300 font-extrabold uppercase tracking-wider mr-2">
              Operando Agora:
            </span>
            <span className="font-bold text-white">
              {unidadeObj?.eh_uex_regional ? "🏛️ UExR Regional" : "🏫 UExL Escolar"}
              {unidadeObj?.regional_label ? ` • ${unidadeObj.regional_label}` : ""}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold text-slate-300 shrink-0">
            Trocar Unidade:
          </label>
          <select
            value={escolaAtualId}
            onChange={(e) => trocarUnidadeAtiva(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 border border-emerald-500/40 text-white text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-emerald-400 max-w-xs"
          >
            {unidadesAtivas.map((u) => (
              <option key={u.escola_id} value={u.escola_id}>
                {u.eh_uex_regional ? "🏛️ " : "🏫 "}
                {u.apelido || u.nome}
                {u.regional_label && !u.eh_uex_regional ? ` (${u.regional_label})` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {unidadeObj?.somente_leitura && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
          <div className="text-xs font-bold text-red-800">
            ⚠️ A assinatura desta unidade está vencida (Modo Somente Leitura). Renove na carteira para lançar despesas ou exportar o Espelho Oficial SEI.
          </div>
          <button
            type="button"
            onClick={() => navigate("/contabilidade/carteira")}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shrink-0"
          >
            Renovar Agora
          </button>
        </div>
      )}

      {/* Motor Oficial PDAF remontado de forma limpa a cada troca de unidade */}
      <PdafPage key={escolaAtualId} />
    </div>
  );
}
