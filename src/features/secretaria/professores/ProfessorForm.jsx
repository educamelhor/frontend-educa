// src/features/professores/ProfessorForm.jsx
// ============================================================================
// Formulário de Professor - DESIGN PREMIUM
// - Suporta criação e edição.
// - NOVO CADASTRO: obrigatórios = CPF, Nome, Turno, Disciplina, Aulas.
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import ReactDOM from "react-dom";
import { Button } from "../../../components/ui/Button";
import {
  AcademicCapIcon,
  XMarkIcon,
  IdentificationIcon,
  UserIcon,
  ClockIcon,
  BookOpenIcon,
  HashtagIcon,
  MagnifyingGlassIcon,
  CheckIcon,
  ChevronRightIcon,
  PencilSquareIcon,
  ExclamationTriangleIcon,
  ArrowUpCircleIcon,
} from "@heroicons/react/24/solid";
import api from "../../../services/api";
import CleanIntInput from "../../../components/ui/CleanIntInput";
import {
  avaliarCoerenciaCadastroLocal,
  obterCargaCadastroProfessor,
} from "./coerenciaCargaHelper";

// ─────────────────────────────────────────────────────────────
// Util
const toStr = (v) => (v == null ? "" : String(v));
const norm  = (v) => toStr(v).trim().toUpperCase();

// ─────────────────────────────────────────────────────────────
// Badges
const ETAPA_STYLES = {
  fundamental: { bg: "#dbeafe", text: "#1e40af", border: "#bfdbfe" },
  médio:       { bg: "#fef3c7", text: "#92400e", border: "#fde68a" },
  medio:       { bg: "#fef3c7", text: "#92400e", border: "#fde68a" },
};
const TURNO_STYLE = { bg: "#1e3a5f", text: "#ffffff" };

