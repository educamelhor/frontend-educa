// ==================================================================================
// frontend/src/features/secretaria/horarios/GradeProfessor.jsx
// Renderiza a grade por professor com nomes amigáveis, rótulo compacto, cor por disciplina
// (estilo Urânia) e suporte a Edição Interativa (Click-to-Swap / Move / Lock).
// ==================================================================================

import React from "react";
import GradeBase from "./GradeBase.jsx";
import {
  extrairNomeDisciplina,
  extrairNomeEntidade,
  extrairSiglaExplicitaDisciplina,
  resolverSiglaDisciplina,
} from "./disciplinaSiglaHelper.js";

export default function GradeProfessor({
  professor,
  resultado,
  periodosPorDia,
  maps = {},
  dispoIndex = null,
  layoutMode,
  interativo = false,
  selecao = null,
  avaliarDestino = null,
  onCellClick = null,
  onToggleLock = null,
  mascararSlotFn = null,
  onClickSlotBloqueadoTrial = null,
}) {
  const dadosProf = resultado?.grade_por_professor?.[professor.id] || {};
  const disciplinaById = maps.disciplinaById || {};
  const siglaDisciplinaById = maps.siglaDisciplinaById || {};
  const turmaById = maps.turmaById || {};

  function getSlot(dia, ordem) {
    const d = dadosProf?.[dia] ?? dadosProf?.[String(dia)];
    if (!d || typeof d !== "object") return null;
    return d?.[ordem] ?? d?.[String(ordem)] ?? null;
  }

  function turmaCompacta(nomeOuObj, id) {
    const nome = extrairNomeEntidade(nomeOuObj, "");
    if (!nome) return id != null ? `Turma ${id}` : "—";
    return String(nome).toUpperCase();
  }

  const PALETA = [
    { bg: "bg-indigo-50",  text: "text-indigo-800",  ring: "ring-indigo-200" },
    { bg: "bg-amber-50",   text: "text-amber-800",   ring: "ring-amber-200" },
    { bg: "bg-emerald-50", text: "text-emerald-800", ring: "ring-emerald-200" },
    { bg: "bg-sky-50",     text: "text-sky-800",     ring: "ring-sky-200" },
    { bg: "bg-rose-50",    text: "text-rose-800",    ring: "ring-rose-200" },
    { bg: "bg-violet-50",  text: "text-violet-800",  ring: "ring-violet-200" },
    { bg: "bg-lime-50",    text: "text-lime-800",    ring: "ring-lime-200" },
    { bg: "bg-orange-50",  text: "text-orange-800",  ring: "ring-orange-200" },
    { bg: "bg-cyan-50",    text: "text-cyan-800",    ring: "ring-cyan-200" },
    { bg: "bg-fuchsia-50", text: "text-fuchsia-800", ring: "ring-fuchsia-200" },
  ];

  function corDisciplina(discId) {
    const i = Math.abs(Number(discId) || 0) % PALETA.length;
    return PALETA[i];
  }

  const selecaoNesteProf =
    interativo && selecao && Number(selecao.professor_id) === Number(professor.id);

  const celulaRender = ({ dia, ordem }) => {
    const slot = getSlot(dia, ordem);
    const aval =
      selecaoNesteProf && typeof avaliarDestino === "function"
        ? avaliarDestino(selecao.turmaId, dia, ordem)
        : null;

    // 1) Célula vazia na agenda do professor
    if (!slot) {
      if (selecaoNesteProf && aval) {
        const nomeTurmaSel = turmaCompacta(
          turmaById[String(selecao.turmaId)] || turmaById[selecao.turmaId],
          selecao.turmaId
        );
        if (aval.status === "livre") {
          return (
            <div
              onClick={() =>
                onCellClick &&
                onCellClick({
                  professorId: professor.id,
                  turmaId: selecao.turmaId,
                  dia,
                  ordem,
                  slot: null,
                })
              }
              title={aval.motivo || `Mover/trocar aula da ${nomeTurmaSel} para este horário`}
              className="rounded-xl px-2 py-2 text-center border-2 border-dashed border-emerald-500 bg-emerald-50/90 text-emerald-800 hover:bg-emerald-100 cursor-pointer transition-all shadow-sm"
            >
              <div className="text-[11px] font-bold leading-tight">🟢 {nomeTurmaSel}</div>
              <div className="text-[10px] opacity-85 leading-tight">
                {aval.ocupanteProfNome ? `⇄ c/ ${aval.ocupanteProfNome}` : "Mover p/ cá"}
              </div>
            </div>
          );
        }
        if (aval.status === "aviso") {
          return (
            <div
              onClick={() =>
                onCellClick &&
                onCellClick({
                  professorId: professor.id,
                  turmaId: selecao.turmaId,
                  dia,
                  ordem,
                  slot: null,
                })
              }
              title={aval.motivo}
              className="rounded-xl px-2 py-2 text-center border-2 border-dashed border-amber-500 bg-amber-50/90 text-amber-800 hover:bg-amber-100 cursor-pointer transition-all shadow-sm"
            >
              <div className="text-[11px] font-bold leading-tight">🟡 {nomeTurmaSel}</div>
              <div className="text-[10px] opacity-85 leading-tight">{aval.label || "Ressalva"}</div>
            </div>
          );
        }
        if (aval.status === "bloqueado" || aval.status === "indisponivel") {
          return (
            <div
              onClick={() =>
                onCellClick &&
                onCellClick({
                  professorId: professor.id,
                  turmaId: selecao.turmaId,
                  dia,
                  ordem,
                  slot: null,
                })
              }
              title={aval.motivo}
              className="rounded-xl px-2 py-2 text-center border border-dashed border-red-300 bg-red-50/60 text-red-700 cursor-not-allowed opacity-70"
            >
              <div className="text-[10px] font-bold leading-tight">🚫 {aval.label || "Conflito"}</div>
              <div className="text-[9px] truncate opacity-85 leading-tight">{aval.resumoCurto || "Bloqueado"}</div>
            </div>
          );
        }
      }

      const dispoVazio =
        dispoIndex instanceof Map
          ? dispoIndex.get(`${Number(professor.id)}|${Number(dia)}|${Number(ordem)}`)
          : null;
      if (dispoVazio === "indisponivel") {
        return (
          <div
            title="Horário marcado como EXCLUIR na Disponibilidade deste professor"
            className="rounded-lg py-1.5 px-1 text-center border border-dashed border-red-200 bg-red-50/50 text-red-400 text-[10px] font-semibold select-none"
          >
            🚫 Bloqueado
          </div>
        );
      }

      return <div className="text-gray-300 text-xs py-2 text-center select-none">—</div>;
    }

    // 2) Célula ocupada na agenda do professor — Degustação Blindada no modo Trial
    if (typeof mascararSlotFn === "function" && mascararSlotFn(dia, ordem)) {
      return (
        <div
          onClick={() => onClickSlotBloqueadoTrial && onClickSlotBloqueadoTrial()}
          title="Horário docente alocado sem janelas/conflitos. Ative a Licença Anual para visualizar toda a equipe e imprimir."
          className="rounded-xl px-2 py-2 text-center border border-indigo-200 bg-slate-100/95 text-slate-600 cursor-pointer hover:bg-indigo-50 hover:border-indigo-300 transition-all select-none"
        >
          <div className="text-[11px] font-extrabold text-indigo-800 leading-tight">🔒 Alocado</div>
          <div className="text-[9px] font-semibold text-slate-500 leading-tight">Ativar Licença</div>
        </div>
      );
    }

    const turmaId = slot.turma_id ?? slot.turma ?? null;
    const discId = slot.disciplina_id ?? slot.disciplina ?? null;

    const turmasUnidasIds = Array.isArray(slot.turmas_unidas) && slot.turmas_unidas.length > 1
      ? slot.turmas_unidas
      : null;

    const turmaNomeFull = turmasUnidasIds
      ? turmasUnidasIds
          .map((id) => extrairNomeEntidade(turmaById[String(id)] ?? turmaById[id], `Turma ${id}`))
          .join(" + ")
      : extrairNomeEntidade(
          turmaId != null ? (turmaById[String(turmaId)] ?? turmaById[turmaId]) : null,
          turmaId != null ? `Turma ${turmaId}` : "—"
        );

    const discEntry =
      discId != null ? (disciplinaById[String(discId)] ?? disciplinaById[discId]) : null;
    const discNome = extrairNomeDisciplina(
      discEntry,
      discId != null ? `Disc ${discId}` : "—"
    );

    const turmaShort = turmasUnidasIds
      ? turmasUnidasIds
          .map((id) => turmaCompacta(turmaById[String(id)] ?? turmaById[id], id))
          .join(" + ")
      : turmaCompacta(turmaNomeFull, turmaId);
    const siglaExp = extrairSiglaExplicitaDisciplina({
      discEntry,
      siglasMap: siglaDisciplinaById,
      discId,
      slotSigla: slot.disciplina_sigla || slot.abreviatura || "",
    });
    const cod = resolverSiglaDisciplina(discNome, siglaExp);
    const { bg, text, ring } = corDisciplina(discId);
    const isLocked = Boolean(slot.locked);
    const isBlocoSimultaneo = Boolean(turmasUnidasIds || slot.bloco_simultaneo_id || slot.permitir_turmas_unidas);
    const dispoStatus =
      dispoIndex instanceof Map
        ? dispoIndex.get(`${Number(professor.id)}|${Number(dia)}|${Number(ordem)}`)
        : null;
    const isViolacaoIndispo = dispoStatus === "indisponivel";

    const isSelectedOrigin =
      selecaoNesteProf &&
      Number(selecao.dia) === Number(dia) &&
      Number(selecao.ordem) === Number(ordem) &&
      Number(selecao.turmaId) === Number(turmaId);

    const cellBg = isViolacaoIndispo && !isSelectedOrigin ? "bg-red-50" : bg;
    const cellText = isViolacaoIndispo && !isSelectedOrigin ? "text-red-900" : text;
    const cellRing = isViolacaoIndispo && !isSelectedOrigin
      ? "ring-2 ring-red-500 shadow-sm"
      : isLocked
        ? "ring-2 ring-amber-500/90 shadow-sm"
        : `ring-1 ${ring}`;

    let extraClasses = interativo
      ? "cursor-pointer hover:ring-2 hover:ring-blue-400 transition-all group"
      : "";
    let statusBadge = null;
    let tooltipText = `${turmaNomeFull} — ${discNome}${turmasUnidasIds ? " (Turmas Unidas 🔗)" : ""}${isLocked ? " (Fixado 📌)" : ""}`;

    if (isSelectedOrigin) {
      extraClasses =
        "cursor-pointer ring-2 ring-blue-600 bg-blue-100 text-blue-950 shadow-md scale-[1.02] transition-all";
      statusBadge = (
        <div className="text-[9px] font-extrabold uppercase tracking-wider text-blue-700 bg-blue-200/80 rounded px-1 mb-0.5 inline-block">
          🎯 Selecionada
        </div>
      );
      tooltipText = "Clique novamente para cancelar a seleção";
    } else if (isViolacaoIndispo) {
      statusBadge = (
        <div className="text-[9px] font-extrabold uppercase tracking-wider text-white bg-red-600 rounded px-1.5 py-0.5 mb-0.5 inline-block shadow-sm">
          {isLocked ? "⛔ Fixo em Excluído" : "⛔ Excluído • Regerar"}
        </div>
      );
      tooltipText = isLocked
        ? `⛔ ATENÇÃO: ${turmaNomeFull} (${discNome}) está FIXADA (📌) em um horário marcado como EXCLUIR na Disponibilidade deste professor.`
        : `⛔ RASCUNHO DEFASADO: ${turmaNomeFull} (${discNome}) está em horário marcado como EXCLUIR na Disponibilidade. Clique em "⚡ Gerar Novamente" para realocar.`;
    } else if (interativo) {
      tooltipText += " — Clique para mover para outro horário livre do professor";
    }

    return (
      <div
        onClick={() =>
          onCellClick &&
          onCellClick({
            professorId: professor.id,
            turmaId,
            dia,
            ordem,
            slot,
          })
        }
        className={`relative rounded-xl px-2 py-1.5 text-center ${cellBg} ${cellText} ${cellRing} shadow-[inset_0_0_0_1px_rgba(255,255,255,0.6)] ${extraClasses}`}
        title={tooltipText}
      >
        {(isLocked || (interativo && !selecaoNesteProf)) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onToggleLock) onToggleLock({ turmaId, dia, ordem, slot });
            }}
            style={
              isLocked
                ? {
                    position: "absolute",
                    top: -6,
                    right: -4,
                    fontSize: 9,
                    fontWeight: 800,
                    lineHeight: 1,
                    background: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
                    color: "#fff",
                    border: "1.5px solid #fff",
                    borderRadius: 999,
                    padding: "2px 5px",
                    boxShadow: "0 2px 4px rgba(217, 119, 6, 0.35)",
                    cursor: interativo ? "pointer" : "default",
                    zIndex: 5,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 2,
                    letterSpacing: "0.02em",
                  }
                : {
                    position: "absolute",
                    top: 2,
                    right: 3,
                    fontSize: 10,
                    lineHeight: 1,
                    background: "rgba(255,255,255,0.75)",
                    borderRadius: 999,
                    border: "none",
                    padding: "2px 4px",
                    cursor: interativo ? "pointer" : "default",
                  }
            }
            className={isLocked ? "opacity-100 hover:brightness-110 transition-all" : "opacity-0 group-hover:opacity-75 hover:!opacity-100 transition-opacity"}
            title={
              isLocked
                ? "Aula FIXADA (Horário Manual). Não sofre alterações ao gerar novo horário. Clique para desafixar."
                : "Clique no alfinete para FIXAR (travar) esta aula neste horário."
            }
          >
            {isLocked ? "📌 FIXO" : "📌"}
          </button>
        )}

        {statusBadge}
        <div className="text-sm font-semibold leading-tight">
          {turmaShort}
          {isBlocoSimultaneo && (
            <span className="ml-0.5 text-[10px] opacity-85" title="Turmas Unidas / Super-Aula Simultânea">
              🔗
            </span>
          )}
        </div>
        <div className="text-[11px] opacity-80 leading-tight">{cod}</div>
      </div>
    );
  };

  const diasDinamicos = Object.keys(periodosPorDia || {})
    .map(Number)
    .filter((n) => n >= 1 && n <= 6)
    .sort((a, b) => a - b);

  return (
    <GradeBase
      titulo={`Agenda do Prof. ${professor.nome || professor.id}`}
      periodosPorDia={periodosPorDia}
      celulaRender={celulaRender}
      dias={diasDinamicos.length > 0 ? diasDinamicos : [1, 2, 3, 4, 5]}
      layout={layoutMode}
    />
  );
}
