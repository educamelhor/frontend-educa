// src/features/secretaria/professores/VinculoForm.jsx
// ============================================================
// Modal Clean Orientado para ADICIONAR ou EDITAR vínculos do professor
// - Aba 1 (fallback padrão): Criar Vínculo
// - Aba 2: Editar Vínculo
//   • 1 vínculo cadastrado -> carrega dados automaticamente
//   • 2+ vínculos cadastrados -> exibe 1 badge por vínculo solicitando qual editar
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
} from "@heroicons/react/24/solid";
import api from "../../../services/api";
import CleanIntInput from "../../../components/ui/CleanIntInput";
import {
  avaliarCoerenciaVinculoLocal,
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
        {/* Header Executivo */}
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

        {/* Corpo Orientado e Clean */}
        <div className="p-6 space-y-4 bg-slate-50/60">
          {/* Comparativo Direto: Cadastro vs Soma dos Vínculos */}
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
            Com <strong>{aulasDigitadas}h</strong> neste vínculo, a carga vinculada chega a{" "}
            <strong>{conflito.nova_carga_vinculos}h</strong> e ultrapassa as{" "}
            <strong>{conflito.carga_cadastro}h</strong> cadastradas para o docente. Para manter o
            sistema coerente, escolha uma das opções abaixo:
          </p>

          {/* Opção 1: Editar a carga do vínculo */}
          <div className="p-4 rounded-2xl bg-white border border-emerald-200 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                <PencilSquareIcon className="w-4 h-4 text-emerald-600" />
                Opção 1 · Editar a carga do vínculo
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
                  Ajustar vínculo para {maxVinculo}h e Salvar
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
                {podeAjustarAuto ? "Digitar outro valor" : "Voltar e editar carga do vínculo"}
              </button>
            </div>
          </div>

          {/* Opção 2: Editar a carga de cadastro do professor */}
          <div className="p-4 rounded-2xl bg-white border border-blue-200 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-blue-900 flex items-center gap-1.5">
                <ArrowUpCircleIcon className="w-4 h-4 text-blue-600" />
                Opção 2 · Editar a carga de cadastro do professor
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
  onAbrirEditarDocente,
  professor,
  anoLetivo,
  abaInicial = "criar",
  vinculoInicialKey = null,
}) {
  const [aba, setAba] = useState("criar"); // "criar" (fallback) | "editar"
  const [vinculoSelecionadoKey, setVinculoSelecionadoKey] = useState(null);
  const [form, setForm] = useState({ turno: "", disciplina_id: "", aulas: 2, semestre: 0 });
  const [erros, setErros] = useState({});
  const [erroApi, setErroApi] = useState("");
  const [enviando, setEnviando] = useState(false);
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

  const carregarDadosVinculoNoForm = useCallback((v) => {
    if (!v) return;
    setForm({
      turno: norm(v.turno),
      disciplina_id: v.disciplina_id != null ? Number(v.disciplina_id) : "",
      aulas: Math.max(0, Number(v.aulas) || 0),
      semestre: Number(v.semestre) || 0,
    });
    setErros({});
    setErroApi("");
  }, []);

  const ativarAbaCriar = useCallback(() => {
    setAba("criar");
    setVinculoSelecionadoKey(null);
    setForm({ turno: "", disciplina_id: "", aulas: 2, semestre: 0 });
    setErros({});
    setErroApi("");
  }, []);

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
          carregarDadosVinculoNoForm(alvo);
          return;
        }
      }

      // Item 4: Se o professor tem apenas 1 vínculo, carrega automaticamente os dados dele!
      if (vinculosExistentes.length === 1) {
        const unico = vinculosExistentes[0];
        setVinculoSelecionadoKey(unico._uiKey);
        carregarDadosVinculoNoForm(unico);
        return;
      }

      // Item 5: Se tiver 2+ vínculos, solicita através dos badges qual deseja editar!
      setVinculoSelecionadoKey(null);
    },
    [vinculosExistentes, carregarDadosVinculoNoForm]
  );

  const selecionarBadgeVinculoParaEditar = (v) => {
    if (!v) return;
    setVinculoSelecionadoKey(v._uiKey);
    carregarDadosVinculoNoForm(v);
  };

  const selectedDisc = useMemo(
    () => disciplinas.find((d) => String(d.id) === String(form.disciplina_id)),
    [disciplinas, form.disciplina_id]
  );

  const nomeDisciplinaExibicao = useMemo(() => {
    if (selectedDisc) {
      return (selectedDisc.disciplina ?? selectedDisc.nome ?? "—").toUpperCase();
    }
    if (
      aba === "editar" &&
      vinculoEmEdicao &&
      String(vinculoEmEdicao.disciplina_id) === String(form.disciplina_id) &&
      vinculoEmEdicao.disciplina_nome
    ) {
      return String(vinculoEmEdicao.disciplina_nome).toUpperCase();
    }
    return "";
  }, [selectedDisc, aba, vinculoEmEdicao, form.disciplina_id]);

  // Detecta se o professor já possui horas alocadas em Turmas de Agrupamento para o (turno, disciplina, semestre) selecionado (Modo Híbrido)
  const agrupamentoExistenteInfo = useMemo(() => {
    const listaAgr = Array.isArray(professor?.agrupamentos_vinculos)
      ? professor.agrupamentos_vinculos
      : [];
    if (!form.disciplina_id || listaAgr.length === 0) return null;
    const turnoSel = norm(form.turno);
    const semSel = Number(form.semestre) || 0;
    const matches = listaAgr.filter((ag) => {
      if (Number(ag.disciplina_id) !== Number(form.disciplina_id)) return false;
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
  }, [professor, form.disciplina_id, form.turno, form.semestre]);

  const infoCargaCadastro = useMemo(
    () => obterCargaCadastroProfessor(professor),
    [professor]
  );

  const avaliacaoCargaAtual = useMemo(() => {
    if (!professor) return null;
    if (aba === "editar" && !vinculoEmEdicao) return null;
    return avaliarCoerenciaVinculoLocal({
      professor,
      modo: aba === "editar" ? "editar" : "criar",
      vinculoId:
        aba === "editar" && vinculoEmEdicao
          ? vinculoEmEdicao.id != null
            ? vinculoEmEdicao.id
            : 0
          : null,
      novoVinculo: {
        turno: form.turno || vinculoEmEdicao?.turno || "MATUTINO",
        disciplina_id: Number(form.disciplina_id) || Number(vinculoEmEdicao?.disciplina_id) || 0,
        semestre: Number(form.semestre) || 0,
        aulas: Number(form.aulas) || 0,
      },
    });
  }, [professor, aba, vinculoEmEdicao, form.turno, form.disciplina_id, form.semestre, form.aulas]);

  const wasOpenRef = useRef(false);
  const lastInitKeyRef = useRef("");

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastInitKeyRef.current = "";
      setConflitoCargaModal(null);
      return;
    }

    const currentInitKey = `${professor?.id ?? ""}|${abaInicial}|${vinculoInicialKey ?? ""}`;
    if (!wasOpenRef.current || lastInitKeyRef.current !== currentInitKey) {
      wasOpenRef.current = true;
      lastInitKeyRef.current = currentInitKey;
      if (abaInicial === "editar" && vinculosExistentes.length > 0) {
        ativarAbaEditar(vinculoInicialKey);
      } else {
        // Fallback padrão: aba Criar
        ativarAbaCriar();
      }
    }
  }, [open, professor?.id, abaInicial, vinculoInicialKey, vinculosExistentes.length, ativarAbaCriar, ativarAbaEditar]);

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
    const cur = norm(form.turno);
    if (cur && !turnos.includes(cur)) {
      return [cur, ...turnos];
    }
    return turnos;
  }, [turnos, form.turno]);

  const validar = () => {
    const e = {};
    if (!form.turno) e.turno = "Selecione o turno";
    if (!form.disciplina_id) e.disciplina_id = "Selecione uma disciplina";
    if (form.aulas < 0 || form.aulas > 45) e.aulas = "Entre 0 e 45";
    return e;
  };

  const executarPersistenciaVinculo = async ({
    aulasOverride = null,
    atualizarCargaCadastro = false,
    novaCargaCadastro = null,
  } = {}) => {
    const aulasEfetivas =
      aulasOverride !== null && aulasOverride !== undefined
        ? Number(aulasOverride)
        : Number(form.aulas);

    setEnviando(true);
    let resultado = false;

    if (aba === "editar" && vinculoEmEdicao) {
      resultado = await onEditar?.({
        vinculo_id: vinculoEmEdicao.id != null ? vinculoEmEdicao.id : "legado",
        turno: form.turno,
        disciplina_id: Number(form.disciplina_id),
        aulas: aulasEfetivas,
        semestre: Number(form.semestre),
        atualizar_carga_cadastro: atualizarCargaCadastro,
        nova_carga_cadastro: novaCargaCadastro,
      });
    } else {
      resultado = await onSalvar?.({
        turno: form.turno,
        disciplina_id: Number(form.disciplina_id),
        aulas: aulasEfetivas,
        semestre: Number(form.semestre),
        atualizar_carga_cadastro: atualizarCargaCadastro,
        nova_carga_cadastro: novaCargaCadastro,
      });
    }

    setEnviando(false);

    if (resultado === true || resultado?.ok) {
      setConflitoCargaModal(null);
      onClose();
      return;
    }

    // Caso o backend retorne conflito estruturado HTTP 409 (CARGA_VINCULOS_EXCEDE_CADASTRO)
    if (resultado?.conflict?.code === "CARGA_VINCULOS_EXCEDE_CADASTRO") {
      setConflitoCargaModal(resultado.conflict);
      return;
    }

    if (typeof resultado === "string" && resultado) {
      setConflitoCargaModal(null);
      setErroApi(resultado);
    } else if (resultado?.error) {
      setConflitoCargaModal(null);
      setErroApi(resultado.error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErroApi("");

    if (aba === "editar" && !vinculoEmEdicao) {
      setErroApi("Selecione acima qual vínculo deseja editar.");
      return;
    }

    const novosErros = validar();
    if (Object.keys(novosErros).length) {
      setErros(novosErros);
      return;
    }

    // Interceptação proativa: se a carga ou soma dos vínculos ultrapassar a carga cadastrada do professor, abre o Modal Prêmium!
    const avaliacao = avaliarCoerenciaVinculoLocal({
      professor,
      modo: aba === "editar" ? "editar" : "criar",
      vinculoId:
        aba === "editar" && vinculoEmEdicao
          ? vinculoEmEdicao.id != null
            ? vinculoEmEdicao.id
            : 0
          : null,
      novoVinculo: {
        turno: form.turno,
        disciplina_id: Number(form.disciplina_id),
        semestre: Number(form.semestre),
        aulas: Number(form.aulas),
      },
    });

    if (!avaliacao.ok) {
      setConflitoCargaModal(avaliacao);
      return;
    }

    await executarPersistenciaVinculo();
  };

  if (!open) return null;

  const isModoEditar = aba === "editar";
  const exibirFormularioCampos =
    !isModoEditar || (vinculosExistentes.length > 0 && Boolean(vinculoEmEdicao));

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
            isModoEditar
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
              <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
                <span>{isModoEditar ? "Editar Vínculo" : "Novo Vínculo"}</span>
                {anoLetivo && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-white/20 text-white font-extrabold">
                    {anoLetivo}
                  </span>
                )}
              </h2>
              <p className="text-white/90 text-xs truncate max-w-[260px]">
                {professor?.nome || "Professor"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-all z-10"
          >
            <XMarkIcon className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Barra Clean de Duas Abas: Criar (Fallback) | Editar */}
        <div className="px-6 pt-4 pb-2 bg-white border-b border-gray-100 flex-shrink-0">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={ativarAbaCriar}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                !isModoEditar
                  ? "bg-white text-emerald-700 shadow-sm border border-emerald-200/80"
                  : "text-slate-600 hover:text-slate-800"
              }`}
            >
              <PlusCircleIcon className="w-4 h-4" />
              <span>Criar</span>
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
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 bg-gray-50/50 overflow-y-auto flex-1">
          {/* Contexto da Aba EDITAR */}
          {isModoEditar && vinculosExistentes.length === 0 && (
            <div className="p-5 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
              <p className="text-sm font-bold text-slate-700">
                Nenhum vínculo cadastrado para este docente em {anoLetivo || "vigência"}.
              </p>
              <p className="text-xs text-slate-500">
                Utilize a aba <strong>Criar</strong> para adicionar o primeiro vínculo de turno e disciplina.
              </p>
              <button
                type="button"
                onClick={ativarAbaCriar}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all"
              >
                <PlusCircleIcon className="w-4 h-4" />
                Ir para Criar Vínculo
              </button>
            </div>
          )}

          {/* Caso 1 único vínculo: badge informativo limpo confirmando o vínculo carregado */}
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
                </span>
              </div>
            </div>
          )}

          {/* Caso 2+ vínculos: solicitação orientada por badges (1 badge para cada vínculo) */}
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
                  const tNorm = norm(v.turno);
                  return (
                    <button
                      key={v._uiKey}
                      type="button"
                      onClick={() => selecionarBadgeVinculoParaEditar(v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                        ativo
                          ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20 ring-2 ring-blue-200"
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
                            : corSemestreCurto(v.semestre)
                        }`}
                      >
                        {labelSemestreCurto(v.semestre)}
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
                          ativo ? "text-blue-100" : "text-blue-600"
                        }`}
                      >
                        · {Number(v.aulas) || 0}h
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

          {/* Campos do Formulário (exibidos na aba Criar ou assim que o vínculo alvo estiver selecionado na aba Editar) */}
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
                  value={form.turno}
                  onChange={(e) => setForm((p) => ({ ...p, turno: e.target.value }))}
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
                  value={form.semestre}
                  onChange={(e) => setForm((p) => ({ ...p, semestre: Number(e.target.value) }))}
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
                  className={`w-full h-11 border rounded-xl bg-white shadow-sm px-3 flex items-center gap-2 transition-all outline-none focus:ring-2 group ${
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
                  {infoCargaCadastro.efetiva > 0 && (
                    <span
                      className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${
                        avaliacaoCargaAtual && !avaliacaoCargaAtual.ok
                          ? "bg-amber-50 text-amber-800 border-amber-300"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      Cadastro do professor: {infoCargaCadastro.efetiva}h
                      {avaliacaoCargaAtual &&
                      avaliacaoCargaAtual.carga_antes > 0 &&
                      aba === "criar"
                        ? ` · Livre: ${avaliacaoCargaAtual.max_aulas_este_vinculo}h`
                        : ""}
                    </span>
                  )}
                </div>
                <CleanIntInput
                  min={0}
                  max={45}
                  fallback={0}
                  value={form.aulas}
                  onChangeValue={(num) => setForm((p) => ({ ...p, aulas: num }))}
                  className={`w-full px-3 border outline-none h-11 rounded-xl shadow-sm focus:ring-2 font-bold text-center bg-white ${
                    avaliacaoCargaAtual && !avaliacaoCargaAtual.ok
                      ? "border-amber-400 text-amber-800 focus:ring-amber-500"
                      : isModoEditar
                      ? "border-gray-200 focus:ring-blue-500 text-blue-700"
                      : "border-gray-200 focus:ring-emerald-500 text-emerald-700"
                  }`}
                />
                {erros.aulas && (
                  <p className="text-red-500 text-xs mt-1 ml-1 italic">{erros.aulas}</p>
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
                      Divisão com {Number(form.aulas) || 0}h:{" "}
                      <span className="text-emerald-700">
                        {Math.max(
                          0,
                          (Number(form.aulas) || 0) - agrupamentoExistenteInfo.horasAgr
                        )}
                        h p/ turmas regulares
                      </span>{" "}
                      +{" "}
                      <span className="text-purple-700">
                        {agrupamentoExistenteInfo.horasAgr}h em Agrupamento
                      </span>{" "}
                      ={" "}
                      <strong>
                        {Math.max(Number(form.aulas) || 0, agrupamentoExistenteInfo.horasAgr)}h
                        totais
                      </strong>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Rodapé */}
          <div className="pt-4 border-t border-gray-200 flex gap-3 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition-all text-sm"
            >
              CANCELAR
            </button>
            {(!isModoEditar || vinculosExistentes.length > 0) && (
              <button
                type="submit"
                disabled={enviando || (isModoEditar && !vinculoEmEdicao)}
                className={`px-7 py-2.5 rounded-xl text-white font-bold shadow-lg transition-all hover:-translate-y-0.5 disabled:opacity-45 disabled:hover:translate-y-0 text-sm ${
                  isModoEditar
                    ? "bg-blue-600 hover:bg-blue-700 shadow-blue-500/30"
                    : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/30"
                }`}
              >
                {enviando
                  ? "SALVANDO..."
                  : isModoEditar
                  ? "SALVAR ALTERAÇÕES"
                  : "ADICIONAR VÍNCULO"}
              </button>
            )}
          </div>
        </form>
      </div>

      <DisciplinaModal
        open={discModalOpen}
        disciplinas={disciplinas}
        selectedId={form.disciplina_id}
        onSelect={(d) => setForm((p) => ({ ...p, disciplina_id: d.id }))}
        onClose={() => setDiscModalOpen(false)}
      />

      <ModalCoerenciaCargaVinculo
        open={Boolean(conflitoCargaModal)}
        conflito={conflitoCargaModal}
        professorNome={professor?.nome}
        anoLetivo={anoLetivo}
        aulasDigitadas={Number(form.aulas) || 0}
        enviando={enviando}
        onVoltarEditarVinculo={() => setConflitoCargaModal(null)}
        onAjustarVinculoAutomatico={async (novoValorVinculo) => {
          setForm((p) => ({ ...p, aulas: novoValorVinculo }));
          await executarPersistenciaVinculo({ aulasOverride: novoValorVinculo });
        }}
        onAtualizarCadastroESalvar={async (novaCargaCad) => {
          await executarPersistenciaVinculo({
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
