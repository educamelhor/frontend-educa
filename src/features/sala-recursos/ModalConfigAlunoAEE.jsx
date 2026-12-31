// src/features/sala-recursos/ModalConfigAlunoAEE.jsx
import React, { useState, useEffect } from "react";
import api from "../../services/api";
import {
  XMarkIcon,
  CheckCircleIcon,
  Cog6ToothIcon,
  InformationCircleIcon,
  ShieldCheckIcon,
  DevicePhoneMobileIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import {
  ENQUADRAMENTOS_LEGAIS,
  SUBCATEGORIAS_SUGERIDAS,
  OPCOES_TEMPO_ADICIONAL_PCT,
  OPCOES_RECURSOS_PROVA,
  FINALIDADES_LEI_15100_SUGESTOES,
  parseRecursosProvaArray,
} from "./aeeLegalHelpers";

const TIPOS_ATENDIMENTO = [
  "Sala de Recursos Multifuncionais Tipo I (SRM I)",
  "Sala de Recursos Multifuncionais Tipo II (SRM II - Altas Habilidades)",
  "Sala de Recursos de Deficiência Visual (SRM-DV)",
  "Sala de Recursos de Surdez / Bilíngue",
  "Acompanhamento Pedagógico Especializado (Lei nº 14.254/2021 — TDAH/Dislexia)",
  "Estudo de Caso Pedagógico em Sala Comum + AEE",
  "Itinerância",
  "Atendimento Domiciliar / Hospitalar",
];

const TURNOS_AEE = ["Contraturno", "Matutino", "Vespertino", "Noturno", "Integral"];

export default function ModalConfigAlunoAEE({
  isOpen,
  onClose,
  aluno,
  anoLetivo = new Date().getFullYear(),
  onSuccess,
}) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const [form, setForm] = useState({
    ano_letivo: anoLetivo,
    enquadramento_legal: "ESTUDO_CASO_EM_AVALIACAO",
    subcategoria_transtorno: "",
    tipo_atendimento: "Sala de Recursos Multifuncionais Tipo I (SRM I)",
    turno_atendimento: "Contraturno",
    dias_semana: "Segunda e Quarta",
    horario_atendimento: "14:00 - 15:30",
    status: "ativo",
    professor_aee: "",
    necessidades_especificas: "",
    tempo_adicional_prova_pct: 0,
    tempo_adicional_prova_minutos: "",
    recursos_prova: [],
    autoriza_dispositivo_assistivo_lei_15100: 0,
    finalidade_dispositivo_lei_15100: "",
    atendimento_diferencial: 1,
  });

  useEffect(() => {
    if (!isOpen || !aluno) return;
    setErro("");
    const recursosIniciais = parseRecursosProvaArray(
      aluno.recursos_prova ?? aluno.recursos_prova_json
    );
    setForm({
      ano_letivo: anoLetivo,
      enquadramento_legal: aluno.enquadramento_legal || "ESTUDO_CASO_EM_AVALIACAO",
      subcategoria_transtorno: aluno.subcategoria_transtorno || "",
      tipo_atendimento:
        aluno.tipo_atendimento || "Sala de Recursos Multifuncionais Tipo I (SRM I)",
      turno_atendimento: aluno.turno_atendimento || "Contraturno",
      dias_semana: aluno.dias_semana || "Segunda e Quarta",
      horario_atendimento: aluno.horario_atendimento || "14:00 - 15:30",
      status: aluno.status_aee || aluno.status || "ativo",
      professor_aee: aluno.professor_aee || "",
      necessidades_especificas: aluno.necessidades_especificas || "",
      tempo_adicional_prova_pct: Number(aluno.tempo_adicional_prova_pct || 0),
      tempo_adicional_prova_minutos:
        aluno.tempo_adicional_prova_minutos != null
          ? String(aluno.tempo_adicional_prova_minutos)
          : "",
      recursos_prova: recursosIniciais,
      autoriza_dispositivo_assistivo_lei_15100:
        Number(aluno.autoriza_dispositivo_assistivo_lei_15100) === 1 ||
        aluno.autoriza_dispositivo_assistivo_lei_15100 === true
          ? 1
          : 0,
      finalidade_dispositivo_lei_15100: aluno.finalidade_dispositivo_lei_15100 || "",
      atendimento_diferencial: 1,
    });
  }, [isOpen, aluno, anoLetivo]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? (checked ? 1 : 0) : value,
    }));
  };

  const handleToggleRecursoProva = (recursoId) => {
    setForm((prev) => {
      const existe = prev.recursos_prova.includes(recursoId);
      const next = existe
        ? prev.recursos_prova.filter((id) => id !== recursoId)
        : [...prev.recursos_prova, recursoId];
      return { ...prev, recursos_prova: next };
    });
  };

  const handleSalvar = async () => {
    if (!aluno?.id) return;
    setSalvando(true);
    setErro("");

    try {
      const payload = {
        ...form,
        tempo_adicional_prova_pct: Number(form.tempo_adicional_prova_pct || 0),
        tempo_adicional_prova_minutos:
          form.tempo_adicional_prova_minutos !== ""
            ? Number(form.tempo_adicional_prova_minutos)
            : null,
        autoriza_dispositivo_assistivo_lei_15100: Number(
          form.autoriza_dispositivo_assistivo_lei_15100
        )
          ? 1
          : 0,
      };
      await api.put(`/api/sala-recursos/alunos/${aluno.id}/config`, payload);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error("Erro ao salvar configuração AEE:", err);
      setErro(err.response?.data?.message || "Erro ao salvar configuração.");
    } finally {
      setSalvando(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Top Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Cog6ToothIcon className="w-6 h-6 text-blue-200" />
            </div>
            <div>
              <h3 className="text-lg font-bold">
                Enquadramento Legal, Provas Adaptadas & Atendimento AEE
              </h3>
              <p className="text-xs text-blue-200">
                {aluno?.estudante} • Matrícula/Código: {aluno?.codigo || "—"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <XMarkIcon className="w-6 h-6" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5 max-h-[76vh] overflow-y-auto">
          {erro && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex items-center gap-2">
              <InformationCircleIcon className="w-5 h-5 flex-shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          {/* Aviso Legal PNEEI */}
          <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-950 flex items-start gap-2.5">
            <ShieldCheckIcon className="w-5 h-5 text-sky-700 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">
                Conformidade Nova PNEEI (Decreto nº 12.686/2025, Portaria MEC nº 421/2026 e NT 04/2014):
              </span>{" "}
              O suporte pedagógico, o PDI e as adequações curriculares decorrem do{" "}
              <strong>Estudo de Caso</strong> e{" "}
              <strong>não exigem laudo médico clínico fechado (CID)</strong> para ativação.
            </div>
          </div>

          {/* 1. Enquadramento Legal (Censo LBI vs Lei 14.254 vs Estudo de Caso) */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-800">
              1. Enquadramento Pedagógico-Legal (Educacenso / Lei nº 14.254/2021)
            </label>

            <div className="grid grid-cols-1 gap-2.5">
              {Object.values(ENQUADRAMENTOS_LEGAIS).map((opt) => {
                const selecionado = form.enquadramento_legal === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                      selecionado
                        ? "bg-blue-50 border-blue-600 ring-2 ring-blue-500/20"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="enquadramento_legal"
                      value={opt.value}
                      checked={selecionado}
                      onChange={handleChange}
                      className="mt-1 text-blue-600 focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                        {opt.descricao}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Condição / Especificidade Pedagógica (TDAH, Dislexia, TEA, Altas Habilidades, etc.)
              </label>
              <input
                type="text"
                name="subcategoria_transtorno"
                value={form.subcategoria_transtorno}
                onChange={handleChange}
                placeholder="Ex.: TDAH + Dislexia, TEA Nível 1, Em Estudo de Caso..."
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-blue-600"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {SUBCATEGORIAS_SUGERIDAS.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, subcategoria_transtorno: sub }))
                    }
                    className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-white hover:bg-blue-100 text-slate-700 hover:text-blue-900 border border-slate-200 transition-colors"
                  >
                    + {sub}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. Adaptações Avaliativas e Tempo Adicional de Prova (Lei 14.254/21 & LBI) */}
          <div className="p-4 bg-indigo-50/40 rounded-xl border border-indigo-200/80 space-y-3">
            <div className="flex items-center gap-2">
              <ClockIcon className="w-4 h-4 text-indigo-700" />
              <label className="text-xs font-black uppercase tracking-wider text-indigo-950">
                2. Adaptações em Avaliações e Tempo Adicional de Prova
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Percentual de Tempo Adicional (%)
                </label>
                <select
                  name="tempo_adicional_prova_pct"
                  value={form.tempo_adicional_prova_pct}
                  onChange={handleChange}
                  className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-indigo-600 font-semibold"
                >
                  {OPCOES_TEMPO_ADICIONAL_PCT.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tempo Extra (Minutos - Opc.)
                </label>
                <input
                  type="number"
                  min="0"
                  max="300"
                  name="tempo_adicional_prova_minutos"
                  value={form.tempo_adicional_prova_minutos}
                  onChange={handleChange}
                  placeholder="Ex: 30 ou 60"
                  className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 mb-1.5">
                Recursos Garantidos em Provas / Avaliações (Visível aos Professores):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OPCOES_RECURSOS_PROVA.map((rec) => {
                  const ativo = form.recursos_prova.includes(rec.id);
                  return (
                    <label
                      key={rec.id}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer flex items-center gap-2 transition-colors ${
                        ativo
                          ? "bg-indigo-100 border-indigo-400 text-indigo-950"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={ativo}
                        onChange={() => handleToggleRecursoProva(rec.id)}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>{rec.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Exceção Legal Lei nº 15.100/2025 (Tecnologia Assistiva / Monitoramento de Saúde) */}
          <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  name="autoriza_dispositivo_assistivo_lei_15100"
                  checked={Number(form.autoriza_dispositivo_assistivo_lei_15100) === 1}
                  onChange={handleChange}
                  className="mt-1 w-4 h-4 text-emerald-700 rounded focus:ring-emerald-600"
                />
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                    <DevicePhoneMobileIcon className="w-4 h-4 text-emerald-700" />
                    3. Autorizar Porte/Uso de Dispositivo Eletrônico (Lei nº 15.100/2025, Art. 3º, II e III)
                  </span>
                  <p className="text-[11px] text-emerald-800 mt-0.5 leading-snug">
                    Ativa a proteção legal para acessibilidade, comunicação alternativa (CAA) ou monitoramento de saúde. Sinaliza automaticamente em modo{" "}
                    <strong>somente leitura (sem expor CID clínico)</strong> para o{" "}
                    <strong>Perfil Professor</strong> e o <strong>Módulo Disciplinar</strong>.
                  </p>
                </div>
              </label>
            </div>

            {Number(form.autoriza_dispositivo_assistivo_lei_15100) === 1 && (
              <div className="pt-2 border-t border-emerald-200/80 space-y-2">
                <label className="block text-xs font-bold text-emerald-950">
                  Finalidade Pedagógica / Saúde Autorizada (Exibida sem dados clínicos sigilosos):
                </label>
                <input
                  type="text"
                  name="finalidade_dispositivo_lei_15100"
                  value={form.finalidade_dispositivo_lei_15100}
                  onChange={handleChange}
                  placeholder="Ex.: Comunicação Alternativa (CAA) ou monitoramento contínuo de glicemia..."
                  className="w-full text-sm border border-emerald-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-emerald-600"
                />
                <div className="flex flex-wrap gap-1.5">
                  {FINALIDADES_LEI_15100_SUGESTOES.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          finalidade_dispositivo_lei_15100: sug,
                        }))
                      }
                      className="px-2 py-0.5 text-[10px] font-semibold rounded bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-200 transition-colors text-left"
                    >
                      + {sug}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 4. Operacionalização do Atendimento AEE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Modalidade / Sala de Atendimento
              </label>
              <select
                name="tipo_atendimento"
                value={form.tipo_atendimento}
                onChange={handleChange}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-blue-600"
              >
                {TIPOS_ATENDIMENTO.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Turno do Atendimento
              </label>
              <select
                name="turno_atendimento"
                value={form.turno_atendimento}
                onChange={handleChange}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-blue-600"
              >
                {TURNOS_AEE.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Status no Acompanhamento
              </label>
              <select
                name="status"
                value={form.status}
                onChange={handleChange}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:ring-2 focus:ring-blue-600"
              >
                <option value="ativo">Ativo (Em Atendimento)</option>
                <option value="em_avaliacao">Em Estudo de Caso / Avaliação Pedagógica</option>
                <option value="desligado">Desligado / Concluído</option>
                <option value="transferido">Transferido</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Dias de Atendimento na Semana
              </label>
              <input
                type="text"
                name="dias_semana"
                value={form.dias_semana}
                onChange={handleChange}
                placeholder="Ex: Segunda e Quarta"
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Horário do Atendimento
              </label>
              <input
                type="text"
                name="horario_atendimento"
                value={form.horario_atendimento}
                onChange={handleChange}
                placeholder="Ex: 14:00 às 15:30"
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Professor(a) Especialista / Responsável pelo Acompanhamento
              </label>
              <input
                type="text"
                name="professor_aee"
                value={form.professor_aee}
                onChange={handleChange}
                placeholder="Nome do docente especialista ou psicopedagogo institucional"
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Necessidades Específicas / Apoios (Mobilidade, Mediação Escolar, etc.)
              </label>
              <textarea
                name="necessidades_especificas"
                value={form.necessidades_especificas}
                onChange={handleChange}
                rows={2}
                placeholder="Ex.: Necessita de apoio para locomoção, uso de cadeira de rodas, carteira nas primeiras fileiras..."
                className="w-full text-sm border border-slate-300 rounded-lg p-3 focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={salvando}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSalvar}
            disabled={salvando}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold shadow-md transition-colors"
          >
            <CheckCircleIcon className="w-4 h-4" />
            {salvando ? "Salvando..." : "Salvar Configuração"}
          </button>
        </div>
      </div>
    </div>
  );
}
