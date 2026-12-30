// src/features/secretaria/turmas/ModalClonarEstruturaAno.jsx
import React, { useState, useEffect } from "react";
import ReactDOM from "react-dom";
import {
  XMarkIcon,
  DocumentDuplicateIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/solid";
import api from "../../../services/api";

function anoLetivoPadrao() {
  const hoje = new Date();
  const mes = hoje.getMonth() + 1;
  return mes <= 1 ? hoje.getFullYear() - 1 : hoje.getFullYear();
}

export default function ModalClonarEstruturaAno({
  open,
  onClose,
  anoSelecionado,
  anosDisponiveis = [],
  onSuccess,
}) {
  const padrao = anoLetivoPadrao();
  const destinoInicial = Number(anoSelecionado) > padrao ? Number(anoSelecionado) : padrao + 1;
  const origemInicial = destinoInicial - 1;

  const [anoOrigem, setAnoOrigem] = useState(origemInicial);
  const [anoDestino, setAnoDestino] = useState(destinoInicial);

  const [opcoes, setOpcoes] = useState({
    clonar_turmas: true,
    clonar_cargas: true,
    clonar_agrupamentos: true,
    clonar_config_grade: true,
    clonar_vinculos_docentes: false,
  });

  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [erro, setErro] = useState("");
  const [resultadoFinal, setResultadoFinal] = useState(null);

  useEffect(() => {
    if (!open) return;
    const dest = Number(anoSelecionado) > padrao ? Number(anoSelecionado) : padrao + 1;
    setAnoDestino(dest);
    setAnoOrigem(dest - 1);
    setResultadoFinal(null);
    setErro("");
  }, [open, anoSelecionado, padrao]);

  useEffect(() => {
    if (!open) return;
    if (Number(anoOrigem) === Number(anoDestino)) {
      setPreview(null);
      setErro("Selecione anos de origem e destino diferentes.");
      return;
    }

    let cancelado = false;
    setLoadingPreview(true);
    setErro("");

    api
      .get("/api/secretaria/virada-ano/preview", {
        params: { ano_origem: anoOrigem, ano_destino: anoDestino },
      })
      .then((res) => {
        if (cancelado) return;
        setPreview(res.data?.resumo || null);
      })
      .catch((err) => {
        if (cancelado) return;
        setErro(
          err?.response?.data?.message ||
            "Não foi possível carregar a prévia estrutural dos anos selecionados."
        );
        setPreview(null);
      })
      .finally(() => {
        if (!cancelado) setLoadingPreview(false);
      });

    return () => {
      cancelado = true;
    };
  }, [open, anoOrigem, anoDestino]);

  if (!open) return null;

  const setAnosSet = new Set([padrao - 1, padrao, padrao + 1, ...(anosDisponiveis || []).map(Number)]);
  const listaAnos = Array.from(setAnosSet)
    .filter((n) => Number.isInteger(n) && n >= 2024 && n <= 2100)
    .sort((a, b) => b - a);

  const toggleOpcao = (key) => {
    setOpcoes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExecutar = async () => {
    if (Number(anoOrigem) === Number(anoDestino)) {
      setErro("O ano de origem e o ano de destino devem ser diferentes.");
      return;
    }
    setExecuting(true);
    setErro("");
    try {
      const { data } = await api.post("/api/secretaria/virada-ano/executar", {
        ano_origem: Number(anoOrigem),
        ano_destino: Number(anoDestino),
        ...opcoes,
      });
      setResultadoFinal(data);
      if (onSuccess) {
        await onSuccess(Number(anoDestino), data);
      }
    } catch (err) {
      setErro(
        err?.response?.data?.message ||
          "Erro ao executar a clonagem estrutural. Nenhuma alteração parcial foi aplicada."
      );
    } finally {
      setExecuting(false);
    }
  };

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm"
      onClick={() => !executing && onClose()}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden border border-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="bg-gradient-to-r from-indigo-800 via-blue-700 to-cyan-700 p-6 flex justify-between items-center text-white">
          <div className="flex items-center gap-3.5">
            <div className="bg-white/20 p-3 rounded-2xl border border-white/20">
              <DocumentDuplicateIcon className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                Clonar Estrutura Acadêmica ({anoOrigem} → {anoDestino})
              </h2>
              <p className="text-blue-100 text-xs mt-0.5">
                Prepara turmas, matrizes de carga horária, agrupamentos e parâmetros de grade sem duplicar registros
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={executing}
            onClick={onClose}
            className="bg-white/10 hover:bg-white/20 p-2 rounded-full transition cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[78vh]">
          {erro && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-800 font-medium">
              <ExclamationTriangleIcon className="w-5 h-5 text-red-500 flex-shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          {resultadoFinal ? (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3">
                <CheckCircleIcon className="w-7 h-7 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-emerald-950">
                    Virada Estrutural {resultadoFinal.ano_origem} → {resultadoFinal.ano_destino} Concluída!
                  </h3>
                  <p className="text-xs text-emerald-800 mt-1">{resultadoFinal.message}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Turmas novas criadas</span>
                  <strong className="text-lg text-slate-900">
                    {resultadoFinal.relatorio?.turmas_criadas ?? 0}
                  </strong>
                  {resultadoFinal.relatorio?.turmas_reaproveitadas > 0 && (
                    <span className="text-[11px] text-slate-500 block">
                      +{resultadoFinal.relatorio.turmas_reaproveitadas} já existentes mantidas
                    </span>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Cargas horárias copiadas</span>
                  <strong className="text-lg text-slate-900">
                    {resultadoFinal.relatorio?.cargas_criadas ?? 0}
                  </strong>
                  {resultadoFinal.relatorio?.cargas_unificadas_de_semestre2 > 0 && (
                    <span className="text-[11px] text-indigo-700 font-semibold block">
                      {resultadoFinal.relatorio.cargas_unificadas_de_semestre2} resgatada(s) do 2º sem.
                    </span>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Agrupamentos / Eletivas</span>
                  <strong className="text-lg text-slate-900">
                    {resultadoFinal.relatorio?.agrupamentos_criados ?? 0}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Vínculos docentes</span>
                  <strong className="text-lg text-slate-900">
                    {resultadoFinal.relatorio?.vinculos_docentes_criados ?? 0}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2">
                  <span className="text-slate-500 block">Parâmetros de Grade & Horários</span>
                  <strong className="text-sm text-slate-900 mt-1 block">
                    {resultadoFinal.relatorio?.config_grade_copiada
                      ? "Configuração da grade clonada"
                      : "Configuração já existente preservada"}{" "}
                    • {resultadoFinal.relatorio?.grade_base_copiados ?? 0} slots de malha temporal
                  </strong>
                </div>
              </div>

              {Array.isArray(resultadoFinal.relatorio?.turmas_convertidas_anual_revisar_carga_semanal) &&
                resultadoFinal.relatorio.turmas_convertidas_anual_revisar_carga_semanal.length > 0 && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-amber-950">
                          Revisão Obrigatória de Carga Semanal ({resultadoFinal.relatorio.turmas_convertidas_anual_revisar_carga_semanal.length} turma(s) Semestral → Anual)
                        </strong>
                        <p className="mt-0.5 text-amber-900 leading-relaxed">
                          Todos os componentes do 1º e 2º semestres foram unificados no regime anual para preservar 100% das áreas da BNCC. Acesse <strong>Secretaria → Cargas Horárias</strong> e ajuste as aulas semanais que estavam dobradas em bloco semestral.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

              {resultadoFinal.relatorio?.validacao_bncc_ensino_medio?.aplicavel &&
                Array.isArray(resultadoFinal.relatorio.validacao_bncc_ensino_medio.pendencias) &&
                resultadoFinal.relatorio.validacao_bncc_ensino_medio.pendencias.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200 text-xs text-indigo-950 space-y-1">
                    <strong className="block">
                      Diagnóstico Curricular Ensino Médio (Lei nº 14.945/2024 — FGB + IFA):
                    </strong>
                    <ul className="list-disc pl-4 space-y-0.5 text-indigo-900">
                      {resultadoFinal.relatorio.validacao_bncc_ensino_medio.pendencias.map((pend, idx) => (
                        <li key={idx}>{pend}</li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          ) : (
            <>
              {/* Seleção Origem -> Destino */}
              <div className="flex flex-wrap items-center justify-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Ano Base (Origem)
                  </label>
                  <select
                    value={anoOrigem}
                    onChange={(e) => setAnoOrigem(Number(e.target.value))}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800 text-sm"
                  >
                    {listaAnos.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-4 text-indigo-600">
                  <ArrowRightIcon className="w-6 h-6" />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-indigo-600 mb-1">
                    Novo Ano Letivo (Destino)
                  </label>
                  <select
                    value={anoDestino}
                    onChange={(e) => setAnoDestino(Number(e.target.value))}
                    className="px-4 py-2 rounded-xl border-2 border-indigo-500 bg-indigo-50/40 font-extrabold text-indigo-950 text-sm"
                  >
                    {listaAnos.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Opções modulares com contadores reais do banco */}
              {loadingPreview ? (
                <div className="py-8 text-center text-sm text-slate-500 font-medium">
                  Analisando estrutura de {anoOrigem} e {anoDestino}...
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 hover:bg-slate-50/80 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={opcoes.clonar_turmas}
                      onChange={() => toggleOpcao("clonar_turmas")}
                      className="mt-1 w-4 h-4 accent-indigo-600"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          1. Turmas Regulares (Séries, Turnos e Regimes)
                        </span>
                        {preview?.turmas && (
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                            +{preview.turmas.novos_a_criar} novas
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        {preview?.turmas
                          ? `${preview.turmas.origem_total} turma(s) em ${anoOrigem} (${preview.turmas.ja_existentes_no_destino} já existentes em ${anoDestino} serão preservadas sem duplicar).`
                          : "Copia a estrutura de turmas regulares para o novo ano letivo."}
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 hover:bg-slate-50/80 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={opcoes.clonar_cargas}
                      onChange={() => toggleOpcao("clonar_cargas")}
                      className="mt-1 w-4 h-4 accent-indigo-600"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          2. Matrizes de Cargas Horárias por Turma
                        </span>
                        {preview?.cargas_horarias && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                            {preview.cargas_horarias.origem_total} vínculos de carga
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        Replica automaticamente todas as disciplinas e quantidades semanais de aulas de cada turma ({anoOrigem} → {anoDestino}).
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 hover:bg-slate-50/80 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={opcoes.clonar_agrupamentos}
                      onChange={() => toggleOpcao("clonar_agrupamentos")}
                      className="mt-1 w-4 h-4 accent-indigo-600"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          3. Turmas de Agrupamento (Itinerários / Eletivas / Projetos)
                        </span>
                        {preview?.agrupamentos && (
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 font-bold border border-purple-200">
                            +{preview.agrupamentos.novos_a_criar} agrupamentos
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        Copia os agrupamentos ativos e seus componentes curriculares (sem copiar alunos do ano anterior).
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 hover:bg-slate-50/80 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={opcoes.clonar_config_grade}
                      onChange={() => toggleOpcao("clonar_config_grade")}
                      className="mt-1 w-4 h-4 accent-indigo-600"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          4. Configuração de Turnos, Períodos e Malha de Horários
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-700 font-bold border border-cyan-200">
                          Recomendado
                        </span>
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        Copia a estrutura de aulas/dia, recreios, horários de início/fim e remapeia blocos simultâneos para {anoDestino}.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-amber-200 bg-amber-50/40 hover:bg-amber-50/70 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={opcoes.clonar_vinculos_docentes}
                      onChange={() => toggleOpcao("clonar_vinculos_docentes")}
                      className="mt-1 w-4 h-4 accent-amber-600"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          5. Vínculos de Carga de Professores Ativos (Opcional)
                        </span>
                        {preview?.vinculos_docentes && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300">
                            +{preview.vinculos_docentes.novos_a_criar} vínculos ({preview.vinculos_docentes.professores_ativos_origem} profs)
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mt-0.5">
                        Marque se o quadro docente de {anoDestino} permanecerá majoritariamente o mesmo. Deixe desmarcado se preferir lançar novos vínculos na escolha de turmas de {anoDestino}.
                      </p>
                    </div>
                  </label>
                </div>
              )}

              {Array.isArray(preview?.turmas_convertidas_anual_revisar_carga_semanal) &&
                preview.turmas_convertidas_anual_revisar_carga_semanal.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
                    <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <strong className="block">
                        Conversão Automática Semestral → Anual ({preview.turmas_convertidas_anual_revisar_carga_semanal.length} turma(s) de Ensino Médio Regular)
                      </strong>
                      <p className="mt-0.5 text-amber-900 leading-relaxed">
                        Conforme política vigente para {anoDestino}, as disciplinas do 1º e 2º semestres serão consolidadas em matriz anual única (EJA permanece semestral). Após clonar, revise em <strong>Cargas Horárias</strong> as aulas semanais que estavam dobradas em bloco.
                      </p>
                    </div>
                  </div>
                )}

              <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs text-blue-900 leading-relaxed">
                <strong>Blindagem Multi-Ano:</strong> Alunos, matrículas, planos de avaliação, diários, notas e a grade horária publicada de <strong>{anoOrigem}</strong> permanecem 100% intocados. Você pode rodar este assistente quantas vezes precisar sem gerar duplicidades.
              </div>
            </>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          {resultadoFinal ? (
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm cursor-pointer"
            >
              Concluir e Abrir Turmas {resultadoFinal.ano_destino}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={executing}
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  executing ||
                  loadingPreview ||
                  Number(anoOrigem) === Number(anoDestino) ||
                  (!opcoes.clonar_turmas &&
                    !opcoes.clonar_cargas &&
                    !opcoes.clonar_agrupamentos &&
                    !opcoes.clonar_config_grade &&
                    !opcoes.clonar_vinculos_docentes)
                }
                onClick={handleExecutar}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold text-sm shadow-md disabled:opacity-50 cursor-pointer flex items-center gap-2"
              >
                {executing ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Clonando estrutura...</span>
                  </>
                ) : (
                  <span>Executar Clonagem {anoOrigem} → {anoDestino}</span>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
