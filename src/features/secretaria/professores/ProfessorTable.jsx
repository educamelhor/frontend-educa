// src/features/secretaria/professores/ProfessorTable.jsx
// ============================================================================
// Tabela/Cards de Professores — NOVO MODELO UNIFICADO
// - 1 card por professor (não mais 1 linha por disciplina)
// - Vínculos (turno + disciplina + aulas) exibidos como tags
// - Botão "+ Vínculo" em cada card
// - Botão "×" em cada vínculo para remover individualmente
// ============================================================================

import React, { useState } from "react";
import {
  EyeIcon,
  PencilIcon,
  PlusCircleIcon,
  XCircleIcon,
  AcademicCapIcon,
  ArrowPathRoundedSquareIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/solid";
import { FiTrash2 } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { obterCargaCadastroProfessor } from "./coerenciaCargaHelper";

// ─────────────────────────────────────────────────────────────
function formatarCPF(cpf = "") {
  const limpo = String(cpf || "").replace(/[^\d]/g, "");
  if (!limpo) return "Sem CPF";
  if (limpo.length !== 11) return limpo;
  return limpo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.***.***-$4");
}

// Cores para turno
const turnoCores = {
  MATUTINO:   "bg-amber-100 text-amber-800 border-amber-200",
  VESPERTINO: "bg-orange-100 text-orange-800 border-orange-200",
  NOTURNO:    "bg-indigo-100 text-indigo-800 border-indigo-200",
  INTEGRAL:   "bg-emerald-100 text-emerald-800 border-emerald-200",
};
const turnoCorDefault = "bg-gray-100 text-gray-700 border-gray-200";

function TurnoTag({ turno }) {
  const t = String(turno || "").toUpperCase();
  const cor = turnoCores[t] || turnoCorDefault;
  return (
    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${cor} uppercase tracking-wide`}>
      {t}
    </span>
  );
}

function SemestreTag({ semestre }) {
  const s = Number(semestre);
  if (s === 1) {
    return (
      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800 border border-cyan-200 uppercase tracking-wider" title="1º Semestre">
        1º SEM
      </span>
    );
  }
  if (s === 2) {
    return (
      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 uppercase tracking-wider" title="2º Semestre">
        2º SEM
      </span>
    );
  }
  return (
    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase tracking-wider" title="Anual / Ambos os Semestres">
      ANUAL
    </span>
  );
}

/**
 * Calcula (ou reutiliza do backend) a carga semanal consolidada do professor
 * somando vínculos regulares + turmas de agrupamento sem duplicar a mesma disciplina/turno
 * e respeitando regime semestral (1º vs 2º semestre).
 */
function resolverResumoCargaProfessor(p) {
  if (p?.resumo_carga && typeof p.resumo_carga.carga_total === "number") {
    return p.resumo_carga;
  }

  const vinculos = Array.isArray(p?.vinculos) ? p.vinculos : [];
  const agrupamentos = Array.isArray(p?.agrupamentos_vinculos) ? p.agrupamentos_vinculos : [];
  const buckets = new Map();

  const getBucket = (turnoRaw, discIdRaw, discNomeRaw) => {
    const turnoKey = String(turnoRaw || "MATUTINO").trim().toUpperCase();
    const discIdNum = Number(discIdRaw) || 0;
    const discKey =
      discIdNum > 0
        ? `ID_${discIdNum}`
        : `NM_${String(discNomeRaw || "SEM_DISC").trim().toUpperCase()}`;
    const key = `${turnoKey}|${discKey}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        turno: turnoKey,
        disciplina_id: discIdNum || null,
        disciplina_nome: discNomeRaw || "—",
        vincAnual: 0,
        vincSem1: 0,
        vincSem2: 0,
        agrAnual: 0,
        agrSem1: 0,
        agrSem2: 0,
        agrupamentosItens: [],
      });
    }
    return buckets.get(key);
  };

  for (const v of vinculos) {
    if (!v || String(v.vinculo_status || "ativo").toLowerCase() === "inativo") continue;
    const aulas = Math.max(0, Number(v.aulas) || 0);
    const sem = Number(v.semestre) || 0;
    const b = getBucket(v.turno, v.disciplina_id, v.disciplina_nome);
    if (sem === 1) b.vincSem1 += aulas;
    else if (sem === 2) b.vincSem2 += aulas;
    else b.vincAnual += aulas;
  }

  for (const ag of agrupamentos) {
    if (!ag) continue;
    const aulas = Math.max(0, Number(ag.aulas) || 0);
    if (aulas <= 0) continue;
    const sem = Number(ag.semestre) || 0;
    const b = getBucket(ag.turno, ag.disciplina_id, ag.disciplina_nome);
    if (sem === 1) b.agrSem1 += aulas;
    else if (sem === 2) b.agrSem2 += aulas;
    else b.agrAnual += aulas;
    b.agrupamentosItens.push(ag);
  }

  let totalSem1 = 0;
  let totalSem2 = 0;
  let vinculosSem1 = 0;
  let vinculosSem2 = 0;
  let agrExtrasSem1 = 0;
  let agrExtrasSem2 = 0;
  const agrupamentosExtrasVisuais = [];

  for (const b of buckets.values()) {
    const v1 = b.vincAnual + b.vincSem1;
    const v2 = b.vincAnual + b.vincSem2;
    const a1 = b.agrAnual + b.agrSem1;
    const a2 = b.agrAnual + b.agrSem2;

    totalSem1 += Math.max(v1, a1);
    totalSem2 += Math.max(v2, a2);
    vinculosSem1 += v1;
    vinculosSem2 += v2;
    agrExtrasSem1 += Math.max(0, a1 - v1);
    agrExtrasSem2 += Math.max(0, a2 - v2);

    const temVinculoRegular = b.vincAnual + b.vincSem1 + b.vincSem2 > 0;
    if (!temVinculoRegular && b.agrupamentosItens.length > 0) {
      for (const item of b.agrupamentosItens) {
        agrupamentosExtrasVisuais.push({
          ...item,
          aulas_exibicao: Number(item.aulas) || 0,
          is_excedente_parcial: false,
        });
      }
    } else if (temVinculoRegular && Math.max(a1 - v1, a2 - v2) > 0) {
      const excedente = Math.max(a1 - v1, a2 - v2);
      const ref = b.agrupamentosItens[0] || {};
      agrupamentosExtrasVisuais.push({
        turno: b.turno,
        semestre: ref.semestre ?? 0,
        disciplina_id: b.disciplina_id,
        disciplina_nome: b.disciplina_nome,
        aulas: excedente,
        aulas_exibicao: excedente,
        agrupamentos_nomes: b.agrupamentosItens
          .map((x) => x.agrupamentos_nomes)
          .filter(Boolean)
          .join(", "),
        is_excedente_parcial: true,
      });
    }
  }

  return {
    carga_total: Math.max(totalSem1, totalSem2),
    carga_sem1: totalSem1,
    carga_sem2: totalSem2,
    carga_vinculos: Math.max(vinculosSem1, vinculosSem2),
    carga_agrupamentos_extras: Math.max(agrExtrasSem1, agrExtrasSem2),
    semestres_distintos: totalSem1 !== totalSem2 && totalSem1 > 0 && totalSem2 > 0,
    agrupamentos_extras_visuais: agrupamentosExtrasVisuais,
  };
}