function EtapaBadge({ etapa, inverted }) {
  const key = (etapa ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const s = ETAPA_STYLES[key] ?? { bg: "#f3f4f6", text: "#374151", border: "#e5e7eb" };
  if (inverted) {
    return (
      <span style={{ background: "rgba(255,255,255,0.22)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
        {(etapa ?? "").toUpperCase()}
      </span>
    );
  }
  return (
    <span style={{ background: s.bg, color: s.text, border: `1px solid ${s.border}`, borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
      {(etapa ?? "").toUpperCase()}
    </span>
  );
}

function TurnoBadge({ turno, inverted }) {
  if (inverted) {
    return (
      <span style={{ background: "rgba(255,255,255,0.22)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
        {(turno ?? "").toUpperCase()}
      </span>
    );
  }
  return (
    <span style={{ background: TURNO_STYLE.bg, color: TURNO_STYLE.text, borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
      {(turno ?? "").toUpperCase()}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────
// Modal premium de seleção de disciplina
function DisciplinaModal({ open, disciplinas, selectedId, onSelect, onClose }) {
  const [search, setSearch] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) { setSearch(""); setTimeout(() => inputRef.current?.focus(), 50); }
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return disciplinas;
    return disciplinas.filter(d => {
      const nome  = (d.disciplina ?? d.nome ?? "").toLowerCase();
      const etapa = (d.etapa ?? "").toLowerCase();
      const turno = (d.turno ?? "").toLowerCase();
      return nome.includes(q) || etapa.includes(q) || turno.includes(q);
    });
  }, [disciplinas, search]);

  if (!open) return null;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      style={{ zIndex: 100000 }}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden"
        style={{ maxWidth: 520, maxHeight: "80vh" }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 to-blue-700 p-5 flex justify-between items-center text-white relative overflow-hidden flex-shrink-0">
          <div className="absolute -top-8 -left-8 w-28 h-28 bg-white/10 rounded-full blur-2xl" />
          <div className="flex items-center gap-3 relative z-10">
            <div className="bg-white/20 p-2.5 rounded-xl backdrop-blur-md">
              <BookOpenIcon className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold tracking-tight">Selecionar Disciplina</h3>
              <p className="text-blue-200 text-xs">{disciplinas.length} disciplina{disciplinas.length !== 1 ? "s" : ""} disponível{disciplinas.length !== 1 ? "is" : ""}</p>
            </div>
          </div>
          <button onClick={onClose} className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-all z-10">
            <XMarkIcon className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-gray-100 flex-shrink-0">
          <div className="relative">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nome, etapa ou turno…"
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 transition-all"
            />
          </div>
        </div>

        {/* List */}
        <div className="overflow-y-auto flex-1 p-3 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">Nenhuma disciplina encontrada</p>
          ) : (
            filtered.map(d => {
              const isSelected = String(d.id) === String(selectedId);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => { onSelect(d); onClose(); }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all text-left group ${
                    isSelected
                      ? "bg-gradient-to-r from-blue-600 to-blue-500 shadow-lg shadow-blue-500/30"
                      : "hover:bg-blue-50"
                  }`}
                >
                  {/* Icon */}
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 transition-all ${
                    isSelected ? "bg-white/20" : "bg-blue-100 group-hover:bg-blue-200"
                  }`}>
                    {isSelected
                      ? <CheckIcon className="w-4 h-4 text-white" />
                      : <BookOpenIcon className="w-4 h-4 text-blue-600" />}
                  </div>

                  {/* Name */}
                  <span className={`font-bold text-sm flex-1 ${isSelected ? "text-white" : "text-gray-800"}`}>
                    {(d.disciplina ?? d.nome ?? "—").toUpperCase()}
                  </span>

                  {/* Badges */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {d.etapa && <EtapaBadge etapa={d.etapa} inverted={isSelected} />}
                    {d.turno && <TurnoBadge turno={d.turno} inverted={isSelected} />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-gray-100 flex justify-end flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl border border-gray-200 bg-white text-gray-600 text-sm font-semibold hover:bg-gray-50 transition-all"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─────────────────────────────────────────────────────────────
// Validação de CPF
function validarCPF(cpf) {
  cpf = String(cpf || "").replace(/[^\d]+/g, "");
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(cpf.charAt(i)) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpf.charAt(9))) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(cpf.charAt(i)) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpf.charAt(10))) return false;
  return true;
}

// ─────────────────────────────────────────────────────────────
// Modal Prêmium: Coerência ao Editar Cadastro do Docente (Cadastro < Vínculos)
function ModalCoerenciaCargaCadastro({
  open,
  conflito,
  professorNome,
  anoLetivo,
  enviando,
  onFechar,
  onAjustarVinculoUnicoESalvar,
  onIrEditarVinculos,
  onIgualarCadastroAosVinculos,
}) {
  if (!open || !conflito) return null;

  const vincUnico = conflito.vinculo_unico;
  const labelVincUnico = vincUnico
    ? `${String(vincUnico.disciplina_nome || "Disciplina").toUpperCase()} · ${String(
        vincUnico.turno || ""
      ).toUpperCase()}`
    : "Vínculo atual";

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
      style={{ zIndex: 260000 }}
      onClick={() => !enviando && onFechar?.()}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-amber-200/80"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 p-5 text-white relative overflow-hidden">
          <div className="flex items-start justify-between gap-3 relative z-10">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2.5 rounded-xl">
                <ExclamationTriangleIcon className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-extrabold tracking-tight">
                    Inconsistência entre Cadastro e Vínculos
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
              onClick={onFechar}
              className="bg-white/10 hover:bg-white/20 p-1.5 rounded-full transition-all"
            >
              <XMarkIcon className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4 bg-slate-50/60">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 shadow-sm">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 block">
                Cadastro Informado
              </span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-amber-900 tabular-nums">
                  {conflito.carga_cadastro_proposta}h
                </span>
                <span className="text-xs font-semibold text-amber-700">/ semana</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                Vínculos Ativos
              </span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-slate-800 tabular-nums">
                  {conflito.carga_vinculos_atual}h
                </span>
                <span className="text-xs font-semibold text-slate-400">/ semana</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            O docente já possui <strong>{conflito.carga_vinculos_atual}h</strong> vinculadas
            {anoLetivo ? ` em ${anoLetivo}` : ""}. A carga de cadastro não pode ficar menor que a
            soma dos vínculos. Escolha como deseja alinhar:
          </p>

          <div className="space-y-2.5">
            {conflito.pode_ajustar_vinculo_unico && (
              <button
                type="button"
                disabled={enviando}
                onClick={onAjustarVinculoUnicoESalvar}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-2 text-left">
                  <PencilSquareIcon className="w-4 h-4 flex-shrink-0" />
                  <span>
                    Reduzir vínculo ({labelVincUnico}) para {conflito.carga_cadastro_proposta}h e
                    Salvar
                  </span>
                </span>
                <ChevronRightIcon className="w-4 h-4 flex-shrink-0" />
              </button>
            )}

            {onIrEditarVinculos && (
              <button
                type="button"
                disabled={enviando}
                onClick={onIrEditarVinculos}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-extrabold shadow-sm flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-2 text-left">
                  <PencilSquareIcon className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Abrir modal Editar Vínculo(s) do professor</span>
                </span>
                <ChevronRightIcon className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              </button>
            )}

            <button
              type="button"
              disabled={enviando}
              onClick={onIgualarCadastroAosVinculos}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-sm flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <span className="flex items-center gap-2 text-left">
                <ArrowUpCircleIcon className="w-4 h-4 flex-shrink-0" />
                <span>
                  Atualizar Carga de Cadastro para {conflito.carga_vinculos_atual}h e Salvar
                </span>
              </span>
              <ChevronRightIcon className="w-4 h-4 flex-shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─────────────────────────────────────────────────────────────
export default function ProfessorForm({
  open,
  onClose,
  onSubmit,
  onActivate,
  professor,
  anoLetivo,
  onAdicionarVinculo,
  onEditarVinculos,
}) {
  const [form, setForm] = useState({ turno: "", disciplina_id: "", aulas: 0, status: "" });
  const [profExistente, setProfExistente] = useState(null); // professor já cadastrado com este CPF
  const [verificandoCpf, setVerificandoCpf] = useState(false);
  const [erros, setErros]     = useState({});
  const [enviando, setEnviando] = useState(false);
  const [disciplinas, setDisciplinas] = useState([]);
  const [turnos, setTurnos]   = useState([]);
  const [discModalOpen, setDiscModalOpen] = useState(false);
  const [conflitoCadastroModal, setConflitoCadastroModal] = useState(null);

  const isEditMode = !!professor;

  const vinculosAtivosAno = useMemo(() => {
    const lista = Array.isArray(professor?.vinculos) ? professor.vinculos : [];
    return lista.filter(
      (v) => v && String(v.vinculo_status || "ativo").toLowerCase() !== "inativo"
    );
  }, [professor]);

  const infoCargaInicial = useMemo(
    () => (professor ? obterCargaCadastroProfessor(professor) : null),
    [professor]
  );

  const selectedDisc = useMemo(
    () => disciplinas.find(d => String(d.id) === String(form.disciplina_id)),
    [disciplinas, form.disciplina_id]
  );

  useEffect(() => {
    if (!open) {
      setConflitoCadastroModal(null);
      return;
    }
    setProfExistente(null);
    setConflitoCadastroModal(null);
    if (professor) {
      const infoCad = obterCargaCadastroProfessor(professor);
      const aulasInit = infoCad.bruta > 0 ? infoCad.bruta : infoCad.efetiva;
      setForm({
        id: professor.id ?? null,
        cpf: professor.cpf ? mascaraCPF(String(professor.cpf)) : "",
        nome: professor.nome ?? "",
        apelido: professor.apelido ?? "",
        data_nascimento: professor.data_nascimento ?? "",
        sexo: professor.sexo ?? "",
        turno: norm(professor.turno),
        disciplina_id: professor.disciplina_id ?? "",
        aulas: aulasInit,
        status: professor.status ?? "ativo",
      });
    } else {
      setForm({ cpf: "", nome: "", apelido: "", data_nascimento: "", sexo: "", turno: "", disciplina_id: "", aulas: 0, status: "ativo" });
    }
    setErros({});
  }, [open, professor]);

  // ✅ Verifica CPF ao sair do campo (somente no modo de novo cadastro)
  const handleCpfBlur = async () => {
    if (isEditMode) return;
    const cpfLimpo = String(form.cpf || "").replace(/\D/g, "");
    if (cpfLimpo.length !== 11) return;
    setVerificandoCpf(true);
    try {
      const token = localStorage.getItem("token");
      const res = await api.get(`/api/professores/por-cpf/${cpfLimpo}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 200 && res.data?.id) {
        setProfExistente(res.data); // Exibe o banner "Professor já cadastrado"
      }
    } catch (e) {
      if (e.response?.status === 404) setProfExistente(null); // Não existe, fluxo normal
    } finally {
      setVerificandoCpf(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const token = localStorage.getItem("token");
    if (!token) return;
    (async () => {
      try {
        const resDisc = await api.get("/api/disciplinas", { headers: { Authorization: `Bearer ${token}` } });
        setDisciplinas(resDisc.data || []);
        const resTurnos = await api.get("/api/turnos", { headers: { Authorization: `Bearer ${token}` } });
        const listaBruta = Array.isArray(resTurnos.data) ? resTurnos.data : [];
        const normalizados = listaBruta.map(t => typeof t === "string" ? norm(t) : norm(t?.nome ?? t?.turno ?? "")).filter(Boolean);
        const uniq = Array.from(new Set([...normalizados, "MATUTINO", "VESPERTINO", "NOTURNO", "INTEGRAL"]));
        setTurnos(uniq);
      } catch (e) { console.error("Erro ao carregar dados auxiliares:", e); }
    })();
  }, [open]);

  const mascaraCPF = (v) => String(v || "").replace(/\D/g, "").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({
      ...prev,
      [name]: name === "cpf" ? mascaraCPF(value) : name === "nome" ? value.toUpperCase() : name === "turno" ? norm(value) : value,
    }));
  };

  const turnoOptions = useMemo(() => turnos.map(t => ({ value: norm(t), label: norm(t) })), [turnos]);

  const validar = () => {
    const e = {};
    const cpfDigits = String(form.cpf || "").replace(/\D/g, "");
    if (!String(form.nome || "").trim()) {
      e.nome = "Informe o nome ou código da vaga (ex.: Maria ou Prof_1)";
    }
    // CPF é OPCIONAL: só valida Módulo-11 caso o usuário tenha digitado algum número
    if (cpfDigits.length > 0 && !validarCPF(cpfDigits)) {
      e.cpf = "CPF inválido (ou deixe em branco para cadastro rápido / vaga Prof_1)";
    }
    if (form.aulas < 0 || form.aulas > 60) {
      e.aulas = "Informe um valor entre 0 e 60";
    }
    return e;
  };

  const handleAtivar = async () => {
    if (!professor?.id) return;
    setEnviando(true);
    const ok = await onActivate(professor.id);
    setEnviando(false);
    if (ok) onClose();
  };

  const persistirCadastro = async (payloadForm) => {
    setEnviando(true);
    const res = await onSubmit(payloadForm);
    setEnviando(false);
    if (res === true || res?.ok) {
      setConflitoCadastroModal(null);
      onClose();
      return;
    }
    if (res?.conflict?.code === "CADASTRO_MENOR_QUE_VINCULOS") {
      setConflitoCadastroModal(res.conflict);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const novosErros = validar();
    if (Object.keys(novosErros).length) { setErros(novosErros); return; }

    if (isEditMode) {
      const avaliacao = avaliarCoerenciaCadastroLocal({
        novaCargaCadastro: Number(form.aulas) || 0,
        professor,
      });
      if (!avaliacao.ok) {
        setConflitoCadastroModal(avaliacao);
        return;
      }
    }

    await persistirCadastro(form);
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl shadow-2xl overflow-hidden max-w-3xl w-full flex flex-col transform transition-all duration-300"
          onClick={e => e.stopPropagation()}
        >
          {/* CABEÇALHO */}
          <div className="bg-gradient-to-r from-blue-900 to-blue-700 p-6 flex justify-between items-center text-white shadow-lg relative overflow-hidden">
            <div className="absolute top-0 left-0 w-32 h-32 bg-white/10 rounded-full -translate-x-16 -translate-y-16 blur-2xl" />
            <div className="flex items-center gap-3 relative z-10">
              <div className="bg-white/20 p-2 rounded-xl backdrop-blur-md">
                <IdentificationIcon className="w-8 h-8 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {isEditMode ? "Editar Docente" : "Cadastrar Professor"}
                </h2>
                <p className="text-blue-100 text-sm opacity-90">
                  {isEditMode
                    ? "Atualize as informações no sistema"
                    : profExistente
                    ? "Professor já encontrado — adicione um vínculo"
                    : "Realize o pré-cadastro de um novo docente"
                  }
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition-all duration-200 z-10 group">
              <XMarkIcon className="w-6 h-6 text-white group-hover:scale-110 transition-transform" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6 bg-gray-50/50 overflow-y-auto overflow-x-hidden max-h-[80vh]">

            {/* BANNER: Professor já cadastrado */}
            {!isEditMode && profExistente && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
                <div className="text-amber-500 text-2xl mt-0.5">⚠️</div>
                <div className="flex-1">
                  <p className="font-bold text-amber-800 text-sm">Professor já cadastrado!</p>
                  <p className="text-amber-700 text-xs mt-0.5">
                    <strong>{profExistente.nome}</strong> (CPF: {profExistente.cpf}) já existe no sistema.
                    Deseja adicionar um novo vínculo de disciplina/turno a este professor?
                  </p>
                  <p className="text-amber-600 text-xs mt-1">
                    Vínculos atuais: {profExistente.vinculos?.length
                      ? profExistente.vinculos.map(v => `${v.turno} · ${v.disciplina_nome}`).join(" | ")
                      : "Nenhum"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { onAdicionarVinculo?.(profExistente); onClose(); }}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition-all whitespace-nowrap flex-shrink-0"
                >
                  + VÍNCULO
                </button>
              </div>
            )}

            {/* Se professor já existe, oculta o formulário de novo cadastro */}
            {profExistente && !isEditMode ? null : (
              <>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-1 md:col-span-1">
                <label className="flex items-center justify-between text-sm font-semibold text-gray-700 ml-1">
                  <span className="flex items-center gap-1.5">
                    <UserIcon className="w-4 h-4 text-blue-600" /> Nome ou Vaga *
                  </span>
                  {!isEditMode && (
                    <button
                      type="button"
                      onClick={() => {
                        const rnd = Math.floor(1 + Math.random() * 99);
                        setForm((prev) => ({
                          ...prev,
                          nome: prev.nome || `PROF_${rnd}`,
                          apelido: prev.apelido || `P${rnd}`,
                        }));
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                    >
                      ⚡ Gerar Prof_N
                    </button>
                  )}
                </label>
                <input
                  name="nome"
                  placeholder="Ex: MARIA SILVA ou PROF_1"
                  value={form.nome || ""}
                  onChange={handleChange}
                  className="w-full px-3 border h-11 rounded-xl shadow-sm border-gray-200 focus:ring-2 focus:ring-blue-500 transition-all outline-none bg-white"
                />
                {erros.nome && <p className="text-red-500 text-xs mt-1 ml-1 font-medium italic">{erros.nome}</p>}
              </div>

              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 ml-1">
                  <AcademicCapIcon className="w-4 h-4 text-blue-600" /> Apelido na Grade (Opcional)
                </label>
                <input
                  name="apelido"
                  placeholder="Ex: MARIA, MAT_1"
                  value={form.apelido || ""}
                  onChange={handleChange}
                  className="w-full px-3 border h-11 rounded-xl shadow-sm border-gray-200 focus:ring-2 focus:ring-blue-500 transition-all outline-none bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-700 ml-1">
                  <HashtagIcon className="w-4 h-4 text-blue-600" /> CPF <span className="text-xs font-normal text-gray-400">(Opcional)</span>
                </label>
                <input
                  name="cpf"
                  placeholder="Deixe vazio p/ vaga ou teste"
                  value={form.cpf || ""}
                  onChange={handleChange}
                  onBlur={handleCpfBlur}
                  className="w-full px-3 border h-11 rounded-xl shadow-sm border-gray-200 focus:ring-2 focus:ring-blue-500 transition-all outline-none bg-white"
                />
                {verificandoCpf && <p className="text-blue-500 text-[11px] ml-1">Verificando CPF...</p>}
                {erros.cpf && <p className="text-red-500 text-xs mt-1 ml-1 font-medium italic">{erros.cpf}</p>}
              </div>
            </div>

            {/* CARGA HORÁRIA DE CADASTRO & VÍNCULOS (100% coerente entre Cadastro e Vínculos) */}
            {isEditMode && vinculosAtivosAno.length > 0 ? (
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Carga Horária do Cadastro & Vínculos {anoLetivo ? `(${anoLetivo})` : ""}
                  </span>
                  {onEditarVinculos && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEditarVinculos(professor);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-extrabold transition-all cursor-pointer"
                    >
                      <PencilSquareIcon className="w-3.5 h-3.5" />
                      Editar Vínculo(s)
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 ml-1">
                      <AcademicCapIcon className="w-3.5 h-3.5 text-blue-600" /> Carga de Cadastro (Aulas Semanais)
                    </label>
                    <CleanIntInput
                      name="aulas"
                      min={0}
                      max={60}
                      fallback={0}
                      value={form.aulas}
                      onChangeValue={(num) => setForm((p) => ({ ...p, aulas: num }))}
                      className={`w-full px-3 border outline-none h-10 rounded-xl shadow-sm focus:ring-2 transition-all font-bold text-center bg-white ${
                        infoCargaInicial && Number(form.aulas) < infoCargaInicial.carga_total
                          ? "border-amber-400 text-amber-800 focus:ring-amber-500"
                          : "border-gray-200 text-blue-700 focus:ring-blue-500"
                      }`}
                    />
                    {erros.aulas && (
                      <p className="text-red-500 text-xs mt-1 ml-1 font-medium italic">{erros.aulas}</p>
                    )}
                  </div>

                  <div className="md:col-span-2 p-3 rounded-xl bg-white border border-slate-200/90 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600">
                        Vínculos ativos do docente:
                      </span>
                      <span className="text-xs font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                        Soma vinculada = {infoCargaInicial?.carga_total ?? 0}h
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {vinculosAtivosAno.map((v, idx) => (
                        <span
                          key={v.id ?? idx}
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-100"
                        >
                          <span className="uppercase">{norm(v.turno)}</span>
                          <span>·</span>
                          <span className="truncate max-w-[160px]">
                            {(v.disciplina_nome || "—").toUpperCase()}
                          </span>
                          <span className="font-extrabold text-blue-600">
                            · {Number(v.aulas) || 0}h
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {infoCargaInicial && Number(form.aulas) < infoCargaInicial.carga_total && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-3 flex-wrap">
                    <p className="text-xs font-semibold text-amber-900">
                      ⚠️ A carga de cadastro (<strong>{Number(form.aulas) || 0}h</strong>) está menor que a soma atual dos vínculos (<strong>{infoCargaInicial.carga_total}h</strong>).
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, aulas: infoCargaInicial.carga_total }))
                      }
                      className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold transition-all cursor-pointer"
                    >
                      Igualar cadastro a {infoCargaInicial.carga_total}h
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    {isEditMode
                      ? "Carga Horária do Cadastro & Vínculo Inicial (Opcional)"
                      : "Carga Horária do Cadastro & Vínculo Inicial Rápido"}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Você também pode distribuir múltiplos vínculos depois em <strong>+ Vínculo</strong>
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 ml-1">
                      <AcademicCapIcon className="w-3.5 h-3.5 text-blue-600" /> Carga de Cadastro (Aulas Semanais)
                    </label>
                    <CleanIntInput
                      name="aulas"
                      min={0}
                      max={60}
                      fallback={0}
                      value={form.aulas}
                      onChangeValue={(num) => setForm((p) => ({ ...p, aulas: num }))}
                      className="w-full px-3 border outline-none h-10 rounded-xl shadow-sm border-gray-200 focus:ring-2 focus:ring-blue-500 transition-all font-bold text-center text-blue-700 bg-white"
                    />
                    {erros.aulas && <p className="text-red-500 text-xs mt-1 ml-1 font-medium italic">{erros.aulas}</p>}
                  </div>
                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 ml-1">
                      <ClockIcon className="w-3.5 h-3.5 text-blue-600" /> Turno (Opcional)
                    </label>
                    <select name="turno" value={form.turno || ""} onChange={handleChange}
                      className="w-full h-10 border border-gray-200 rounded-xl bg-white shadow-sm focus:ring-2 focus:ring-blue-500 focus:outline-none px-3 transition-all text-sm font-medium text-gray-700">
                      <option value="">Selecione...</option>
                      {turnoOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 ml-1">
                      <BookOpenIcon className="w-3.5 h-3.5 text-blue-600" /> Disciplina (Opcional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setDiscModalOpen(true)}
                      className="w-full h-10 border border-gray-200 rounded-xl bg-white shadow-sm px-3 flex items-center gap-2 transition-all outline-none focus:ring-2 focus:ring-blue-500 hover:border-blue-400 group"
                    >
                      {selectedDisc ? (
                        <span className="font-bold text-gray-800 text-xs truncate flex-1 text-left">
                          {(selectedDisc.disciplina ?? selectedDisc.nome ?? "—").toUpperCase()}
                        </span>
                      ) : (
                        <span className="text-gray-400 text-xs flex-1 text-left">Selecione...</span>
                      )}
                      <ChevronRightIcon className="w-4 h-4 text-gray-300 flex-shrink-0 group-hover:text-blue-400" />
                    </button>
                  </div>
                </div>
              </div>
            )}

              </>
            )}

            {/* RODAPÉ */}
            <div className="pt-6 border-t border-gray-200 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="w-full sm:w-auto">
                {isEditMode && form.status === "inativo" && (
                  <Button type="button" onClick={handleAtivar} disabled={enviando}
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5">
                    <AcademicCapIcon className="w-5 h-5 text-white" />
                    REATIVAR DOCENTE
                  </Button>
                )}
              </div>
              <div className="flex gap-3 w-full sm:w-auto justify-end">
                <Button type="button" onClick={onClose}
                  className="px-6 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-600 font-bold hover:bg-gray-50 transition-all">
                  CANCELAR
                </Button>
                <Button type="submit" disabled={enviando}
                  className="px-8 py-2.5 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-lg shadow-blue-500/40 transition-all hover:-translate-y-0.5">
                  {enviando ? "SALVANDO..." : "SALVAR"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Modal de seleção de disciplina */}
      <DisciplinaModal
        open={discModalOpen}
        disciplinas={disciplinas}
        selectedId={form.disciplina_id}
        onSelect={d => {
          setForm(prev => ({ ...prev, disciplina_id: d.id }));
          setErros(prev => ({ ...prev, disciplina_id: undefined }));
        }}
        onClose={() => setDiscModalOpen(false)}
      />

      {/* Modal Prêmium de Coerência ao Editar Carga de Cadastro */}
      <ModalCoerenciaCargaCadastro
        open={Boolean(conflitoCadastroModal)}
        conflito={conflitoCadastroModal}
        professorNome={form.nome || professor?.nome}
        anoLetivo={anoLetivo}
        enviando={enviando}
        onFechar={() => setConflitoCadastroModal(null)}
        onAjustarVinculoUnicoESalvar={async () => {
          await persistirCadastro({ ...form, ajustar_vinculo_unico: true });
        }}
        onIrEditarVinculos={
          onEditarVinculos
            ? () => {
                setConflitoCadastroModal(null);
                onClose();
                onEditarVinculos(professor);
              }
            : null
        }
        onIgualarCadastroAosVinculos={async () => {
          const cargaAlinhada = Number(conflitoCadastroModal?.carga_vinculos_atual) || 0;
          setForm((prev) => ({ ...prev, aulas: cargaAlinhada }));
          await persistirCadastro({ ...form, aulas: cargaAlinhada });
        }}
      />
    </>
  );
}
