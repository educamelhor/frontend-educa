// src/features/secretaria/professores/VinculoForm.jsx
// ============================================================
// Modal Clean Orientado para ADICIONAR e EDITAR vínculos na mesma sessão
// - Estados independentes entre as abas Criar e Editar (trocar de aba não perde edições)
// - Salvamento atômico ordenado (reduções PUT -> aumentos PUT -> criação POST)
// - Suporte a acréscimo de carga combinada (ex.: 20h -> 12+12=24h ou 20+4=24h) via Modal de Coerência
// - Sessão contínua (permanece aberto após salvar, atualizando lista e contador ao vivo)
// - Alerta inteligente de "Aulas Ausentes de Vínculo" quando soma dos vínculos < carga cadastrada
// ============================================================

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import ReactDOM from "react-dom";
import {
  XMarkIcon,
  ClockIcon,
  BookOpenIcon,
  AcademicCapIcon,
  CheckIcon,
  MagnifyingGlassIcon,
  ChevronRightIcon,
  PlusCircleIcon,
  PencilSquareIcon,
  ExclamationTriangleIcon,
  ArrowUpCircleIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/solid";
import api from "../../../services/api";
import CleanIntInput from "../../../components/ui/CleanIntInput";
import {
  avaliarCoerenciaConjuntaVinculosLocal,
  calcularResumoCargaProfessorLocal,
  obterCargaCadastroProfessor,
} from "./coerenciaCargaHelper";

const norm = (v) => String(v ?? "").trim().toUpperCase();

const turnoBadgeStyles = {
  MATUTINO: "bg-amber-100 text-amber-800 border-amber-200",
  VESPERTINO: "bg-orange-100 text-orange-800 border-orange-200",
  NOTURNO: "bg-indigo-100 text-indigo-800 border-indigo-200",
  INTEGRAL: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

function labelSemestreCurto(sem) {
  const s = Number(sem) || 0;
  if (s === 1) return "1º SEM";
  if (s === 2) return "2º SEM";
  return "ANUAL";
}

function corSemestreCurto(sem) {
  const s = Number(sem) || 0;
  if (s === 1) return "bg-cyan-100 text-cyan-800 border-cyan-200";
  if (s === 2) return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-emerald-100 text-emerald-800 border-emerald-200";
}

function getVinculoKey(v, idx = 0) {
  if (!v) return "";
  return v.id != null ? String(v.id) : `legado_${idx}_${norm(v.turno)}_${v.disciplina_id ?? 0}`;
}

function extrairSnapshotVinculo(v) {
  return {
    turno: norm(v?.turno),
    disciplina_id: v?.disciplina_id != null ? Number(v.disciplina_id) : "",
    aulas: Math.max(0, Number(v?.aulas) || 0),
    semestre: Number(v?.semestre) || 0,
  };
}

function isEdicaoDiferente(ed, orig) {
  if (!ed || !orig) return false;
  return (
    norm(ed.turno) !== norm(orig.turno) ||
    Number(ed.disciplina_id || 0) !== Number(orig.disciplina_id || 0) ||
    Math.max(0, Number(ed.aulas) || 0) !== Math.max(0, Number(orig.aulas) || 0) ||
    (Number(ed.semestre) || 0) !== (Number(orig.semestre) || 0)
  );
}

// ─── Mini-modal de seleção de disciplina ──────────────────────
function DisciplinaModal({ open, disciplinas, selectedId, onSelect, onClose }) {
  const [search, setSearch] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setSearch("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return disciplinas;
    return disciplinas.filter(
      (d) =>
        (d.disciplina ?? d.nome ?? "").toLowerCase().includes(q) ||
        (d.etapa ?? "").toLowerCase().includes(q)
    );
  }, [disciplinas, search]);

  if (!open) return null;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      style={{ zIndex: 200000 }}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden"
        style={{ maxWidth: 480, maxHeight: "75vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-blue-900 to-blue-700 p-4 flex justify-between items-center text-white flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-white/20 p-2 rounded-xl">
              <BookOpenIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold">Selecionar Disciplina</h3>
              <p className="text-blue-200 text-xs">{disciplinas.length} disponíveis</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-white/10 hover:bg-white/20 p-1.5 rounded-full transition-all"
          >
            <XMarkIcon className="w-4 h-4 text-white" />
          </button>
        </div>
        <div className="p-3 border-b border-gray-100 flex-shrink-0">
          <div className="relative">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar disciplina…"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <p className="text-center text-gray-400 py-8 text-sm">Nenhuma disciplina encontrada</p>
          ) : (
            filtered.map((d) => {
              const isSelected = String(d.id) === String(selectedId);
              return (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => {
                    onSelect(d);
                    onClose();
                  }}
                  className={`w-full px-4 py-3 flex items-center justify-between text-left border-b border-gray-50 transition-all hover:bg-blue-50 ${
                    isSelected ? "bg-blue-50" : ""
                  }`}
                >
                  <div>
                    <p
                      className={`text-sm font-semibold ${
                        isSelected ? "text-blue-700" : "text-gray-800"
                      }`}
                    >
                      {(d.disciplina ?? d.nome ?? "—").toUpperCase()}
                    </p>
                    {d.etapa && <p className="text-xs text-gray-400">{d.etapa}</p>}
                  </div>
                  {isSelected && <CheckIcon className="w-4 h-4 text-blue-600 flex-shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── Modal Prêmium: Inconsistência de Carga (Vínculos > Cadastro do Professor) ───
function ModalCoerenciaCargaVinculo({
  open,
  conflito,
  professorNome,
  anoLetivo,
  aulasDigitadas,
  temOperacaoConjunta = false,
  enviando,
  onVoltarEditarVinculo,
  onAjustarVinculoAutomatico,
  onAtualizarCadastroESalvar,
  onAbrirFichaDocente,
}) {
  const [novaCargaCadastro, setNovaCargaCadastro] = useState(0);

  useEffect(() => {
    if (open && conflito) {
      setNovaCargaCadastro(Math.max(1, Number(conflito.nova_carga_vinculos) || 1));
    }
  }, [open, conflito]);

  if (!open || !conflito) return null;

  const minNecessario = Math.max(1, Number(conflito.nova_carga_vinculos) || 1);
  const cargaFinalCadastro = Math.min(60, Math.max(minNecessario, Number(novaCargaCadastro) || minNecessario));
  const maxVinculo = Math.max(0, Number(conflito.max_aulas_este_vinculo) || 0);
  const podeAjustarAuto = !conflito.outros_vinculos_ja_excedem && maxVinculo > 0;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      style={{ zIndex: 260000 }}
      onClick={() => !enviando && onVoltarEditarVinculo?.()}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-amber-200/80 transform transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 p-5 text-white relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
          <div className="flex items-start justify-between gap-3 relative z-10">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2.5 rounded-xl backdrop-blur-md flex-shrink-0">
                <ExclamationTriangleIcon className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-extrabold tracking-tight">
                    Carga Acima do Cadastro do Professor
                  </h3>
                  {anoLetivo && (
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white/20">
                      {anoLetivo}
                    </span>
                  )}
                </div>
                <p className="text-amber-100 text-xs font-medium mt-0.5 truncate max-w-[320px]">
                  {professorNome || "Professor"}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={enviando}
              onClick={onVoltarEditarVinculo}
              className="bg-white/10 hover:bg-white/20 p-1.5 rounded-full transition-all"
            >
              <XMarkIcon className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4 bg-slate-50/60">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                Carga no Cadastro
              </span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-slate-800 tabular-nums">
                  {conflito.carga_cadastro}h
                </span>
                <span className="text-xs font-semibold text-slate-400">/ semana</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 shadow-sm">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                  Soma dos Vínculos
                </span>
                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-200/80 text-amber-950">
                  +{conflito.excedente}h
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-amber-900 tabular-nums">
                  {conflito.nova_carga_vinculos}h
                </span>
                <span className="text-xs font-semibold text-amber-700">/ semana</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            {temOperacaoConjunta ? (
              <>
                Somando a edição e o novo vínculo, a carga vinculada total chega a{" "}
                <strong>{conflito.nova_carga_vinculos}h</strong> e ultrapassa as{" "}
                <strong>{conflito.carga_cadastro}h</strong> cadastradas para o docente. Escolha uma
                das opções abaixo:
              </>
            ) : (
              <>
                Com <strong>{aulasDigitadas}h</strong> neste vínculo, a carga vinculada chega a{" "}
                <strong>{conflito.nova_carga_vinculos}h</strong> e ultrapassa as{" "}
                <strong>{conflito.carga_cadastro}h</strong> cadastradas para o docente. Escolha uma
                das opções abaixo:
              </>
            )}
          </p>

          {/* Opção 1: Editar a carga do vínculo */}
          <div className="p-4 rounded-2xl bg-white border border-emerald-200 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                <PencilSquareIcon className="w-4 h-4 text-emerald-600" />
                Opção 1 · Ajustar a carga do vínculo
              </span>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Mantém cadastro em {conflito.carga_cadastro}h
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {podeAjustarAuto && (
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => onAjustarVinculoAutomatico(maxVinculo)}
                  className="flex-1 min-w-[200px] py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  Ajustar este vínculo para {maxVinculo}h e Salvar
                </button>
              )}
              <button
                type="button"
                disabled={enviando}
                onClick={onVoltarEditarVinculo}
                className={`py-2.5 px-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  podeAjustarAuto
                    ? "bg-emerald-50/60 hover:bg-emerald-100/70 text-emerald-800 border-emerald-200"
                    : "w-full bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 font-extrabold"
                }`}
              >
                {podeAjustarAuto ? "Digitar outro valor" : "Voltar e revisar cargas dos vínculos"}
              </button>
            </div>
          </div>

          {/* Opção 2: Editar a carga de cadastro do professor */}
          <div className="p-4 rounded-2xl bg-white border border-blue-200 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-blue-900 flex items-center gap-1.5">
                <ArrowUpCircleIcon className="w-4 h-4 text-blue-600" />
                Opção 2 · Atualizar a carga de cadastro do professor
              </span>
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                Mín. {minNecessario}h
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-28 flex-shrink-0">
                <CleanIntInput
                  min={minNecessario}
                  max={60}
                  fallback={minNecessario}
                  value={novaCargaCadastro}
                  onChangeValue={(num) => setNovaCargaCadastro(num)}
                  className="w-full h-10 px-2.5 border border-blue-200 rounded-xl font-extrabold text-center text-blue-800 bg-blue-50/40 focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                />
              </div>
              <button
                type="button"
                disabled={enviando}
                onClick={() => onAtualizarCadastroESalvar(cargaFinalCadastro)}
                className="flex-1 py-2.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {enviando
                  ? "Salvando..."
                  : `Atualizar Cadastro para ${cargaFinalCadastro}h e Salvar`}
              </button>
            </div>
            {onAbrirFichaDocente && (
              <div className="pt-0.5 flex justify-end">
                <button
                  type="button"
                  disabled={enviando}
                  onClick={onAbrirFichaDocente}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                >
                  Ou abrir modal Editar Docente completo →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── Componente principal ──────────────────────────────────────
export default function VinculoForm({
  open,
  onClose,
  onSalvar,
  onEditar,
  onReloadLista,
  onAjustarCargaCadastro,
  onAbrirEditarDocente,
  professor,
  anoLetivo,
  abaInicial = "criar",
  vinculoInicialKey = null,
}) {
  const [aba, setAba] = useState("criar"); // "criar" | "editar"
  const [vinculoSelecionadoKey, setVinculoSelecionadoKey] = useState(null);

  // Estados independentes para Criar e Editar (permitindo operar ambos simultaneamente)
  const [formCriar, setFormCriar] = useState({
    turno: "",
    disciplina_id: "",
    aulas: 2,
    semestre: 0,
  });
  const [aulasCriarManual, setAulasCriarManual] = useState(false);
  const [edicoesPorKey, setEdicoesPorKey] = useState({});

  const [erros, setErros] = useState({});
  const [erroApi, setErroApi] = useState("");
  const [avisoSessao, setAvisoSessao] = useState("");
  const [salvouNestaSessao, setSalvouNestaSessao] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [ajustandoCadastro, setAjustandoCadastro] = useState(false);
  const [disciplinas, setDisciplinas] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [discModalOpen, setDiscModalOpen] = useState(false);
  const [conflitoCargaModal, setConflitoCargaModal] = useState(null);

  const vinculosExistentes = useMemo(() => {
    const lista = Array.isArray(professor?.vinculos) ? professor.vinculos : [];
    return lista
      .filter((v) => v && String(v.vinculo_status || "ativo").toLowerCase() !== "inativo")
      .map((v, idx) => ({
        ...v,
        _uiKey: getVinculoKey(v, idx),
      }));
  }, [professor]);

  const vinculoEmEdicao = useMemo(
    () => vinculosExistentes.find((v) => v._uiKey === vinculoSelecionadoKey) || null,
    [vinculosExistentes, vinculoSelecionadoKey]
  );

  // Lista apenas as edições que de fato mudaram algum valor em relação ao banco
  const edicoesEfetivasMap = useMemo(() => {
    const out = {};
    for (const v of vinculosExistentes) {
      const cand = edicoesPorKey[v._uiKey];
      if (cand && isEdicaoDiferente(cand, v)) {
        out[v._uiKey] = cand;
      }
    }
    return out;
  }, [vinculosExistentes, edicoesPorKey]);

  const listaEdicoesModificadas = useMemo(
    () =>
      vinculosExistentes
        .filter((v) => Boolean(edicoesEfetivasMap[v._uiKey]))
        .map((v) => ({
          original: v,
          uiKey: v._uiKey,
          dados: edicoesEfetivasMap[v._uiKey],
        })),
    [vinculosExistentes, edicoesEfetivasMap]
  );

  const temNovoVinculoCompleto = Boolean(
    formCriar.turno && Number(formCriar.disciplina_id) > 0
  );
  const temNovoVinculoParcial =
    !temNovoVinculoCompleto &&
    Boolean(formCriar.turno || Number(formCriar.disciplina_id) > 0);

  // Formulário ativo renderizado na aba corrente
  const formAtivo = useMemo(() => {
    if (aba === "editar") {
      if (!vinculoEmEdicao) {
        return { turno: "", disciplina_id: "", aulas: 0, semestre: 0 };
      }
      return edicoesPorKey[vinculoEmEdicao._uiKey] || extrairSnapshotVinculo(vinculoEmEdicao);
    }
    return formCriar;
  }, [aba, vinculoEmEdicao, edicoesPorKey, formCriar]);

  const atualizarCampoAtivo = useCallback(
    (patch, { tocouAulas = false } = {}) => {
      setErros({});
      setErroApi("");
      if (aba === "editar") {
        if (!vinculoEmEdicao) return;
        const key = vinculoEmEdicao._uiKey;
        setEdicoesPorKey((prev) => {
          const base = prev[key] || extrairSnapshotVinculo(vinculoEmEdicao);
          const nextItem = { ...base, ...patch };
          if (!isEdicaoDiferente(nextItem, vinculoEmEdicao)) {
            const copia = { ...prev };
            delete copia[key];
            return copia;
          }
          return { ...prev, [key]: nextItem };
        });
      } else {
        if (tocouAulas) setAulasCriarManual(true);
        setFormCriar((prev) => ({ ...prev, ...patch }));
      }
    },
    [aba, vinculoEmEdicao]
  );

  // Resumo salvo atualmente no banco (para calcular aulas ausentes reais pós-salvamento)
  const infoCargaSalva = useMemo(() => {
    const resumoSalvo = calcularResumoCargaProfessorLocal(
      vinculosExistentes,
      professor?.agrupamentos_vinculos
    );
    const cad = obterCargaCadastroProfessor(professor, resumoSalvo);
    const aulasAusentesSalvas =
      cad.efetiva > 0 && resumoSalvo.carga_total < cad.efetiva
        ? cad.efetiva - resumoSalvo.carga_total
        : 0;
    return {
      cargaCadastro: cad.efetiva,
      cargaVinculadaSalva: resumoSalvo.carga_total,
      aulasAusentesSalvas,
    };
  }, [professor, vinculosExistentes]);

  // Avaliação conjunta em tempo real (Edições Pendentes + Aba Criar)
  const avaliacaoConjunta = useMemo(() => {
    if (!professor) return null;
    const incluirRascunhoCriar =
      temNovoVinculoCompleto ||
      (aba === "criar" && (Number(formCriar.aulas) > 0 || temNovoVinculoParcial));

    const novoCandidato = incluirRascunhoCriar
      ? {
          turno: formCriar.turno || vinculosExistentes[0]?.turno || professor?.turno || "MATUTINO",
          disciplina_id: Number(formCriar.disciplina_id) || 999999,
          semestre: Number(formCriar.semestre) || 0,
          aulas: Math.max(0, Number(formCriar.aulas) || 0),
        }
      : null;

    const focoKey =
      aba === "editar" && vinculoEmEdicao ? vinculoEmEdicao._uiKey : "__novo__";

    return avaliarCoerenciaConjuntaVinculosLocal({
      professor,
      edicoesPorKey: edicoesEfetivasMap,
      novoVinculo: novoCandidato,
      focoKey,
    });
  }, [
    professor,
    edicoesEfetivasMap,
    temNovoVinculoCompleto,
    temNovoVinculoParcial,
    aba,
    formCriar,
    vinculosExistentes,
    vinculoEmEdicao,
  ]);

  const ativarAbaCriar = useCallback(
    (aulasSugeridasOverride = null) => {
      setAba("criar");
      setErros({});
      setErroApi("");
      setFormCriar((prev) => {
        const turnoSugerido =
          prev.turno ||
          norm(vinculosExistentes[0]?.turno) ||
          norm(professor?.turno) ||
          "";
        if (aulasSugeridasOverride !== null && aulasSugeridasOverride > 0) {
          setAulasCriarManual(true);
          return { ...prev, turno: turnoSugerido, aulas: Number(aulasSugeridasOverride) };
        }
        if (!aulasCriarManual && avaliacaoConjunta && avaliacaoConjunta.livre_apos_edicoes > 0) {
          return {
            ...prev,
            turno: turnoSugerido,
            aulas: avaliacaoConjunta.livre_apos_edicoes,
          };
        }
        return { ...prev, turno: turnoSugerido };
      });
    },
    [vinculosExistentes, professor, aulasCriarManual, avaliacaoConjunta]
  );

  const ativarAbaEditar = useCallback(
    (preferKey = null) => {
      setAba("editar");
      setErros({});
      setErroApi("");

      if (vinculosExistentes.length === 0) {
        setVinculoSelecionadoKey(null);
        return;
      }

      if (preferKey) {
        const alvo = vinculosExistentes.find(
          (v) => v._uiKey === String(preferKey) || String(v.id) === String(preferKey)
        );
        if (alvo) {
          setVinculoSelecionadoKey(alvo._uiKey);
          return;
        }
      }

      // Mantém vínculo já selecionado se ainda existir
      if (
        vinculoSelecionadoKey &&
        vinculosExistentes.some((v) => v._uiKey === vinculoSelecionadoKey)
      ) {
        return;
      }

      if (vinculosExistentes.length === 1) {
        setVinculoSelecionadoKey(vinculosExistentes[0]._uiKey);
        return;
      }

      setVinculoSelecionadoKey(null);
    },
    [vinculosExistentes, vinculoSelecionadoKey]
  );

  // Mantém seleção coerente quando a lista recarrega após salvar sem fechar o modal
  useEffect(() => {
    if (!open || aba !== "editar") return;
    if (vinculosExistentes.length === 1) {
      setVinculoSelecionadoKey(vinculosExistentes[0]._uiKey);
    } else if (
      vinculoSelecionadoKey &&
      !vinculosExistentes.some((v) => v._uiKey === vinculoSelecionadoKey)
    ) {
      setVinculoSelecionadoKey(vinculosExistentes[0]?._uiKey || null);
    }
  }, [open, aba, vinculosExistentes, vinculoSelecionadoKey]);

  // Quando o professor é recarregado após salvar na sessão e sobram aulas ausentes, já sugere esse saldo na aba Criar
  useEffect(() => {
    if (!open || !salvouNestaSessao || aulasCriarManual || formCriar.disciplina_id) return;
    if (infoCargaSalva.aulasAusentesSalvas > 0) {
      setFormCriar((prev) => ({ ...prev, aulas: infoCargaSalva.aulasAusentesSalvas }));
    }
  }, [open, salvouNestaSessao, aulasCriarManual, formCriar.disciplina_id, infoCargaSalva.aulasAusentesSalvas]);

  const selecionarBadgeVinculoParaEditar = (v) => {
    if (!v) return;
    setVinculoSelecionadoKey(v._uiKey);
    setErros({});
    setErroApi("");
  };

  const selectedDisc = useMemo(
    () => disciplinas.find((d) => String(d.id) === String(formAtivo.disciplina_id)),
    [disciplinas, formAtivo.disciplina_id]
  );

  const nomeDisciplinaExibicao = useMemo(() => {
    if (selectedDisc) {
      return (selectedDisc.disciplina ?? selectedDisc.nome ?? "—").toUpperCase();
    }
    if (
      aba === "editar" &&
      vinculoEmEdicao &&
      String(vinculoEmEdicao.disciplina_id) === String(formAtivo.disciplina_id) &&
      vinculoEmEdicao.disciplina_nome
    ) {
      return String(vinculoEmEdicao.disciplina_nome).toUpperCase();
    }
    return "";
  }, [selectedDisc, aba, vinculoEmEdicao, formAtivo.disciplina_id]);

  // Detecta horas alocadas em Turmas de Agrupamento para o (turno, disciplina, semestre) selecionado (Modo Híbrido)
  const agrupamentoExistenteInfo = useMemo(() => {
    const listaAgr = Array.isArray(professor?.agrupamentos_vinculos)
      ? professor.agrupamentos_vinculos
      : [];
    if (!formAtivo.disciplina_id || listaAgr.length === 0) return null;
    const turnoSel = norm(formAtivo.turno);
    const semSel = Number(formAtivo.semestre) || 0;
    const matches = listaAgr.filter((ag) => {
      if (Number(ag.disciplina_id) !== Number(formAtivo.disciplina_id)) return false;
      if (turnoSel && norm(ag.turno) && norm(ag.turno) !== turnoSel) return false;
      const agSem = Number(ag.semestre) || 0;
      return semSel === 0 || agSem === 0 || agSem === semSel;
    });
    if (matches.length === 0) return null;
    const horasAgr = matches.reduce((acc, x) => acc + (Number(x.aulas) || 0), 0);
    const nomes = matches
      .map((x) => x.agrupamentos_nomes)
      .filter(Boolean)
      .join(", ");
    return horasAgr > 0 ? { horasAgr, nomes } : null;
  }, [professor, formAtivo.disciplina_id, formAtivo.turno, formAtivo.semestre]);

  const wasOpenRef = useRef(false);
  const lastInitKeyRef = useRef("");

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastInitKeyRef.current = "";
      setConflitoCargaModal(null);
      setAvisoSessao("");
      setSalvouNestaSessao(false);
      setEdicoesPorKey({});
      setAulasCriarManual(false);
      return;
    }

    const currentInitKey = `${professor?.id ?? ""}|${abaInicial}|${vinculoInicialKey ?? ""}`;
    if (!wasOpenRef.current || lastInitKeyRef.current !== currentInitKey) {
      wasOpenRef.current = true;
      lastInitKeyRef.current = currentInitKey;
      setEdicoesPorKey({});
      setAvisoSessao("");
      setSalvouNestaSessao(false);
      setAulasCriarManual(false);

      const resumoIni = calcularResumoCargaProfessorLocal(
        vinculosExistentes,
        professor?.agrupamentos_vinculos
      );
      const cadIni = obterCargaCadastroProfessor(professor, resumoIni);
      const livreIni =
        cadIni.efetiva > 0 ? Math.max(0, cadIni.efetiva - resumoIni.carga_total) : 0;

      setFormCriar({
        turno: norm(vinculosExistentes[0]?.turno) || norm(professor?.turno) || "",
        disciplina_id: "",
        aulas: livreIni > 0 ? livreIni : 2,
        semestre: 0,
      });

      if (abaInicial === "editar" && vinculosExistentes.length > 0) {
        setAba("editar");
        if (vinculoInicialKey) {
          const alvo = vinculosExistentes.find(
            (v) =>
              v._uiKey === String(vinculoInicialKey) ||
              String(v.id) === String(vinculoInicialKey)
          );
          setVinculoSelecionadoKey(
            alvo ? alvo._uiKey : vinculosExistentes.length === 1 ? vinculosExistentes[0]._uiKey : null
          );
        } else {
          setVinculoSelecionadoKey(
            vinculosExistentes.length === 1 ? vinculosExistentes[0]._uiKey : null
          );
        }
      } else {
        setAba("criar");
        setVinculoSelecionadoKey(
          vinculosExistentes.length === 1 ? vinculosExistentes[0]._uiKey : null
        );
      }
      setErros({});
      setErroApi("");
    }
  }, [open, professor, abaInicial, vinculoInicialKey, vinculosExistentes]);

  useEffect(() => {
    if (!open) return;
    const token = localStorage.getItem("token");
    if (!token) return;
    (async () => {
      try {
        const resDisc = await api.get("/api/disciplinas", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setDisciplinas(Array.isArray(resDisc.data) ? resDisc.data : resDisc.data?.disciplinas || []);
        const resTurnos = await api.get("/api/turnos", {
          params: anoLetivo ? { ano_letivo: anoLetivo } : undefined,
          headers: { Authorization: `Bearer ${token}` },
        });
        const lista = Array.isArray(resTurnos.data) ? resTurnos.data : [];
        const normalizados = lista
          .map((t) => (typeof t === "string" ? norm(t) : norm(t?.nome ?? t?.turno ?? "")))
          .filter(Boolean);
        setTurnos(
          Array.from(new Set([...normalizados, "MATUTINO", "VESPERTINO", "NOTURNO", "INTEGRAL"]))
        );
      } catch (e) {
        console.error("Erro ao carregar dados:", e);
      }
    })();
  }, [open, anoLetivo]);

  const opcoesTurnoFinal = useMemo(() => {
    const cur = norm(formAtivo.turno);
    if (cur && !turnos.includes(cur)) {
      return [cur, ...turnos];
    }
    return turnos;
  }, [turnos, formAtivo.turno]);

  const executarPersistenciaConjunta = async ({
    aulasFocoOverride = null,
    atualizarCargaCadastro = false,
    novaCargaCadastro = null,
  } = {}) => {
    const focoEhEditar = aba === "editar" && Boolean(vinculoEmEdicao);

    // Monta lista ordenada de PUTs (reduções de carga primeiro para liberar saldo antes de aumentos/POST)
    let edicoesParaGravar = listaEdicoesModificadas.map((item) => {
      const aulasItem =
        aulasFocoOverride !== null && focoEhEditar && item.uiKey === vinculoEmEdicao?._uiKey
          ? Number(aulasFocoOverride)
          : Number(item.dados.aulas);
      return {
        ...item,
        dados: { ...item.dados, aulas: aulasItem },
      };
    });

    // Se estiver na aba Editar sem nenhuma mudança prévia nem criação, permite salvar o vínculo selecionado
    if (edicoesParaGravar.length === 0 && !temNovoVinculoCompleto && focoEhEditar && vinculoEmEdicao) {
      const snap = edicoesPorKey[vinculoEmEdicao._uiKey] || extrairSnapshotVinculo(vinculoEmEdicao);
      edicoesParaGravar = [
        {
          original: vinculoEmEdicao,
          uiKey: vinculoEmEdicao._uiKey,
          dados: {
            ...snap,
            aulas:
              aulasFocoOverride !== null ? Number(aulasFocoOverride) : Number(snap.aulas),
          },
        },
      ];
    }

    edicoesParaGravar.sort((a, b) => {
      const deltaA = Number(a.dados.aulas) - (Number(a.original.aulas) || 0);
      const deltaB = Number(b.dados.aulas) - (Number(b.original.aulas) || 0);
      return deltaA - deltaB;
    });

    const vaiCriarNovo =
      temNovoVinculoCompleto ||
      (!focoEhEditar && aba === "criar" && Boolean(formCriar.turno && formCriar.disciplina_id));

    const aulasNovoEfetiva =
      aulasFocoOverride !== null && !focoEhEditar
        ? Number(aulasFocoOverride)
        : Number(formCriar.aulas);

    const totalOperacoes = edicoesParaGravar.length + (vaiCriarNovo ? 1 : 0);
    if (totalOperacoes === 0) return;

    setEnviando(true);
    setErroApi("");
    setAvisoSessao("");

    let jaAplicouUpgradeCadastro = false;
    let operacoesConcluidas = 0;

    try {
      for (let i = 0; i < edicoesParaGravar.length; i++) {
        const item = edicoesParaGravar[i];
        const ehUltimaOp = operacoesConcluidas + 1 === totalOperacoes;
        const enviarUpgradeAqui = atualizarCargaCadastro && !jaAplicouUpgradeCadastro;

        const resEd = await onEditar?.({
          vinculo_id: item.original.id != null ? item.original.id : "legado",
          turno: item.dados.turno,
          disciplina_id: Number(item.dados.disciplina_id),
          aulas: Number(item.dados.aulas),
          semestre: Number(item.dados.semestre) || 0,
          atualizar_carga_cadastro: enviarUpgradeAqui,
          nova_carga_cadastro: enviarUpgradeAqui ? novaCargaCadastro : null,
          silenciarReload: !ehUltimaOp,
        });

        if (resEd === true || resEd?.ok) {
          if (enviarUpgradeAqui) jaAplicouUpgradeCadastro = true;
          operacoesConcluidas++;
        } else {
          if (operacoesConcluidas > 0) await onReloadLista?.();
          if (resEd?.conflict?.code === "CARGA_VINCULOS_EXCEDE_CADASTRO") {
            setConflitoCargaModal(resEd.conflict);
          } else {
            setConflitoCargaModal(null);
            setErroApi(typeof resEd === "string" ? resEd : resEd?.error || "Falha ao salvar edição.");
          }
          return;
        }
      }

      if (vaiCriarNovo) {
        const enviarUpgradeAqui = atualizarCargaCadastro && !jaAplicouUpgradeCadastro;
        const resCr = await onSalvar?.({
          turno: formCriar.turno,
          disciplina_id: Number(formCriar.disciplina_id),
          aulas: aulasNovoEfetiva,
          semestre: Number(formCriar.semestre) || 0,
          atualizar_carga_cadastro: enviarUpgradeAqui,
          nova_carga_cadastro: enviarUpgradeAqui ? novaCargaCadastro : null,
          silenciarReload: false,
        });

        if (resCr === true || resCr?.ok) {
          operacoesConcluidas++;
        } else {
          if (operacoesConcluidas > 0) await onReloadLista?.();
          if (resCr?.conflict?.code === "CARGA_VINCULOS_EXCEDE_CADASTRO") {
            setConflitoCargaModal(resCr.conflict);
          } else {
            setConflitoCargaModal(null);
            setErroApi(typeof resCr === "string" ? resCr : resCr?.error || "Falha ao criar vínculo.");
          }
          return;
        }
      }

      // Sucesso completo: mantém o modal aberto, limpa rascunhos temporários e atualiza vínculos ao vivo!
      setConflitoCargaModal(null);
      setEdicoesPorKey({});
      setAulasCriarManual(false);
      setFormCriar((prev) => ({
        turno: prev.turno || norm(professor?.turno) || "",
        disciplina_id: "",
        aulas: 2,
        semestre: 0,
      }));
      setSalvouNestaSessao(true);
      setAvisoSessao(
        edicoesParaGravar.length > 0 && vaiCriarNovo
          ? "Edição e novo vínculo salvos simultaneamente!"
          : vaiCriarNovo
          ? "Novo vínculo adicionado! Você pode continuar editando/criando ou clicar em Concluir."
          : "Vínculo atualizado! Você pode adicionar outro vínculo na aba Criar ou clicar em Concluir."
      );
    } finally {
      setEnviando(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErroApi("");
    setAvisoSessao("");

    const temEdicoes = listaEdicoesModificadas.length > 0;

    // Se o usuário começou a preencher a aba Criar pela metade, cobra o campo faltante
    if (aba === "criar" && (!temEdicoes || temNovoVinculoParcial || temNovoVinculoCompleto)) {
      const eCriar = {};
      if (!formCriar.turno) eCriar.turno = "Selecione o turno";
      if (!formCriar.disciplina_id) eCriar.disciplina_id = "Selecione uma disciplina";
      if (formCriar.aulas < 0 || formCriar.aulas > 45) eCriar.aulas = "Entre 0 e 45";
      if (Object.keys(eCriar).length > 0) {
        setErros(eCriar);
        return;
      }
    }

    if (aba === "editar" && !vinculoEmEdicao && !temEdicoes && !temNovoVinculoCompleto) {
      setErroApi("Selecione acima qual vínculo deseja editar.");
      return;
    }

    if (aba === "editar" && vinculoEmEdicao) {
      const eEdit = {};
      if (!formAtivo.turno) eEdit.turno = "Selecione o turno";
      if (!formAtivo.disciplina_id) eEdit.disciplina_id = "Selecione uma disciplina";
      if (formAtivo.aulas < 0 || formAtivo.aulas > 45) eEdit.aulas = "Entre 0 e 45";
      if (Object.keys(eEdit).length > 0) {
        setErros(eEdit);
        return;
      }
    }

    // Valida coerência conjunta (Edições Pendentes + Novo Vínculo) contra a carga de cadastro
    const validacaoConjunta = avaliarCoerenciaConjuntaVinculosLocal({
      professor,
      edicoesPorKey: edicoesEfetivasMap,
      novoVinculo: temNovoVinculoCompleto
        ? {
            turno: formCriar.turno,
            disciplina_id: Number(formCriar.disciplina_id),
            semestre: Number(formCriar.semestre) || 0,
            aulas: Number(formCriar.aulas) || 0,
          }
        : null,
      focoKey: aba === "editar" && vinculoEmEdicao ? vinculoEmEdicao._uiKey : "__novo__",
    });

    if (!validacaoConjunta.ok) {
      setConflitoCargaModal(validacaoConjunta);
      return;
    }

    await executarPersistenciaConjunta();
  };

  const handleAjustarCadastroParaSomaAtual = async () => {
    if (!onAjustarCargaCadastro || infoCargaSalva.cargaVinculadaSalva <= 0) return;
    setAjustandoCadastro(true);
    setErroApi("");
    const res = await onAjustarCargaCadastro(infoCargaSalva.cargaVinculadaSalva);
    setAjustandoCadastro(false);
    if (res === true || res?.ok) {
      setSalvouNestaSessao(true);
      setAvisoSessao(
        `Carga de cadastro ajustada para ${infoCargaSalva.cargaVinculadaSalva}h (100% coerente com os vínculos)!`
      );
    } else if (typeof res === "string") {
      setErroApi(res);
    }
  };

  if (!open) return null;

  const isModoEditar = aba === "editar";
  const qtdEdicoesPendentes = listaEdicoesModificadas.length;
  const operacaoConjuntaPronta = qtdEdicoesPendentes > 0 && temNovoVinculoCompleto;
  const exibirFormularioCampos =
    !isModoEditar || (vinculosExistentes.length > 0 && Boolean(vinculoEmEdicao));

  const textoBotaoSubmit = enviando
    ? "SALVANDO..."
    : operacaoConjuntaPronta
    ? `SALVAR EDIÇÃO + CRIAR VÍNCULO`
    : !isModoEditar && qtdEdicoesPendentes > 0 && !temNovoVinculoParcial && !temNovoVinculoCompleto
    ? `SALVAR ${qtdEdicoesPendentes} EDIÇÃO(ÕES)`
    : isModoEditar && temNovoVinculoCompleto
    ? "SALVAR E CRIAR VÍNCULO"
    : isModoEditar
    ? "SALVAR ALTERAÇÕES"
    : "ADICIONAR VÍNCULO";

  // Mostra painel de aulas ausentes após salvar na sessão (ou quando já existem vínculos salvos somando menos que o cadastro e sem rascunho pendente cobrindo)
  const mostrarAlertaAulasAusentes =
    infoCargaSalva.aulasAusentesSalvas > 0 &&
    (salvouNestaSessao || vinculosExistentes.length > 0) &&
    qtdEdicoesPendentes === 0 &&
    !temNovoVinculoCompleto;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl overflow-hidden w-full max-w-lg flex flex-col transform transition-all max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header dinâmico Clean */}
        <div
          className={`p-5 flex justify-between items-center text-white relative overflow-hidden flex-shrink-0 ${
            operacaoConjuntaPronta
              ? "bg-gradient-to-r from-indigo-800 via-blue-700 to-emerald-700"
              : isModoEditar
              ? "bg-gradient-to-r from-blue-800 to-indigo-600"
              : "bg-gradient-to-r from-emerald-800 to-emerald-600"
          }`}
        >
          <div className="absolute top-0 left-0 w-24 h-24 bg-white/10 rounded-full -translate-x-12 -translate-y-12 blur-2xl" />
          <div className="flex items-center gap-3 relative z-10">
            <div className="bg-white/20 p-2 rounded-xl">
              {isModoEditar ? (
                <PencilSquareIcon className="w-6 h-6 text-white" />
              ) : (
                <PlusCircleIcon className="w-6 h-6 text-white" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight flex items-center gap-2 flex-wrap">
                <span>
                  {operacaoConjuntaPronta
                    ? "Editar & Novo Vínculo"
                    : isModoEditar
                    ? "Editar Vínculo"
                    : "Novo Vínculo"}
                </span>
                {anoLetivo && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-white/20 text-white font-extrabold">
                    {anoLetivo}
                  </span>
                )}
              </h2>
              <p className="text-white/90 text-xs truncate max-w-[280px]">
                {professor?.nome || "Professor"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-all z-10 cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Barra Clean de Duas Abas: Criar | Editar (com indicadores de rascunho simultâneo) */}
        <div className="px-6 pt-4 pb-2 bg-white border-b border-gray-100 flex-shrink-0">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => ativarAbaCriar()}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                !isModoEditar
                  ? "bg-white text-emerald-700 shadow-sm border border-emerald-200/80"
                  : "text-slate-600 hover:text-slate-800"
              }`}
            >
              <PlusCircleIcon className="w-4 h-4" />
              <span>Criar</span>
              {temNovoVinculoCompleto && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">
                  +{Number(formCriar.aulas) || 0}h
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => ativarAbaEditar()}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                isModoEditar
                  ? "bg-white text-blue-700 shadow-sm border border-blue-200/80"
                  : "text-slate-600 hover:text-slate-800"
              }`}
            >
              <PencilSquareIcon className="w-4 h-4" />
              <span>Editar</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                  isModoEditar
                    ? "bg-blue-100 text-blue-800"
                    : vinculosExistentes.length > 0
                    ? "bg-slate-200 text-slate-700"
                    : "bg-slate-200/70 text-slate-400"
                }`}
              >
                {vinculosExistentes.length}
              </span>
              {qtdEdicoesPendentes > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-extrabold">
                  • {qtdEdicoesPendentes} editado{qtdEdicoesPendentes > 1 ? "s" : ""}
                </span>
              )}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 bg-gray-50/50 overflow-y-auto flex-1">
          {/* Confirmação de Salvamento na Sessão (Quando Carga Bate 100%) */}
          {avisoSessao && infoCargaSalva.aulasAusentesSalvas === 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5 shadow-sm">
              <CheckCircleIcon className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 space-y-0.5">
                <div className="font-extrabold text-emerald-900">
                  Carga 100% distribuída ({infoCargaSalva.cargaVinculadaSalva}h /{" "}
                  {infoCargaSalva.cargaCadastro}h)
                </div>
                <div className="text-emerald-800 font-medium">{avisoSessao}</div>
              </div>
            </div>
          )}

          {/* Feedback Inteligente de Aulas Ausentes (Soma dos Vínculos < Carga do Cadastro) */}
          {mostrarAlertaAulasAusentes && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2.5 shadow-sm">
              <div className="flex items-start gap-2">
                <ExclamationTriangleIcon className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-extrabold text-amber-900">
                    {avisoSessao ? "Salvo — Atenção: " : "Atenção: "}
                    {infoCargaSalva.aulasAusentesSalvas}{" "}
                    {infoCargaSalva.aulasAusentesSalvas === 1
                      ? "aula ausente de vínculo"
                      : "aulas ausentes de vínculo"}
                  </div>
                  <p className="text-[11.5px] text-amber-800 mt-0.5 leading-snug">
                    Os vínculos atuais somam{" "}
                    <strong>{infoCargaSalva.cargaVinculadaSalva}h</strong> para uma carga cadastrada
                    de <strong>{infoCargaSalva.cargaCadastro}h</strong> neste professor.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => ativarAbaCriar(infoCargaSalva.aulasAusentesSalvas)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-sm transition cursor-pointer"
                >
                  + Criar vínculo com as {infoCargaSalva.aulasAusentesSalvas}h restantes
                </button>

                {onAjustarCargaCadastro && infoCargaSalva.cargaVinculadaSalva > 0 && (
                  <button
                    type="button"
                    disabled={ajustandoCadastro}
                    onClick={handleAjustarCadastroParaSomaAtual}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100/70 border border-amber-300 text-amber-900 font-bold text-[11px] transition cursor-pointer disabled:opacity-50"
                  >
                    {ajustandoCadastro
                      ? "Ajustando..."
                      : `Reduzir cadastro do professor p/ ${infoCargaSalva.cargaVinculadaSalva}h`}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Resumo compacto quando há Edição Pendente + Aba Criar aberta */}
          {!isModoEditar && qtdEdicoesPendentes > 0 && (
            <div className="px-3.5 py-2.5 rounded-xl bg-indigo-50/90 border border-indigo-200 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-indigo-950">
                ✏️ {qtdEdicoesPendentes} edição(ões) pronta(s) na aba Editar (total parcial:{" "}
                <strong>{avaliacaoConjunta?.carga_apos_edicoes ?? 0}h</strong>)
              </span>
              <button
                type="button"
                onClick={() => setEdicoesPorKey({})}
                className="text-[11px] font-extrabold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
              >
                Desfazer edição
              </button>
            </div>
          )}

          {/* Contexto da Aba EDITAR vazia */}
          {isModoEditar && vinculosExistentes.length === 0 && (
            <div className="p-5 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">
                Nenhum vínculo cadastrado para este docente em {anoLetivo || "vigência"}.
              </p>
              <p className="text-xs text-slate-500">
                Utilize a aba <strong>Criar</strong> para adicionar o primeiro vínculo de turno e
                disciplina.
              </p>
              <button
                type="button"
                onClick={() => ativarAbaCriar()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <PlusCircleIcon className="w-4 h-4" />
                Ir para Criar Vínculo
              </button>
            </div>
          )}

          {/* Caso 1 único vínculo na Aba Editar */}
          {isModoEditar && vinculosExistentes.length === 1 && vinculoEmEdicao && (
            <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/80 border border-blue-200 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-blue-900">Vínculo carregado:</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase ${
                    turnoBadgeStyles[norm(vinculoEmEdicao.turno)] ||
                    "bg-gray-100 text-gray-700 border-gray-200"
                  }`}
                >
                  {norm(vinculoEmEdicao.turno)}
                </span>
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${corSemestreCurto(
                    vinculoEmEdicao.semestre
                  )}`}
                >
                  {labelSemestreCurto(vinculoEmEdicao.semestre)}
                </span>
                <span className="text-xs font-extrabold text-blue-800">
                  {(vinculoEmEdicao.disciplina_nome || "—").toUpperCase()} ·{" "}
                  {Number(vinculoEmEdicao.aulas) || 0}h
                  {edicoesEfetivasMap[vinculoEmEdicao._uiKey] && (
                    <span className="text-amber-700 ml-1">
                      → {Number(edicoesEfetivasMap[vinculoEmEdicao._uiKey].aulas) || 0}h
                    </span>
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Caso 2+ vínculos na Aba Editar: 1 badge para cada vínculo */}
          {isModoEditar && vinculosExistentes.length >= 2 && (
            <div className="p-3.5 rounded-2xl bg-white border border-blue-100 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-slate-800">
                  Qual vínculo deseja editar?
                </p>
                <span className="text-[11px] font-semibold text-slate-400">
                  {vinculosExistentes.length} vínculos
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {vinculosExistentes.map((v) => {
                  const ativo = v._uiKey === vinculoSelecionadoKey;
                  const edPend = edicoesEfetivasMap[v._uiKey];
                  const tNorm = norm(edPend?.turno || v.turno);
                  const aulasBadge = edPend ? Number(edPend.aulas) || 0 : Number(v.aulas) || 0;
                  return (
                    <button
                      key={v._uiKey}
                      type="button"
                      onClick={() => selecionarBadgeVinculoParaEditar(v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                        ativo
                          ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20 ring-2 ring-blue-200"
                          : edPend
                          ? "bg-amber-50 hover:bg-amber-100/70 text-slate-800 border-amber-300"
                          : "bg-slate-50 hover:bg-blue-50/70 text-slate-700 border-slate-200 hover:border-blue-300"
                      }`}
                    >
                      <span
                        className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border uppercase ${
                          ativo
                            ? "bg-white/20 text-white border-white/30"
                            : turnoBadgeStyles[tNorm] || "bg-gray-100 text-gray-700 border-gray-200"
                        }`}
                      >
                        {tNorm}
                      </span>
                      <span
                        className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border uppercase ${
                          ativo
                            ? "bg-white/20 text-white border-white/30"
                            : corSemestreCurto(edPend ? edPend.semestre : v.semestre)
                        }`}
                      >
                        {labelSemestreCurto(edPend ? edPend.semestre : v.semestre)}
                      </span>
                      <span
                        className={`text-xs font-bold truncate max-w-[155px] ${
                          ativo ? "text-white" : "text-slate-800"
                        }`}
                      >
                        {(v.disciplina_nome || "—").toUpperCase()}
                      </span>
                      <span
                        className={`text-[11px] font-extrabold ${
                          ativo ? "text-blue-100" : edPend ? "text-amber-800" : "text-blue-600"
                        }`}
                      >
                        · {aulasBadge}h{edPend ? "*" : ""}
                      </span>
                      {ativo && <CheckIcon className="w-3.5 h-3.5 text-white flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
              {!vinculoEmEdicao && (
                <p className="text-[11.5px] text-blue-600 font-semibold pt-0.5">
                  👆 Clique em um dos badges acima para carregar os dados do vínculo.
                </p>
              )}
            </div>
          )}

          {erroApi && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              ⚠️ {erroApi}
            </div>
          )}

          {/* Campos do Formulário */}
          {exibirFormularioCampos && (
            <>
              {/* Turno */}
              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 ml-1">
                  <ClockIcon
                    className={`w-4 h-4 ${isModoEditar ? "text-blue-600" : "text-emerald-600"}`}
                  />{" "}
                  Turno
                </label>
                <select
                  value={formAtivo.turno}
                  onChange={(e) => atualizarCampoAtivo({ turno: e.target.value })}
                  className={`w-full h-11 border border-gray-200 rounded-xl bg-white shadow-sm focus:ring-2 focus:outline-none px-3 font-medium text-gray-700 ${
                    isModoEditar ? "focus:ring-blue-500" : "focus:ring-emerald-500"
                  }`}
                >
                  <option value="">Selecione o turno...</option>
                  {opcoesTurnoFinal.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                {erros.turno && (
                  <p className="text-red-500 text-xs mt-1 ml-1 italic">{erros.turno}</p>
                )}
              </div>

              {/* Regime / Semestre */}
              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 ml-1">
                  🗓️ Regime / Semestre do Vínculo
                </label>
                <select
                  value={formAtivo.semestre}
                  onChange={(e) =>
                    atualizarCampoAtivo({ semestre: Number(e.target.value) })
                  }
                  className={`w-full h-11 border border-gray-200 rounded-xl bg-white shadow-sm focus:ring-2 focus:outline-none px-3 font-medium text-gray-700 ${
                    isModoEditar ? "focus:ring-blue-500" : "focus:ring-emerald-500"
                  }`}
                >
                  <option value={0}>🔄 Anual / Ambos os Semestres</option>
                  <option value={1}>🗓️ 1º Semestre</option>
                  <option value={2}>🗓️ 2º Semestre</option>
                </select>
              </div>

              {/* Disciplina */}
              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 ml-1">
                  <BookOpenIcon
                    className={`w-4 h-4 ${isModoEditar ? "text-blue-600" : "text-emerald-600"}`}
                  />{" "}
                  Disciplina
                </label>
                <button
                  type="button"
                  onClick={() => setDiscModalOpen(true)}
                  className={`w-full h-11 border rounded-xl bg-white shadow-sm px-3 flex items-center gap-2 transition-all outline-none focus:ring-2 group cursor-pointer ${
                    isModoEditar
                      ? "focus:ring-blue-500 hover:border-blue-400"
                      : "focus:ring-emerald-500 hover:border-emerald-400"
                  } ${erros.disciplina_id ? "border-red-400" : "border-gray-200"}`}
                >
                  {nomeDisciplinaExibicao ? (
                    <span className="font-bold text-gray-800 text-sm flex-1 text-left truncate">
                      {nomeDisciplinaExibicao}
                    </span>
                  ) : (
                    <span className="text-gray-400 text-sm flex-1 text-left">
                      Selecione a disciplina...
                    </span>
                  )}
                  <ChevronRightIcon
                    className={`w-4 h-4 text-gray-300 flex-shrink-0 transition-colors ${
                      isModoEditar
                        ? "group-hover:text-blue-400"
                        : "group-hover:text-emerald-400"
                    }`}
                  />
                </button>
                {erros.disciplina_id && (
                  <p className="text-red-500 text-xs mt-1 ml-1 italic">{erros.disciplina_id}</p>
                )}
              </div>

              {/* Aulas */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap ml-1">
                  <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-700">
                    <AcademicCapIcon
                      className={`w-4 h-4 ${isModoEditar ? "text-blue-600" : "text-emerald-600"}`}
                    />{" "}
                    Carga horária semanal (aulas)
                  </label>
                  {infoCargaSalva.cargaCadastro > 0 && (
                    <span
                      className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${
                        avaliacaoConjunta && !avaliacaoConjunta.ok
                          ? "bg-amber-50 text-amber-800 border-amber-300"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      Cadastro do professor: {infoCargaSalva.cargaCadastro}h
                      {avaliacaoConjunta && !isModoEditar
                        ? ` · Livre: ${avaliacaoConjunta.livre_apos_edicoes}h`
                        : avaliacaoConjunta && isModoEditar
                        ? ` · Soma projetada: ${avaliacaoConjunta.nova_carga_vinculos}h`
                        : ""}
                    </span>
                  )}
                </div>
                <CleanIntInput
                  min={0}
                  max={45}
                  fallback={0}
                  value={formAtivo.aulas}
                  onChangeValue={(num) =>
                    atualizarCampoAtivo({ aulas: num }, { tocouAulas: true })
                  }
                  className={`w-full px-3 border outline-none h-11 rounded-xl shadow-sm focus:ring-2 font-bold text-center bg-white ${
                    avaliacaoConjunta && !avaliacaoConjunta.ok
                      ? "border-amber-400 text-amber-800 focus:ring-amber-500"
                      : isModoEditar
                      ? "border-gray-200 focus:ring-blue-500 text-blue-700"
                      : "border-gray-200 focus:ring-emerald-500 text-emerald-700"
                  }`}
                />
                {erros.aulas && (
                  <p className="text-red-500 text-xs mt-1 ml-1 italic">{erros.aulas}</p>
                )}

                {/* Atalho orientado na aba Editar: ao reduzir um vínculo e sobrar saldo livre, convida a criar o próximo na mesma janela */}
                {isModoEditar &&
                  avaliacaoConjunta &&
                  avaliacaoConjunta.ok &&
                  avaliacaoConjunta.aulas_ausentes > 0 &&
                  !temNovoVinculoCompleto && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs">
                      <span className="text-emerald-900 font-semibold">
                        💡 Sobram <strong>{avaliacaoConjunta.aulas_ausentes}h</strong> livres do
                        cadastro ({infoCargaSalva.cargaCadastro}h).
                      </span>
                      <button
                        type="button"
                        onClick={() => ativarAbaCriar(avaliacaoConjunta.aulas_ausentes)}
                        className="font-extrabold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap cursor-pointer"
                      >
                        + Preencher novo vínculo ({avaliacaoConjunta.aulas_ausentes}h) →
                      </button>
                    </div>
                  )}

                {agrupamentoExistenteInfo && (
                  <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-950 space-y-1">
                    <div className="font-extrabold text-purple-800">
                      👥 Modo Híbrido (Turmas Regulares + Agrupamento na mesma disciplina)
                    </div>
                    <p className="text-[11px] text-purple-900 leading-snug">
                      Este docente já possui <strong>{agrupamentoExistenteInfo.horasAgr}h</strong> em
                      Turma(s) de Agrupamento
                      {agrupamentoExistenteInfo.nomes
                        ? ` (${agrupamentoExistenteInfo.nomes})`
                        : ""}
                      . Informe acima a <strong>carga total da disciplina no turno</strong>{" "}
                      (regulares + {agrupamentoExistenteInfo.horasAgr}h do agrupamento).
                    </p>
                    <div className="text-[11px] font-bold text-indigo-900 bg-white/80 px-2.5 py-1 rounded-lg border border-purple-200">
                      Divisão com {Number(formAtivo.aulas) || 0}h:{" "}
                      <span className="text-emerald-700">
                        {Math.max(
                          0,
                          (Number(formAtivo.aulas) || 0) - agrupamentoExistenteInfo.horasAgr
                        )}
                        h p/ turmas regulares
                      </span>{" "}
                      +{" "}
                      <span className="text-purple-700">
                        {agrupamentoExistenteInfo.horasAgr}h em Agrupamento
                      </span>{" "}
                      ={" "}
                      <strong>
                        {Math.max(Number(formAtivo.aulas) || 0, agrupamentoExistenteInfo.horasAgr)}h
                        totais
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Rodapé */}
          <div className="pt-4 border-t border-gray-200 flex gap-3 justify-end flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className={`px-6 py-2.5 rounded-xl border font-bold transition-all text-sm cursor-pointer ${
                salvouNestaSessao
                  ? "border-slate-300 bg-slate-800 hover:bg-slate-900 text-white"
                  : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              {salvouNestaSessao ? "CONCLUIR" : "CANCELAR"}
            </button>
            {(!isModoEditar || vinculosExistentes.length > 0) && (
              <button
                type="submit"
                disabled={
                  enviando ||
                  (isModoEditar && !vinculoEmEdicao && qtdEdicoesPendentes === 0 && !temNovoVinculoCompleto)
                }
                className={`px-6 py-2.5 rounded-xl text-white font-bold shadow-lg transition-all hover:-translate-y-0.5 disabled:opacity-45 disabled:hover:translate-y-0 text-sm cursor-pointer ${
                  operacaoConjuntaPronta
                    ? "bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 shadow-indigo-500/30"
                    : isModoEditar
                    ? "bg-blue-600 hover:bg-blue-700 shadow-blue-500/30"
                    : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/30"
                }`}
              >
                {textoBotaoSubmit}
              </button>
            )}
          </div>
        </form>
      </div>

      <DisciplinaModal
        open={discModalOpen}
        disciplinas={disciplinas}
        selectedId={formAtivo.disciplina_id}
        onSelect={(d) => atualizarCampoAtivo({ disciplina_id: d.id })}
        onClose={() => setDiscModalOpen(false)}
      />

      <ModalCoerenciaCargaVinculo
        open={Boolean(conflitoCargaModal)}
        conflito={conflitoCargaModal}
        professorNome={professor?.nome}
        anoLetivo={anoLetivo}
        aulasDigitadas={Number(formAtivo.aulas) || 0}
        temOperacaoConjunta={operacaoConjuntaPronta || qtdEdicoesPendentes > 0}
        enviando={enviando}
        onVoltarEditarVinculo={() => setConflitoCargaModal(null)}
        onAjustarVinculoAutomatico={async (novoValorVinculo) => {
          atualizarCampoAtivo({ aulas: novoValorVinculo }, { tocouAulas: true });
          await executarPersistenciaConjunta({ aulasFocoOverride: novoValorVinculo });
        }}
        onAtualizarCadastroESalvar={async (novaCargaCad) => {
          await executarPersistenciaConjunta({
            atualizarCargaCadastro: true,
            novaCargaCadastro: novaCargaCad,
          });
        }}
        onAbrirFichaDocente={
          onAbrirEditarDocente
            ? () => {
                setConflitoCargaModal(null);
                onClose();
                onAbrirEditarDocente(professor);
              }
            : null
        }
      />
    </div>,
    document.body
  );
}