// ─────────────────────────────────────────────────────────────
export default function ProfessorTable({
  professores = [],
  loading,
  onDelete,
  onEdit,
  onAdicionarVinculo,
  onEditarVinculo,
  onRemoverVinculo,
  onSubstituir,
}) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(new Set());

  const toggleExpand = (id) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3 text-blue-600">
        <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <span className="font-medium">Carregando professores…</span>
      </div>
    );
  }

  if (!professores.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-2">
        <AcademicCapIcon className="w-12 h-12 opacity-30" />
        <p className="text-sm font-medium">Nenhum professor encontrado</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 mt-4">
      {professores.map((p) => {
        const vinculos = p.vinculos || [];
        const resumoCarga = resolverResumoCargaProfessor(p);
        const agrupamentosExtras = resumoCarga.agrupamentos_extras_visuais || [];
        const tagsCombinadas = [
          ...vinculos.map((v) => ({ tipoTag: "vinculo", data: v })),
          ...agrupamentosExtras.map((ag, idx) => ({
            tipoTag: "agrupamento",
            data: ag,
            key: `agr-${ag.turno}-${ag.semestre}-${ag.disciplina_id ?? idx}`,
          })),
        ];
        const isInativo = p.status === "inativo";
        const isExpanded = expanded.has(p.id);
        const infoCadastro = obterCargaCadastroProfessor(p, resumoCarga);

        const partesTooltipCarga = [];
        if (infoCadastro.efetiva > 0) {
          partesTooltipCarga.push(`Carga no cadastro: ${infoCadastro.efetiva}h`);
        }
        if (resumoCarga.carga_vinculos > 0) {
          partesTooltipCarga.push(`Vínculos regulares: ${resumoCarga.carga_vinculos}h`);
        }
        if (resumoCarga.carga_agrupamentos_extras > 0) {
          partesTooltipCarga.push(
            `Turmas de Agrupamento: +${resumoCarga.carga_agrupamentos_extras}h`
          );
        }
        const tooltipCarga = infoCadastro.inconsistente
          ? `⚠️ Divergência detectada: vínculos somam ${resumoCarga.carga_total}h, mas o cadastro do professor está em ${infoCadastro.bruta}h. Clique para alinhar.`
          : resumoCarga.semestres_distintos
          ? `Carga semanal por semestre — 1º Sem: ${resumoCarga.carga_sem1}h · 2º Sem: ${resumoCarga.carga_sem2}h${
              partesTooltipCarga.length ? ` (${partesTooltipCarga.join(" | ")})` : ""
            }`
          : partesTooltipCarga.length > 0
          ? `Carga vinculada: ${resumoCarga.carga_total}h (${partesTooltipCarga.join(" · ")})`
          : "Nenhuma carga vinculada neste ano letivo";

        return (
          <div
            key={p.id}
            className={`bg-white rounded-2xl border shadow-sm transition-all duration-200 overflow-hidden ${
              isInativo ? "opacity-60 border-gray-200" : "border-blue-100 hover:shadow-md hover:border-blue-200"
            }`}
          >
            {/* Header do card */}
            <div className="flex items-center gap-4 p-4">
              {/* Avatar */}
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm flex-shrink-0 ${
                isInativo ? "bg-gray-100 text-gray-400" : "bg-blue-600 text-white"
              }`}>
                {(p.nome || "?").charAt(0)}
              </div>

              {/* Info principal */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={`font-bold text-sm truncate ${isInativo ? "text-gray-400" : "text-gray-800"}`}>
                    {p.nome}
                  </p>
                  {p.apelido && (
                    <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full">
                      {p.apelido}
                    </span>
                  )}
                  {(Number(p.eh_vaga_generica) === 1 || !p.cpf) && (
                    <span className="text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full uppercase">
                      Vaga / Sem CPF
                    </span>
                  )}
                  {isInativo && (
                    <span className="text-[10px] font-bold bg-gray-200 text-gray-500 px-2 py-0.5 rounded-full uppercase">
                      INATIVO
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400 font-mono">
                  {p.cpf ? formatarCPF(p.cpf) : "Sem CPF vinculado (clique no lápis para nomear titular)"}
                </p>

                {/* Vínculos regulares + Turmas de Agrupamento como tags (até 3 visíveis, resto recolhido) */}
                <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                  {tagsCombinadas.length === 0 ? (
                    <span className="text-xs text-gray-400 italic">Sem vínculos</span>
                  ) : (
                    <>
                      {(isExpanded ? tagsCombinadas : tagsCombinadas.slice(0, 3)).map((item) => {
                        if (item.tipoTag === "agrupamento") {
                          const ag = item.data;
                          const horasAg = Number(ag.aulas_exibicao ?? ag.aulas) || 0;
                          const titleAgr = ag.agrupamentos_nomes
                            ? `Modulado em Turma(s) de Agrupamento: ${ag.agrupamentos_nomes}`
                            : "Carga modulada via Turmas de Agrupamento";
                          return (
                            <div
                              key={item.key}
                              title={titleAgr}
                              className="flex items-center gap-1 bg-purple-50 border border-purple-200 rounded-lg px-2 py-0.5"
                            >
                              <TurnoTag turno={ag.turno} />
                              <SemestreTag semestre={ag.semestre} />
                              <span className="text-[11px] font-semibold text-purple-800 truncate max-w-[140px]">
                                {(ag.disciplina_nome || "AGRUPAMENTO").toUpperCase()}
                              </span>
                              {horasAg > 0 && (
                                <span className="text-[10px] font-bold text-purple-700">
                                  · {ag.is_excedente_parcial ? `+${horasAg}h` : `${horasAg}h`}
                                </span>
                              )}
                              <span className="text-[9px] font-extrabold px-1 py-0.2 rounded bg-purple-200/70 text-purple-900 uppercase">
                                Agrup.
                              </span>
                            </div>
                          );
                        }

                        const v = item.data;
                        const podeClicarEditar = Boolean(onEditarVinculo && !isInativo);
                        return (
                          <div
                            key={v.id ?? `${v.turno}-${v.disciplina_id}`}
                            onClick={podeClicarEditar ? () => onEditarVinculo(p, v) : undefined}
                            title={podeClicarEditar ? "Clique para editar este vínculo" : undefined}
                            className={`flex items-center gap-1 bg-blue-50 border border-blue-100 rounded-lg px-2 py-0.5 group ${
                              podeClicarEditar
                                ? "cursor-pointer hover:bg-blue-100/80 hover:border-blue-300 transition-colors"
                                : ""
                            }`}
                          >
                            <TurnoTag turno={v.turno} />
                            <SemestreTag semestre={v.semestre} />
                            <span className="text-[11px] font-semibold text-blue-700 truncate max-w-[130px]">
                              {(v.disciplina_nome || "—").toUpperCase()}
                            </span>
                            {v.aulas > 0 && (
                              <span className="text-[10px] font-bold text-blue-600">· {v.aulas}h</span>
                            )}
                            {onRemoverVinculo && v.id && (
                              <button
                                type="button"
                                title="Remover vínculo"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoverVinculo(p.id, v.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 transition-opacity text-red-400 hover:text-red-600 ml-0.5"
                              >
                                <XCircleIcon className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {tagsCombinadas.length > 3 && (
                        <button
                          onClick={() => toggleExpand(p.id)}
                          className="text-[11px] text-blue-500 hover:text-blue-700 font-bold transition-colors"
                        >
                          {isExpanded ? "▲ menos" : `+${tagsCombinadas.length - 3} mais`}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Ações */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {/* Badge Somatório de Carga Total (Vínculos + Agrupamentos) com alerta caso haja divergência prévia */}
                <span
                  title={tooltipCarga}
                  onClick={infoCadastro.inconsistente && !isInativo ? () => onEdit?.(p) : undefined}
                  className={`inline-flex items-center gap-1 font-extrabold text-xs px-2.5 py-1.5 rounded-xl border tabular-nums select-none ${
                    infoCadastro.inconsistente
                      ? "bg-amber-50 text-amber-800 border-amber-300 cursor-pointer hover:bg-amber-100 transition-colors"
                      : resumoCarga.carga_total === 0
                      ? "bg-slate-50 text-slate-400 border-slate-200"
                      : resumoCarga.carga_agrupamentos_extras > 0
                      ? "bg-purple-50 text-purple-800 border-purple-200"
                      : "bg-indigo-50 text-indigo-800 border-indigo-200"
                  }`}
                >
                  {infoCadastro.inconsistente && (
                    <ExclamationTriangleIcon className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                  )}
                  <span>
                    Carga total ={" "}
                    {resumoCarga.semestres_distintos
                      ? `${resumoCarga.carga_sem1}/${resumoCarga.carga_sem2}`
                      : resumoCarga.carga_total}
                    {infoCadastro.inconsistente ? ` (Cad: ${infoCadastro.bruta}h)` : ""}
                  </span>
                </span>

                {/* + Vínculo (Criar ou Editar) */}
                {onAdicionarVinculo && !isInativo && (
                  <button
                    type="button"
                    title="Criar ou editar vínculo"
                    onClick={() => onAdicionarVinculo(p)}
                    className="flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs px-2.5 py-1.5 rounded-xl border border-emerald-200 transition-all hover:shadow-sm"
                  >
                    <PlusCircleIcon className="w-3.5 h-3.5" />
                    Vínculo
                  </button>
                )}

                {/* Substituir Regência */}
                {onSubstituir && (
                  <button
                    title="Substituir Regência (Transferir Turmas)"
                    onClick={() => onSubstituir(p)}
                    className="flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs px-2.5 py-1.5 rounded-xl border border-blue-200 transition-all hover:shadow-sm"
                  >
                    <ArrowPathRoundedSquareIcon className="w-3.5 h-3.5" />
                    Substituir
                  </button>
                )}

                {/* Editar */}
                <button
                  title="Editar"
                  onClick={() => onEdit?.(p)}
                  className="p-1.5 rounded-xl text-yellow-600 hover:bg-yellow-50 hover:text-yellow-800 transition-all"
                >
                  <PencilIcon className="w-4 h-4" />
                </button>

                {/* Ficha */}
                <button
                  title="Ver Ficha"
                  onClick={() => navigate("/professores/" + p.id + "/ficha")}
                  className="p-1.5 rounded-xl text-blue-600 hover:bg-blue-50 hover:text-blue-800 transition-all"
                >
                  <EyeIcon className="w-4 h-4" />
                </button>

                {/* Excluir / Inativar */}
                <button
                  title="Excluir / Inativar"
                  onClick={() => onDelete?.(p)}
                  className="p-1.5 rounded-xl text-red-500 hover:bg-red-50 hover:text-red-700 transition-all"
                >
                  <FiTrash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
