// src/features/administrativo/MemorandoPage.jsx
// ============================================================================
// PÁGINA INDEPENDENTE — MÓDULO MEMORANDO (SEEDF)
// Separada do módulo de Folha de Ponto para gestão exclusiva de Memorandos
// (ex: Memorando de Devolução SEEDF — modelo UNIGEP).
// ============================================================================

import React from "react";
import { useNavigate } from "react-router-dom";
import {
  BuildingOffice2Icon,
  ShieldCheckIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { useAdministrativoData } from "./useAdministrativoData";
import MemorandoTab from "./MemorandoTab";

export default function MemorandoPage() {
  const navigate = useNavigate();
  const {
    servidores,
    ocorrencias,
    memorandos,
    perfilInstitucional,
    ehPublicaSeedf,
    loading,
    salvarMemorando,
    excluirMemorando,
  } = useAdministrativoData();

  // Gate Multi-Rede Obrigatório (Handoff #07): Oculta o Memorando de Devolução SEEDF/UNIGEP em escolas particulares
  if (!loading && !ehPublicaSeedf) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 space-y-5 text-center">
          <div className="h-14 w-14 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto border border-slate-200">
            <BuildingOffice2Icon className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-blue-50 text-blue-800 border border-blue-200">
              <ShieldCheckIcon className="h-4 w-4" />
              Isolamento Trabalhista Multi-Rede (CLT)
            </span>
            <h2 className="text-xl font-extrabold text-slate-900">
              Módulo Exclusivo de Rede Pública
            </h2>
            <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
              O modelo de devolução de carência funcional é exclusivo de unidades da rede pública. Para gestão de colaboradores desta instituição (
              <strong>
                {perfilInstitucional?.nome_escola || "Rede Particular"}
              </strong>
              ), utilize o quadro unificado, lançamentos trabalhistas (CLT) e a Folha Individual de Ponto Institucional.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate("/administrativo/servidores")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow transition"
            >
              <ArrowLeftIcon className="h-4 w-4" />
              Voltar ao Quadro de Colaboradores
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-10">
      <MemorandoTab
        servidores={servidores}
        ocorrencias={ocorrencias}
        memorandos={memorandos}
        perfilInstitucional={perfilInstitucional}
        ehPublicaSeedf={ehPublicaSeedf}
        onSalvarMemorando={salvarMemorando}
        onExcluirMemorando={excluirMemorando}
      />
    </div>
  );
}
