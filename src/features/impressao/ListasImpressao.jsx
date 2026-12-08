// src/features/impressao/ListasImpressao.jsx
// ============================================================================
// Módulo LISTAS — Geração de listas imprimíveis para coordenação/direção.
// PDF gerado no servidor (PDFKit) — idêntico ao Relatório Disciplinar.
// ============================================================================

import React, { useState, useEffect, useMemo } from "react";
import api from "../../services/api";
import {
  ClipboardDocumentListIcon,
  PrinterIcon,
  UserGroupIcon,
  AcademicCapIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  DocumentDuplicateIcon,
  ChartBarIcon,
  ExclamationTriangleIcon,
  TrophyIcon,
  IdentificationIcon,
} from "@heroicons/react/24/outline";

// ─── Ano letivo atual ───
const ANO_LETIVO = String(new Date().getFullYear());

// ─── Fallback de bimestre atual pelo calendário letivo ───
function bimestreCalendarioPadrao() {
  const m = new Date().getMonth() + 1;
  if (m === 4 || m === 5) return "1º Bimestre";
  if (m === 6 || m === 7 || m === 8) return "2º Bimestre";
  if (m === 9 || m === 10) return "3º Bimestre";
  if (m === 11 || m === 12) return "4º Bimestre";
  return "1º Bimestre";
}

// ─── Normaliza texto para comparação ───
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

function extrairChaveSerieUI(serieOuNome) {
  const txt = norm(serieOuNome).replace(/[º°ª]/g, " ");
  const mSerie = txt.match(/\b([1-3])\s*serie\b/);
  if (mSerie) return `${mSerie[1]}_serie`;
  const mAno = txt.match(/\b([1-9])\s*ano\b/);
  if (mAno) return `${mAno[1]}_ano`;
  return txt.replace(/\s+/g, "_");
}

function ordemSerieUI(chave) {
  const mAno = String(chave || "").match(/^([1-9])_ano$/);
  if (mAno) return Number(mAno[1]);
  const mSerie = String(chave || "").match(/^([1-3])_serie$/);
  if (mSerie) return 10 + Number(mSerie[1]);
  return 99;
}

// ─── Tipos de lista ───
const TIPOS_LISTA = [
  {
    id: "chamada",
    nome: "Lista de Chamada",
    desc: "Frequência diária com campos para marcar presença/falta",
    icon: ClipboardDocumentListIcon,
    color: "from-blue-500 to-blue-700",
  },
  {
    id: "assinatura_prova",
    nome: "Assinatura — Prova",
    desc: "Folha de assinatura para dia de aplicação de provas/avaliações",
    icon: DocumentTextIcon,
    color: "from-indigo-500 to-indigo-700",
  },
  {
    id: "assinatura_geral",
    nome: "Assinatura — Geral",
    desc: "Folha de assinatura para reuniões, eventos ou entregas de material",
    icon: UserGroupIcon,
    color: "from-violet-500 to-violet-700",
  },
  {
    id: "branco",
    nome: "Lista em Branco",
    desc: "Linhas vazias numeradas para preenchimento manual",
    icon: AcademicCapIcon,
    color: "from-gray-500 to-gray-700",
  },
  {
    id: "notas",
    nome: "Lista de Notas",
    desc: "Notas corrigidas automaticamente pelos gabaritos digitalizados",
    icon: ChartBarIcon,
    color: "from-emerald-500 to-teal-700",
    badge: "NOVO",
  },
  {
    id: "medias",
    nome: "Lista de Médias",
    desc: "Média de todas as disciplinas do bimestre selecionado (Ano letivo atual)",
    icon: ChartBarIcon,
    color: "from-cyan-500 to-cyan-700",
    badge: "NOVO",
  },
  {
    id: "notas_faltantes",
    nome: "Lista de Notas Faltantes",
    desc: "Pontos faltantes por disciplina para atingir a média 5,0 (Formato paisagem)",
    icon: ExclamationTriangleIcon,
    color: "from-amber-500 to-rose-600",
    badge: "NOVO",
  },
  {
    id: "ranking",
    nome: "Lista de Ranking",
    desc: "Classificação de estudantes por Turno, Série ou Turma (Bimestre ou Anual)",
    icon: TrophyIcon,
    color: "from-yellow-500 to-amber-600",
    badge: "NOVO",
  },
  {
    id: "professores",
    nome: "Lista de Professores",
    desc: "Relação nominal do corpo docente por turno, vínculo (efetivo/contrato) e assinatura",
    icon: IdentificationIcon,
    color: "from-sky-600 to-indigo-800",
    badge: "NOVO",
  },
];

export default function ListasImpressao() {
  // ─── Estado ───
  const [turmas, setTurmas] = useState([]);
  const [loadingTurmas, setLoadingTurmas] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [gerandoTurno, setGerandoTurno] = useState(false);

  const [turnoSelecionado, setTurnoSelecionado] = useState(null);
  const [serieSelecionada, setSerieSelecionada] = useState(null);
  const [turmaSelecionada, setTurmaSelecionada] = useState(null);
  const [tipoLista, setTipoLista] = useState(null);
  const [bimestrePadrao, setBimestrePadrao] = useState(bimestreCalendarioPadrao);
  const [bimestreSelecionado, setBimestreSelecionado] = useState(null);
  const [bimestreAlteradoManual, setBimestreAlteradoManual] = useState(false);

  // Extras
  const [tituloPersonalizado, setTituloPersonalizado] = useState("");
  const [dataAplicacao, setDataAplicacao] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [qtdLinhasBranco, setQtdLinhasBranco] = useState(30);

  // ─── Lista de Notas: avaliação + turma ───
  const [avaliacoesNotas, setAvaliacoesNotas] = useState([]);
  const [loadingAvaliacoesNotas, setLoadingAvaliacoesNotas] = useState(false);
  const [avaliacaoSelecionada, setAvaliacaoSelecionada] = useState(null);
  const [turmasNotasDisponiveis, setTurmasNotasDisponiveis] = useState([]);
  const [loadingTurmasNotas, setLoadingTurmasNotas] = useState(false);
  const [turmaNota, setTurmaNota] = useState(null);
  const [gerandoNotas, setGerandoNotas] = useState(false);

  // ─── Lista de Professores: filtros ───
  const [profTurno, setProfTurno] = useState("todos");
  const [profIncluirIntegral, setProfIncluirIntegral] = useState(true);
  const [profVinculo, setProfVinculo] = useState("todos");
  const [profStatus, setProfStatus] = useState("ativos");
  const [profAbrangencia, setProfAbrangencia] = useState("regencia");
  const [profModelo, setProfModelo] = useState("quadro");

  const turnos = ["Matutino", "Vespertino", "Noturno"];
  const bimestres = ["1º Bimestre", "2º Bimestre", "3º Bimestre", "4º Bimestre"];

  // ─── Buscar turmas (filtradas pelo ano letivo atual) ───
  useEffect(() => {
    (async () => {
      setLoadingTurmas(true);
      try {
        const escola_id = localStorage.getItem("escola_id") || 1;
        const { data } = await api.get("/api/turmas", {
          params: { escola_id },
        });
        const turmasAnoAtual = (data || []).filter(
          (t) => String(t.ano) === ANO_LETIVO
        );
        setTurmas(turmasAnoAtual);
      } catch {
        setTurmas([]);
      } finally {
        setLoadingTurmas(false);
      }
    })();
  }, []);

  // ─── Buscar bimestre atual configurado na escola (fallback calendário) ───
  useEffect(() => {
    api
      .get("/api/listas-impressao/bimestre-atual", { params: { ano: ANO_LETIVO } })
      .then((r) => {
        if (r.data?.label) {
          setBimestrePadrao(r.data.label);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (
      (tipoLista?.id === "notas_faltantes" || tipoLista?.id === "ranking") &&
      !bimestreAlteradoManual
    ) {
      setBimestreSelecionado(bimestrePadrao);
    }
  }, [bimestrePadrao, tipoLista, bimestreAlteradoManual]);

  // ─── Buscar avaliações com notas (quando tipo = notas) ───
  useEffect(() => {
    if (tipoLista?.id !== "notas") return;
    setLoadingAvaliacoesNotas(true);
    api.get("/api/listas-impressao/notas/avaliacoes")
      .then(r => setAvaliacoesNotas(r.data || []))
      .catch(() => setAvaliacoesNotas([]))
      .finally(() => setLoadingAvaliacoesNotas(false));
  }, [tipoLista]);

  // ─── Buscar turmas de uma avaliação selecionada ───
  useEffect(() => {
    if (!avaliacaoSelecionada) return;
    setLoadingTurmasNotas(true);
    api.get(`/api/listas-impressao/notas/${avaliacaoSelecionada.id}/turmas`)
      .then(r => setTurmasNotasDisponiveis(r.data || []))
      .catch(() => setTurmasNotasDisponiveis([]))
      .finally(() => setLoadingTurmasNotas(false));
  }, [avaliacaoSelecionada]);

  // ─── Turmas filtradas por turno ───
  const turmasFiltradas = useMemo(
    () =>
      turmas
        .filter(
          (t) =>
            turnoSelecionado &&
            norm(t.turno) === norm(turnoSelecionado)
        )
        .sort((a, b) => (a.turma || "").localeCompare(b.turma || "", "pt-BR")),
    [turmas, turnoSelecionado]
  );

  // ─── Séries disponíveis no turno selecionado (para Lista de Ranking) ───
  const seriesDoTurno = useMemo(() => {
    if (!turnoSelecionado) return [];
    const map = new Map();
    for (const t of turmasFiltradas) {
      const labelBruto = String(t.serie || t.turma || "").trim().toUpperCase();
      if (!labelBruto) continue;
      const chave = extrairChaveSerieUI(labelBruto);
      if (!map.has(chave)) {
        map.set(chave, {
          chave,
          label: String(t.serie || labelBruto).trim().toUpperCase(),
          qtdTurmas: 0,
        });
      }
      map.get(chave).qtdTurmas += 1;
    }
    return [...map.values()].sort((a, b) => {
      const diff = ordemSerieUI(a.chave) - ordemSerieUI(b.chave);
      if (diff !== 0) return diff;
      return a.label.localeCompare(b.label, "pt-BR");
    });
  }, [turnoSelecionado, turmasFiltradas]);

  // ─── Turmas filtradas pela série selecionada (para Lista de Ranking) ───
  const turmasDaSerieRanking = useMemo(() => {
    if (!serieSelecionada) return turmasFiltradas;
    return turmasFiltradas.filter(
      (t) => extrairChaveSerieUI(t.serie || t.turma) === serieSelecionada.chave
    );
  }, [turmasFiltradas, serieSelecionada]);

  // ═══ GERAR PDF LISTA DE NOTAS ═══
  const handleGerarPDFNotas = async () => {
    if (!avaliacaoSelecionada || !turmaNota) return;
    setGerandoNotas(true);
    try {
      const params = new URLSearchParams();
      if (turmaNota.turma_nome) params.set("turma_nome", turmaNota.turma_nome);
      const turmaId = turmaNota.turma_id || "por-nome";
      const response = await api.get(
        `/api/listas-impressao/notas/${avaliacaoSelecionada.id}/${turmaId}?${params.toString()}`,
        { responseType: "blob" }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error("Erro ao gerar Lista de Notas:", err);
      let detalhe = "Erro ao gerar o PDF de notas. Verifique se os gabaritos foram corrigidos.";
      try {
        if (err?.response?.data instanceof Blob) {
          const txt = await err.response.data.text();
          const parsed = JSON.parse(txt);
          if (parsed?.error) detalhe = parsed.error;
        }
      } catch {
        // mantém mensagem padrão
      }
      alert(detalhe);
    } finally {
      setGerandoNotas(false);
    }
  };

  // ═══ GERAR PDF (turma individual) ═══
  const handleGerarPDF = async () => {
    if (!tipoLista || !turmaSelecionada) return;
    setGerando(true);
    try {
      const params = new URLSearchParams({ tipo: tipoLista.id, data: dataAplicacao });
      if (tituloPersonalizado.trim()) params.set("titulo", tituloPersonalizado.trim());
      if (tipoLista.id === "branco") params.set("linhas", String(qtdLinhasBranco));

      const response = await api.get(
        `/api/listas-impressao/${turmaSelecionada.id}?${params.toString()}`,
        { responseType: "blob" }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error("Erro ao gerar PDF:", err);
      alert("Erro ao gerar o PDF. Verifique a conexão e tente novamente.");
    } finally {
      setGerando(false);
    }
  };

  // ═══ GERAR PDF (Lista de Médias) ═══
  const handleGerarPDFMedias = async () => {
    if (!bimestreSelecionado || !turmaSelecionada) return;
    setGerando(true);
    try {
      const params = new URLSearchParams({ 
        bimestre: bimestreSelecionado, 
        ano: ANO_LETIVO,
        data: dataAplicacao 
      });
      if (tituloPersonalizado.trim()) params.set("titulo", tituloPersonalizado.trim());

      const response = await api.get(
        `/api/listas-impressao/medias/${turmaSelecionada.id}?${params.toString()}`,
        { responseType: "blob" }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error("Erro ao gerar Lista de Médias:", err);
      alert("Erro ao gerar o PDF de médias. Verifique a conexão e tente novamente.");
    } finally {
      setGerando(false);
    }
  };

  // ═══ GERAR PDF (Lista de Notas Faltantes — A4 Paisagem) ═══
  const handleGerarPDFNotasFaltantes = async () => {
    const bimEfetivo = bimestreSelecionado || bimestrePadrao;
    if (!turmaSelecionada || !bimEfetivo) return;
    setGerando(true);
    try {
      const params = new URLSearchParams({
        bimestre: bimEfetivo,
        ano: ANO_LETIVO,
        data: dataAplicacao,
      });
      if (tituloPersonalizado.trim()) params.set("titulo", tituloPersonalizado.trim());

      const response = await api.get(
        `/api/listas-impressao/notas-faltantes/${turmaSelecionada.id}?${params.toString()}`,
        { responseType: "blob", timeout: 120000 }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error("Erro ao gerar Lista de Notas Faltantes:", err);
      let detalhe = "Erro ao gerar o PDF de notas faltantes. Verifique a conexão e tente novamente.";
      try {
        if (err?.response?.data instanceof Blob) {
          const txt = await err.response.data.text();
          const parsed = JSON.parse(txt);
          if (parsed?.error || parsed?.message) detalhe = parsed.error || parsed.message;
        } else if (err?.code === "ECONNABORTED") {
          detalhe = "Tempo limite excedido ao gerar o PDF. Tente novamente.";
        }
      } catch {
        // mantém mensagem padrão
      }
      alert(detalhe);
    } finally {
      setGerando(false);
    }
  };

  // ═══ GERAR PDF (Lista de Ranking — Turno / Série / Turma) ═══
  const handleGerarPDFRanking = async () => {
    const periodoEfetivo = bimestreSelecionado || bimestrePadrao;
    if (!turnoSelecionado || !periodoEfetivo) return;
    setGerando(true);
    try {
      const params = new URLSearchParams({
        turno: turnoSelecionado,
        periodo: periodoEfetivo,
        ano: ANO_LETIVO,
        data: dataAplicacao,
      });
      if (serieSelecionada?.label) params.set("serie", serieSelecionada.label);
      if (turmaSelecionada?.id) params.set("turma_id", String(turmaSelecionada.id));
      if (tituloPersonalizado.trim()) params.set("titulo", tituloPersonalizado.trim());

      let response = null;
      let ultimoErro = null;
      for (let tentativa = 1; tentativa <= 2; tentativa++) {
        try {
          response = await api.get(
            `/api/listas-impressao/ranking?${params.toString()}`,
            { responseType: "blob", timeout: 120000 }
          );
          break;
        } catch (e) {
          ultimoErro = e;
          const st = e?.response?.status;
          // Retenta automaticamente uma vez em oscilação de rede ou 502/503/504 de deploy
          if (tentativa < 2 && (!st || st >= 502)) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          throw e;
        }
      }
      if (!response) throw ultimoErro;

      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error("Erro ao gerar Lista de Ranking:", err);
      let detalhe = "Erro ao gerar o PDF de ranking. Verifique a conexão e tente novamente.";
      try {
        if (err?.response?.data instanceof Blob) {
          const txt = await err.response.data.text();
          const parsed = JSON.parse(txt);
          if (parsed?.error || parsed?.message) {
            detalhe =
              parsed.error === "Turma não encontrada."
                ? "O servidor está finalizando a atualização desta nova rota. Aguarde cerca de 1 minuto e clique novamente."
                : parsed.error || parsed.message;
          }
        } else if (err?.code === "ECONNABORTED") {
          detalhe = "Tempo limite excedido ao gerar o PDF de ranking. Tente novamente.";
        }
      } catch {
        // mantém mensagem padrão
      }
      alert(detalhe);
    } finally {
      setGerando(false);
    }
  };

  // ═══ GERAR PDF (Lista de Professores) ═══
  const handleGerarPDFProfessores = async () => {
    setGerando(true);
    try {
      const params = new URLSearchParams({
        turno: profTurno,
        incluir_integral: profIncluirIntegral ? "1" : "0",
        vinculo: profVinculo,
        status: profStatus,
        abrangencia: profAbrangencia,
        modelo: profModelo,
        data: dataAplicacao,
      });
      if (tituloPersonalizado.trim()) params.set("titulo", tituloPersonalizado.trim());

      let response = null;
      let ultimoErro = null;
      for (let tentativa = 1; tentativa <= 2; tentativa++) {
        try {
          response = await api.get(
            `/api/listas-impressao/professores?${params.toString()}`,
            { responseType: "blob", timeout: 120000 }
          );
          break;
        } catch (e) {
          ultimoErro = e;
          const st = e?.response?.status;
          if (tentativa < 2 && (!st || st >= 502)) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          throw e;
        }
      }
      if (!response) throw ultimoErro;

      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error("Erro ao gerar Lista de Professores:", err);
      let detalhe = "Erro ao gerar o PDF de professores. Verifique a conexão e tente novamente.";
      try {
        if (err?.response?.data instanceof Blob) {
          const txt = await err.response.data.text();
          const parsed = JSON.parse(txt);
          if (parsed?.error || parsed?.message) {
            detalhe =
              parsed.error === "Turma não encontrada."
                ? "O servidor está finalizando a atualização desta nova rota. Aguarde cerca de 1 minuto e clique novamente."
                : parsed.error || parsed.message;
          }
        } else if (err?.code === "ECONNABORTED") {
          detalhe = "Tempo limite excedido ao gerar o PDF de professores. Tente novamente.";
        }
      } catch {
        // mantém mensagem padrão
      }
      alert(detalhe);
    } finally {
      setGerando(false);
    }
  };

  // ═══ GERAR PDF POR TURNO (todas as turmas) ═══
  const handleGerarPDFTurno = async () => {
    if (!tipoLista || !turnoSelecionado) return;
    setGerandoTurno(true);
    try {
      const params = new URLSearchParams({ tipo: tipoLista.id, data: dataAplicacao });
      if (tituloPersonalizado.trim()) params.set("titulo", tituloPersonalizado.trim());
      if (tipoLista.id === "branco") params.set("linhas", String(qtdLinhasBranco));

      const response = await api.get(
        `/api/listas-impressao/por-turno/${encodeURIComponent(turnoSelecionado)}?${params.toString()}`,
        { responseType: "blob", timeout: 120000 }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error("Erro ao gerar PDF por turno:", err);
      alert("Erro ao gerar o PDF por turno. Verifique a conexão e tente novamente.");
    } finally {
      setGerandoTurno(false);
    }
  };

  // ─── Stepper ───
  const isNotas = tipoLista?.id === "notas";
  const isMedias = tipoLista?.id === "medias";
  const isNotasFaltantes = tipoLista?.id === "notas_faltantes";
  const isRanking = tipoLista?.id === "ranking";
  const isProfessores = tipoLista?.id === "professores";
  const bimestreEfetivo = bimestreSelecionado || bimestrePadrao;
  const periodosRanking = [...bimestres, "Acumulado Anual"];

  const step = isNotas
    ? (!tipoLista ? 1 : !avaliacaoSelecionada ? 2 : !turmaNota ? 3 : 4)
    : isMedias
    ? (!tipoLista ? 1 : !bimestreSelecionado ? 2 : !turnoSelecionado ? 3 : !turmaSelecionada ? 4 : 5)
    : isNotasFaltantes
    ? (!tipoLista ? 1 : !turnoSelecionado ? 2 : !turmaSelecionada ? 3 : !bimestreEfetivo ? 4 : 5)
    : isRanking
    ? (!tipoLista ? 1 : !turnoSelecionado ? 2 : !serieSelecionada ? 3 : !turmaSelecionada ? 4 : 5)
    : isProfessores
    ? (!tipoLista ? 1 : 4)
    : (!tipoLista ? 1 : !turnoSelecionado ? 2 : !turmaSelecionada ? 3 : 4);

  const stepLabels = isNotas
    ? [{ n: 1, label: "Tipo" }, { n: 2, label: "Avaliação" }, { n: 3, label: "Turma" }, { n: 4, label: "Gerar PDF" }]
    : isMedias
    ? [{ n: 1, label: "Tipo" }, { n: 2, label: "Bimestre" }, { n: 3, label: "Turno" }, { n: 4, label: "Turma" }, { n: 5, label: "Gerar PDF" }]
    : isNotasFaltantes
    ? [{ n: 1, label: "Tipo" }, { n: 2, label: "Turno" }, { n: 3, label: "Turma" }, { n: 4, label: "Bimestre" }, { n: 5, label: "Gerar PDF" }]
    : isRanking
    ? [{ n: 1, label: "Tipo" }, { n: 2, label: "Turno" }, { n: 3, label: "Série" }, { n: 4, label: "Turma" }, { n: 5, label: "Gerar PDF" }]
    : isProfessores
    ? [{ n: 1, label: "Tipo" }, { n: 2, label: "Turno" }, { n: 3, label: "Vínculo" }, { n: 4, label: "Gerar PDF" }]
    : [{ n: 1, label: "Tipo" }, { n: 2, label: "Turno" }, { n: 3, label: "Turma" }, { n: 4, label: "Gerar PDF" }];

  const stepHint = isNotas
    ? (step === 1 ? "Escolha o tipo de lista" : step === 2 ? "Selecione a avaliação" : step === 3 ? "Selecione a turma" : "Pronto para gerar!")
    : isMedias
    ? (step === 1 ? "Escolha o tipo de lista" : step === 2 ? "Selecione o bimestre" : step === 3 ? "Selecione o turno" : step === 4 ? "Selecione a turma" : "Pronto para gerar!")
    : isNotasFaltantes
    ? (step === 1 ? "Escolha o tipo de lista" : step === 2 ? "Selecione o turno" : step === 3 ? "Selecione a turma" : step === 4 ? "Selecione o bimestre" : "Pronto para gerar!")
    : isRanking
    ? (step === 1 ? "Escolha o tipo de lista" : step === 2 ? "Selecione o turno" : "Pronto para gerar (ou filtre Série/Turma)!")
    : isProfessores
    ? "Ajuste os filtros (Turno, Efetivo/Contrato, Formato) e gere o PDF!"
    : (step === 1 ? "Escolha o tipo de lista" : step === 2 ? "Selecione o turno" : step === 3 ? "Selecione a turma" : "Pronto para gerar!");

  return (
    <div className="max-w-6xl mx-auto">
      {/* ─── HERO HEADER ─── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-700 to-blue-900 px-6 py-8 md:px-10 md:py-10 mb-8 shadow-xl">
        <div className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.4'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
          }}
        />
        <div className="relative flex items-center gap-5">
          <div className="hidden md:flex h-16 w-16 rounded-2xl bg-white/15 backdrop-blur-sm items-center justify-center shadow-lg">
            <PrinterIcon className="h-8 w-8 text-white" />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-extrabold text-white tracking-tight" style={{ fontFamily: "'Montserrat', sans-serif" }}>
              {"\uD83D\uDCCB"} Listas para Impressão
            </h1>
            <p className="mt-1 text-blue-200 text-sm md:text-base">
              Selecione o tipo de lista, turno e turma para gerar o PDF.
            </p>
          </div>
        </div>

        {/* Stepper */}
        <div className="relative mt-6 flex items-center gap-2">
          {stepLabels.map((s, i) => (
            <React.Fragment key={s.n}>
              {i > 0 && (
                <div className={`flex-1 h-0.5 ${step > s.n - 1 ? "bg-green-400" : "bg-white/20"}`} />
              )}
              <div
                className={`flex items-center justify-center h-8 w-8 rounded-full text-xs font-bold transition-all ${
                  step >= s.n
                    ? "bg-green-400 text-green-900 shadow-lg shadow-green-400/30"
                    : "bg-white/15 text-white/60"
                }`}
              >
                {step > s.n ? <CheckCircleIcon className="h-5 w-5" /> : s.n}
              </div>
            </React.Fragment>
          ))}
          <span className="ml-3 text-white/70 text-xs hidden sm:inline">{stepHint}</span>
        </div>
      </div>

      {/* ─── STEP 1: Tipo de Lista ─── */}
      <div className="mb-8">
        <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
          <span className="h-7 w-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-extrabold">1</span>
          Tipo de Lista
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TIPOS_LISTA.map((t) => {
            const Icon = t.icon;
            const sel = tipoLista?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTipoLista(t);
                  setTurmaSelecionada(null);
                  setSerieSelecionada(null);
                  setTurnoSelecionado(null);
                  setAvaliacaoSelecionada(null);
                  setTurmaNota(null);
                  setBimestreAlteradoManual(false);
                  setBimestreSelecionado(
                    t.id === "notas_faltantes" || t.id === "ranking" ? bimestrePadrao : null
                  );
                  if (t.id === "professores") {
                    setProfTurno("todos");
                    setProfIncluirIntegral(true);
                    setProfVinculo("todos");
                    setProfStatus("ativos");
                    setProfAbrangencia("regencia");
                    setProfModelo("quadro");
                  }
                }}
                className={`group relative overflow-hidden rounded-xl border-2 text-left p-4 transition-all duration-200 ${
                  sel
                    ? "border-indigo-500 bg-indigo-50 shadow-lg shadow-indigo-200/50 scale-[1.02]"
                    : "border-gray-200 bg-white hover:border-indigo-300 hover:shadow-md"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`h-10 w-10 rounded-lg bg-gradient-to-br ${t.color} flex items-center justify-center flex-shrink-0 shadow`}>
                    <Icon className="h-5 w-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`font-bold text-sm ${sel ? "text-indigo-800" : "text-gray-900"}`}>
                        {t.nome}
                      </p>
                      {t.badge && (
                        <span className="px-1.5 py-0.5 bg-emerald-500 text-white text-[9px] rounded-full font-bold uppercase tracking-wider">
                          {t.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{t.desc}</p>
                  </div>
                </div>
                {sel && (
                  <div className="absolute top-2 right-2">
                    <CheckCircleIcon className="h-5 w-5 text-indigo-600" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════
          FLUXO ESPECIAL: LISTA DE NOTAS
          ════════════════════════════════════════════════════════ */}
      {tipoLista?.id === "notas" && (
        <div className="animate-fadeIn">
          {/* ─── STEP 2: Selecionar Avaliação ─── */}
          <div className="mb-8">
            <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <span className="h-7 w-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm font-extrabold">2</span>
              Avaliação com Gabaritos Corrigidos
            </h2>

            {loadingAvaliacoesNotas ? (
              <div className="flex items-center gap-3 p-4 text-gray-500">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-emerald-500" />
                Carregando avaliações...
              </div>
            ) : avaliacoesNotas.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-amber-200 bg-amber-50 p-6 text-center">
                <ChartBarIcon className="h-10 w-10 text-amber-300 mx-auto mb-2" />
                <p className="text-amber-800 font-semibold text-sm">Nenhuma avaliação com gabaritos corrigidos encontrada.</p>
                <p className="text-amber-600 text-xs mt-1">Acesse <strong>Impressão {"\u2192"} Gabaritos</strong> para corrigir gabaritos e gerar notas.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {avaliacoesNotas.map((av) => {
                  const sel = avaliacaoSelecionada?.id === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        setAvaliacaoSelecionada(av);
                        setTurmaNota(null);
                      }}
                      className={`group relative rounded-xl border-2 text-left p-4 transition-all duration-200 ${
                        sel
                          ? "border-emerald-500 bg-emerald-50 shadow-lg shadow-emerald-200/50 scale-[1.01]"
                          : "border-gray-200 bg-white hover:border-emerald-300 hover:shadow-md"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className={`font-bold text-sm truncate ${sel ? "text-emerald-800" : "text-gray-900"}`}>
                            {av.titulo}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-1.5">
                            {av.bimestre && (
                              <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full font-semibold">
                                {av.bimestre}
                              </span>
                            )}
                            <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded-full font-semibold">
                              {av.total_turmas} turma{av.total_turmas !== 1 ? "s" : ""}
                            </span>
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs rounded-full font-semibold">
                              {av.total_respostas} aluno{av.total_respostas !== 1 ? "s" : ""} corrigido{av.total_respostas !== 1 ? "s" : ""}
                            </span>
                          </div>
                        </div>
                        {sel && <CheckCircleIcon className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ─── STEP 3: Selecionar Turma (notas) ─── */}
          {avaliacaoSelecionada && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center text-sm font-extrabold">3</span>
                Turma
                <span className="text-xs font-normal text-gray-400 ml-1">({avaliacaoSelecionada.titulo})</span>
              </h2>

              {loadingTurmasNotas ? (
                <div className="flex items-center gap-3 p-4 text-gray-500">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-teal-500" />
                  Carregando turmas...
                </div>
              ) : turmasNotasDisponiveis.length === 0 ? (
                <p className="text-gray-500">Nenhuma turma com notas para esta avaliação.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {turmasNotasDisponiveis.map((t, idx) => {
                    const itemKey = String(t.lote_id ?? `${t.turma_id || "sem_id"}_${t.turma_nome || idx}`);
                    const selKey = turmaNota
                      ? String(turmaNota.lote_id ?? `${turmaNota.turma_id || "sem_id"}_${turmaNota.turma_nome || ""}`)
                      : null;
                    const sel = selKey === itemKey;
                    return (
                      <button
                        key={itemKey}
                        onClick={() => setTurmaNota({ ...t, lote_id: itemKey })}
                        className={`px-4 py-2 rounded-lg font-bold text-sm transition-all ${
                          sel
                            ? "bg-teal-600 text-white shadow-lg shadow-teal-300/40 scale-105"
                            : "bg-gradient-to-b from-teal-100 to-emerald-50 text-teal-900 border border-teal-200 hover:shadow-md hover:scale-105"
                        }`}
                      >
                        {t.turma_nome}
                        <span className={`ml-1.5 text-[10px] font-normal ${sel ? "text-teal-200" : "text-teal-500"}`}>
                          {t.total_alunos_corrigidos} alunos
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 4: Gerar PDF Notas ─── */}
          {avaliacaoSelecionada && turmaNota && (
            <div className="animate-fadeIn">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
                <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <span className="h-6 w-6 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-extrabold">4</span>
                  Gerar Lista de Notas
                </h3>

                <div className="mb-5 p-3 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-lg border border-emerald-100">
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-600">
                    <span><strong className="text-emerald-700">Avaliação:</strong> {avaliacaoSelecionada.titulo}</span>
                    <span><strong className="text-emerald-700">Turma:</strong> {turmaNota.turma_nome}</span>
                    {avaliacaoSelecionada.bimestre && (
                      <span><strong className="text-emerald-700">Bimestre:</strong> {avaliacaoSelecionada.bimestre}</span>
                    )}
                    <span><strong className="text-emerald-700">Alunos corrigidos:</strong> {turmaNota.total_alunos_corrigidos}</span>
                    <span><strong className="text-emerald-700">Nota máxima:</strong> {avaliacaoSelecionada.nota_total}</span>
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    {"\uD83D\uDCCA"} O PDF incluirá cabeçalho institucional premium, tabela com RE, nome do estudante, acertos, nota e situação (aprovado/reprovado), além de estatísticas da turma.
                  </p>
                </div>

                <button
                  onClick={handleGerarPDFNotas}
                  disabled={gerandoNotas}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm shadow-lg hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed text-white"
                  style={{
                    background: gerandoNotas
                      ? "#6b7280"
                      : "linear-gradient(135deg, #10b981, #0d9488)",
                    boxShadow: gerandoNotas ? "none" : "0 4px 14px rgba(16,185,129,0.4)",
                  }}
                >
                  {gerandoNotas ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
                      Gerando...
                    </>
                  ) : (
                    <>
                      <PrinterIcon className="h-5 w-5" />
                      Gerar Lista de Notas — {turmaNota.turma_nome}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          FLUXO ESPECIAL: LISTA DE RANKING (TURNO → SÉRIE → TURMA)
          ════════════════════════════════════════════════════════ */}
      {tipoLista?.id === "ranking" && (
        <div className="animate-fadeIn">
          {/* ─── STEP 2: Turno ─── */}
          <div className="mb-8">
            <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <span className="h-7 w-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-extrabold">
                2
              </span>
              Turno
            </h2>
            <div className="flex flex-wrap gap-3">
              {turnos.map((turno) => (
                <button
                  key={turno}
                  type="button"
                  onClick={() => {
                    setTurnoSelecionado(turno);
                    setSerieSelecionada(null);
                    setTurmaSelecionada(null);
                  }}
                  className={`px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-sm ${
                    turnoSelecionado === turno
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-300/40 scale-105"
                      : "bg-white text-blue-800 border border-blue-200 hover:bg-blue-50 hover:border-blue-400"
                  }`}
                >
                  {turno}
                </button>
              ))}
            </div>
          </div>

          {/* ─── STEP 3: Série (permite todas do turno ou uma série específica) ─── */}
          {turnoSelecionado && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center text-sm font-extrabold">
                  3
                </span>
                Série
                <span className="text-xs font-normal text-gray-400 ml-1">
                  (Gere do turno inteiro ou selecione uma série)
                </span>
              </h2>
              {loadingTurmas ? (
                <p className="text-gray-500">Carregando séries...</p>
              ) : seriesDoTurno.length === 0 ? (
                <p className="text-gray-500">
                  Nenhuma série/turma encontrada para {turnoSelecionado} em {ANO_LETIVO}.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSerieSelecionada(null);
                      setTurmaSelecionada(null);
                    }}
                    className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm ${
                      !serieSelecionada
                        ? "bg-purple-600 text-white shadow-lg shadow-purple-300/40 scale-105"
                        : "bg-white text-purple-800 border border-purple-200 hover:bg-purple-50 hover:border-purple-400"
                    }`}
                  >
                    Todas as Séries ({turnoSelecionado})
                  </button>
                  {seriesDoTurno.map((sItem) => {
                    const sel = serieSelecionada?.chave === sItem.chave;
                    return (
                      <button
                        key={sItem.chave}
                        type="button"
                        onClick={() => {
                          setSerieSelecionada(sItem);
                          setTurmaSelecionada(null);
                        }}
                        className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm ${
                          sel
                            ? "bg-purple-600 text-white shadow-lg shadow-purple-300/40 scale-105"
                            : "bg-white text-purple-800 border border-purple-200 hover:bg-purple-50 hover:border-purple-400"
                        }`}
                      >
                        {sItem.label}
                        <span
                          className={`ml-1.5 text-[11px] font-normal ${
                            sel ? "text-purple-200" : "text-purple-500"
                          }`}
                        >
                          ({sItem.qtdTurmas} turma{sItem.qtdTurmas !== 1 ? "s" : ""})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 4: Turma (exibida ao selecionar Série — permite toda a série ou 1 turma) ─── */}
          {turnoSelecionado && serieSelecionada && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-green-100 text-green-700 flex items-center justify-center text-sm font-extrabold">
                  4
                </span>
                Turma
                <span className="text-xs font-normal text-gray-400 ml-1">
                  (Gere de toda a série {serieSelecionada.label} ou escolha uma turma)
                </span>
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTurmaSelecionada(null)}
                  className={`px-4 py-2 rounded-lg font-bold text-sm transition-all ${
                    !turmaSelecionada
                      ? "bg-green-600 text-white shadow-lg shadow-green-300/40 scale-105"
                      : "bg-white text-green-800 border border-green-300 hover:bg-green-50"
                  }`}
                >
                  Todas as Turmas ({serieSelecionada.label})
                </button>
                {turmasDaSerieRanking.map((turma) => {
                  const sel = turmaSelecionada?.id === turma.id;
                  return (
                    <button
                      key={turma.id}
                      type="button"
                      onClick={() => setTurmaSelecionada(turma)}
                      className={`px-4 py-2 rounded-lg font-bold text-sm transition-all ${
                        sel
                          ? "bg-green-600 text-white shadow-lg shadow-green-300/40 scale-105"
                          : "bg-gradient-to-b from-blue-100 to-blue-50 text-blue-900 border border-blue-200 hover:shadow-md hover:scale-105"
                      }`}
                    >
                      {turma.turma}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── Período do Ranking (1º ao 4º Bimestre ou Acumulado Anual — atual pré-selecionado) ─── */}
          {turnoSelecionado && seriesDoTurno.length > 0 && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-sm font-extrabold">
                  {serieSelecionada ? "5" : "4"}
                </span>
                Período do Ranking
                <span className="text-xs font-normal text-gray-400 ml-1">
                  (Bimestre atual pré-selecionado automaticamente)
                </span>
              </h2>
              <div className="flex flex-wrap gap-3">
                {periodosRanking.map((per) => {
                  const sel = bimestreEfetivo === per;
                  const ehAtual = bimestrePadrao === per;
                  return (
                    <button
                      key={per}
                      type="button"
                      onClick={() => {
                        setBimestreAlteradoManual(true);
                        setBimestreSelecionado(per);
                      }}
                      className={`px-5 py-3 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center gap-2 ${
                        sel
                          ? "bg-gradient-to-r from-yellow-500 to-amber-600 text-white shadow-lg shadow-amber-300/40 scale-105"
                          : "bg-white text-gray-800 border border-amber-200 hover:bg-amber-50 hover:border-amber-400"
                      }`}
                    >
                      <span>{per}</span>
                      {ehAtual && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] rounded-full font-extrabold uppercase tracking-wider ${
                            sel ? "bg-white/25 text-white" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          Atual
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── Configurar e Gerar PDF de Ranking ─── */}
          {turnoSelecionado && seriesDoTurno.length > 0 && (
            <div className="animate-fadeIn">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
                <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <span className="h-6 w-6 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center text-xs font-extrabold">
                    {serieSelecionada ? "6" : "5"}
                  </span>
                  Gerar Lista de Ranking
                </h3>

                <div className="flex flex-wrap items-end gap-4">
                  <div className="flex-1 min-w-[220px]">
                    <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                      Título da lista (opcional)
                    </label>
                    <input
                      type="text"
                      value={tituloPersonalizado}
                      onChange={(e) => setTituloPersonalizado(e.target.value)}
                      placeholder={
                        turmaSelecionada
                          ? `LISTA DE RANKING — ${turmaSelecionada.turma}`
                          : serieSelecionada
                          ? `LISTA DE RANKING — ${serieSelecionada.label} — ${turnoSelecionado.toUpperCase()}`
                          : `LISTA DE RANKING — TURNO ${turnoSelecionado.toUpperCase()}`
                      }
                      className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Data</label>
                    <input
                      type="date"
                      value={dataAplicacao}
                      onChange={(e) => setDataAplicacao(e.target.value)}
                      className="mt-1 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleGerarPDFRanking}
                    disabled={gerando}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-600 text-white font-bold text-sm shadow-lg hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {gerando ? (
                      <>
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
                        Gerando...
                      </>
                    ) : (
                      <>
                        <TrophyIcon className="h-5 w-5" />
                        Gerar Lista de Ranking
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-4 p-3 bg-gradient-to-r from-amber-50 to-yellow-50 rounded-lg border border-amber-200">
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-700">
                    <span>
                      <strong className="text-amber-800">Escopo:</strong>{" "}
                      {turmaSelecionada
                        ? `Turma ${turmaSelecionada.turma}`
                        : serieSelecionada
                        ? `Série ${serieSelecionada.label} (${serieSelecionada.qtdTurmas} turmas)`
                        : `Turno ${turnoSelecionado} Completo (${turmasFiltradas.length} turmas)`}
                    </span>
                    <span>
                      <strong className="text-amber-800">Turno:</strong> {turnoSelecionado}
                    </span>
                    <span>
                      <strong className="text-amber-800">Período:</strong> {bimestreEfetivo}
                    </span>
                    <span>
                      <strong className="text-amber-800">Ano Letivo:</strong> {ANO_LETIVO}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-gray-600">
                    {"\uD83C\uDFC6"} O PDF premium A4 retrato incluirá cabeçalho institucional, estatísticas do grupo, destaque especial para 1º, 2º e 3º lugares, RE, estudante, turma, pontuação total e média.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          FLUXO ESPECIAL: LISTA DE PROFESSORES
          ════════════════════════════════════════════════════════ */}
      {tipoLista?.id === "professores" && (
        <div className="animate-fadeIn">
          {/* ─── STEP 2: Turno ─── */}
          <div className="mb-8">
            <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <span className="h-7 w-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-extrabold">
                2
              </span>
              Turno de Atuação
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {[
                { id: "todos", label: "Todos os Turnos" },
                { id: "Matutino", label: "Matutino" },
                { id: "Vespertino", label: "Vespertino" },
                { id: "Noturno", label: "Noturno" },
                { id: "Integral", label: "Integral (2 Turnos)" },
              ].map((op) => {
                const sel = profTurno === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setProfTurno(op.id)}
                    className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm ${
                      sel
                        ? "bg-sky-600 text-white shadow-lg shadow-sky-300/40 scale-105"
                        : "bg-white text-sky-900 border border-sky-200 hover:bg-sky-50 hover:border-sky-400"
                    }`}
                  >
                    {op.label}
                  </button>
                );
              })}
            </div>

            {(profTurno === "Matutino" ||
              profTurno === "Vespertino" ||
              profTurno === "Noturno") && (
              <label className="mt-3 inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer select-none bg-sky-50/70 border border-sky-100 px-3 py-2 rounded-lg">
                <input
                  type="checkbox"
                  checked={profIncluirIntegral}
                  onChange={(e) => setProfIncluirIntegral(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-sky-600 focus:ring-sky-500"
                />
                <span>
                  Incluir também professores de <strong>2 turnos (Integral / 40h)</strong> que atuam no turno{" "}
                  <strong>{profTurno}</strong>
                </span>
              </label>
            )}
          </div>

          {/* ─── STEP 3: Vínculo Funcional ─── */}
          <div className="mb-8">
            <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <span className="h-7 w-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm font-extrabold">
                3
              </span>
              Vínculo Funcional
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {[
                {
                  id: "todos",
                  label: "Todos os Vínculos",
                  activeCls: "bg-indigo-600 text-white shadow-indigo-300/40",
                  idleCls: "bg-white text-indigo-900 border-indigo-200 hover:bg-indigo-50",
                },
                {
                  id: "efetivo",
                  label: "Efetivos (SEEDF)",
                  activeCls: "bg-emerald-600 text-white shadow-emerald-300/40",
                  idleCls: "bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50",
                },
                {
                  id: "temporario",
                  label: "Contrato Temporário",
                  activeCls: "bg-amber-600 text-white shadow-amber-300/40",
                  idleCls: "bg-white text-amber-800 border-amber-200 hover:bg-amber-50",
                },
                {
                  id: "outros",
                  label: "Outros (Voluntário / Comiss.)",
                  activeCls: "bg-slate-600 text-white shadow-slate-300/40",
                  idleCls: "bg-white text-slate-700 border-slate-200 hover:bg-slate-50",
                },
              ].map((op) => {
                const sel = profVinculo === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setProfVinculo(op.id)}
                    className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm border ${
                      sel
                        ? `${op.activeCls} border-transparent shadow-lg scale-105`
                        : op.idleCls
                    }`}
                  >
                    {op.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ─── STEP 4: Situação, Abrangência e Formato do PDF ─── */}
          <div className="mb-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Situação */}
            <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2.5">
                Situação Cadastral
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "ativos", label: "Ativos" },
                  { id: "todos", label: "Todos" },
                  { id: "inativos", label: "Inativos" },
                ].map((op) => {
                  const sel = profStatus === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setProfStatus(op.id)}
                      className={`px-3.5 py-2 rounded-lg font-bold text-xs transition-all ${
                        sel
                          ? "bg-indigo-600 text-white shadow-md"
                          : "bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {op.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Abrangência */}
            <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2.5">
                Abrangência Docente
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "regencia", label: "Professores Regentes" },
                  { id: "ampliado", label: "Regência + Sala Rec. / Coord." },
                ].map((op) => {
                  const sel = profAbrangencia === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setProfAbrangencia(op.id)}
                      className={`px-3.5 py-2 rounded-lg font-bold text-xs transition-all ${
                        sel
                          ? "bg-indigo-600 text-white shadow-md"
                          : "bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {op.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Formato da Tabela */}
            <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <p className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2.5">
                Formato da Tabela PDF
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "quadro", label: "Quadro (Disciplinas e CH)" },
                  { id: "assinatura", label: "Lista com Assinatura" },
                ].map((op) => {
                  const sel = profModelo === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setProfModelo(op.id)}
                      className={`px-3.5 py-2 rounded-lg font-bold text-xs transition-all ${
                        sel
                          ? "bg-sky-700 text-white shadow-md"
                          : "bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {op.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ─── STEP 5: Configurar e Gerar PDF de Professores ─── */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
            <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4 flex items-center gap-2">
              <span className="h-6 w-6 rounded-md bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-extrabold">
                4
              </span>
              Gerar Lista de Professores
            </h3>

            <div className="flex flex-wrap items-end gap-4">
              <div className="flex-1 min-w-[220px]">
                <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Título da lista (opcional)
                </label>
                <input
                  type="text"
                  value={tituloPersonalizado}
                  onChange={(e) => setTituloPersonalizado(e.target.value)}
                  placeholder={
                    profModelo === "assinatura"
                      ? "LISTA DE ASSINATURA — PROFESSORES"
                      : "LISTA DE PROFESSORES"
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                  Data
                </label>
                <input
                  type="date"
                  value={dataAplicacao}
                  onChange={(e) => setDataAplicacao(e.target.value)}
                  className="mt-1 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleGerarPDFProfessores}
                disabled={gerando}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-800 text-white font-bold text-sm shadow-lg hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {gerando ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
                    Gerando...
                  </>
                ) : (
                  <>
                    <PrinterIcon className="h-5 w-5" />
                    Gerar Lista de Professores
                  </>
                )}
              </button>
            </div>

            <div className="mt-4 p-3 bg-gradient-to-r from-sky-50 to-indigo-50 rounded-lg border border-sky-200">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-700">
                <span>
                  <strong className="text-sky-900">Turno:</strong>{" "}
                  {profTurno === "todos"
                    ? "Todos os Turnos"
                    : profTurno === "Integral"
                    ? "Integral (2 Turnos)"
                    : profIncluirIntegral
                    ? `${profTurno} (+ Integral)`
                    : `Só ${profTurno}`}
                </span>
                <span>
                  <strong className="text-sky-900">Vínculo:</strong>{" "}
                  {profVinculo === "efetivo"
                    ? "Efetivos (SEEDF)"
                    : profVinculo === "temporario"
                    ? "Contrato Temporário"
                    : profVinculo === "outros"
                    ? "Outros Vínculos"
                    : "Todos os Vínculos"}
                </span>
                <span>
                  <strong className="text-sky-900">Situação:</strong>{" "}
                  {profStatus === "ativos"
                    ? "Ativos"
                    : profStatus === "inativos"
                    ? "Somente Inativos"
                    : "Ativos e Inativos"}
                </span>
                <span>
                  <strong className="text-sky-900">Formato:</strong>{" "}
                  {profModelo === "assinatura"
                    ? "Lista com Assinatura"
                    : "Quadro Docente (Disciplinas e CH)"}
                </span>
                <span>
                  <strong className="text-sky-900">Ano Letivo:</strong> {ANO_LETIVO}
                </span>
              </div>
              <p className="mt-2 text-xs text-gray-600">
                {"\uD83D\uDC69\u200D\uD83C\uDFEB"} O PDF premium A4 retrato integra automaticamente os cadastros de{" "}
                <strong>Secretaria {"\u2192"} Professores</strong> e{" "}
                <strong>Administrativo {"\u2192"} Servidores</strong>, incluindo cabeçalho institucional, estatísticas por vínculo/regime, matrícula (ou CPF protegido pela LGPD), vínculo e{" "}
                {profModelo === "assinatura"
                  ? "espaço amplo para assinatura."
                  : "componentes curriculares / atuação."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          FLUXO PADRÃO E LISTA DE MÉDIAS
          ════════════════════════════════════════════════════════ */}
      {tipoLista &&
        tipoLista.id !== "notas" &&
        tipoLista.id !== "ranking" &&
        tipoLista.id !== "professores" && (
        <>
          {/* ─── STEP 2: Bimestre (Apenas Lista de Médias) ─── */}
          {tipoLista.id === "medias" && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center text-sm font-extrabold">2</span>
                Bimestre
              </h2>
              <div className="flex flex-wrap gap-3">
                {bimestres.map((bim) => (
                  <button
                    key={bim}
                    onClick={() => {
                      setBimestreSelecionado(bim);
                      setTurnoSelecionado(null);
                      setTurmaSelecionada(null);
                    }}
                    className={`px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-sm ${
                      bimestreSelecionado === bim
                        ? "bg-cyan-600 text-white shadow-lg shadow-cyan-300/40 scale-105"
                        : "bg-white text-cyan-800 border border-cyan-200 hover:bg-cyan-50 hover:border-cyan-400"
                    }`}
                  >
                    {bim}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ─── STEP 2 ou 3: Turno ─── */}
          {(tipoLista.id !== "medias" || bimestreSelecionado) && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-extrabold">
                  {tipoLista.id === "medias" ? "3" : "2"}
                </span>
                Turno
              </h2>
              <div className="flex flex-wrap gap-3">
              {turnos.map((turno) => (
                <button
                  key={turno}
                  onClick={() => {
                    setTurnoSelecionado(turno);
                    setTurmaSelecionada(null);
                  }}
                  className={`px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-sm ${
                    turnoSelecionado === turno
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-300/40 scale-105"
                      : "bg-white text-blue-800 border border-blue-200 hover:bg-blue-50 hover:border-blue-400"
                  }`}
                >
                  {turno}
                </button>
              ))}
            </div>

            {/* Card: Gerar PDF do Turno Completo */}
            {tipoLista.id !== "medias" && tipoLista.id !== "notas_faltantes" && (
              <div className="mt-5 bg-gradient-to-br from-indigo-50 via-blue-50 to-purple-50 rounded-xl border-2 border-indigo-200 p-5 shadow-sm">
                <div className="flex items-start gap-4">
                <div className="hidden sm:flex h-12 w-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 items-center justify-center flex-shrink-0 shadow-lg shadow-indigo-300/40">
                  <DocumentDuplicateIcon className="h-6 w-6 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold text-indigo-900 flex items-center gap-2">
                    {"\uD83D\uDCCB"} Gerar PDF do Turno Completo
                    <span className="px-2 py-0.5 bg-indigo-600 text-white text-[10px] rounded-full font-bold uppercase tracking-wider">Novo</span>
                  </h3>
                  <p className="text-xs text-indigo-700/70 mt-1">
                    Gera um único PDF com <strong>todas as {turmasFiltradas.length} turmas</strong> do turno <strong>{turnoSelecionado}</strong>, cada uma em sua própria página.
                  </p>

                  <div className="flex flex-wrap items-end gap-3 mt-3">
                    <div className="flex-1 min-w-[180px]">
                      <label className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">Título da lista</label>
                      <input
                        type="text"
                        value={tituloPersonalizado}
                        onChange={(e) => setTituloPersonalizado(e.target.value)}
                        placeholder={tipoLista.nome}
                        className="mt-1 w-full px-3 py-1.5 rounded-lg border border-indigo-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">Data</label>
                      <input
                        type="date"
                        value={dataAplicacao}
                        onChange={(e) => setDataAplicacao(e.target.value)}
                        className="mt-1 px-3 py-1.5 rounded-lg border border-indigo-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
                      />
                    </div>
                    {tipoLista.id === "branco" && (
                      <div>
                        <label className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">Linhas</label>
                        <input
                          type="number" min={5} max={60}
                          value={qtdLinhasBranco}
                          onChange={(e) => setQtdLinhasBranco(Number(e.target.value))}
                          className="mt-1 w-16 px-2 py-1.5 rounded-lg border border-indigo-200 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
                        />
                      </div>
                    )}
                    <button
                      onClick={handleGerarPDFTurno}
                      disabled={gerandoTurno || turmasFiltradas.length === 0}
                      className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-blue-600 text-white font-bold text-sm shadow-lg hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {gerandoTurno ? (
                        <>
                          <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
                          Gerando...
                        </>
                      ) : (
                        <>
                          <DocumentDuplicateIcon className="h-5 w-5" />
                          Gerar PDF — {turnoSelecionado}
                        </>
                      )}
                    </button>
                  </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          )}

          {/* ─── STEP 3 ou 4: Turma ─── */}
          {turnoSelecionado && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-green-100 text-green-700 flex items-center justify-center text-sm font-extrabold">
                  {tipoLista.id === "medias" ? "4" : "3"}
                </span>
                Turma
                <span className="text-xs font-normal text-gray-400 ml-1">(Ano Letivo {ANO_LETIVO})</span>
              </h2>
              {loadingTurmas ? (
                <p className="text-gray-500">Carregando turmas...</p>
              ) : turmasFiltradas.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {turmasFiltradas.map((turma) => {
                    const sel = turmaSelecionada?.id === turma.id;
                    return (
                      <button
                        key={turma.id}
                        onClick={() => setTurmaSelecionada(turma)}
                        className={`px-4 py-2 rounded-lg font-bold text-sm transition-all ${
                          sel
                            ? "bg-green-600 text-white shadow-lg shadow-green-300/40 scale-105"
                            : "bg-gradient-to-b from-blue-100 to-blue-50 text-blue-900 border border-blue-200 hover:shadow-md hover:scale-105"
                        }`}
                      >
                        {turma.turma}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-gray-500">Nenhuma turma para {turnoSelecionado} no ano letivo {ANO_LETIVO}.</p>
              )}
            </div>
          )}

          {/* ─── STEP 4: Bimestre (Lista de Notas Faltantes — pré-selecionado com fallback do bimestre atual) ─── */}
          {tipoLista.id === "notas_faltantes" && turmaSelecionada && (
            <div className="mb-8 animate-fadeIn">
              <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-sm font-extrabold">
                  4
                </span>
                Bimestre
                <span className="text-xs font-normal text-gray-400 ml-1">
                  (Bimestre atual pré-selecionado automaticamente)
                </span>
              </h2>
              <div className="flex flex-wrap gap-3">
                {bimestres.map((bim) => {
                  const sel = bimestreEfetivo === bim;
                  const ehAtual = bimestrePadrao === bim;
                  return (
                    <button
                      key={bim}
                      type="button"
                      onClick={() => {
                        setBimestreAlteradoManual(true);
                        setBimestreSelecionado(bim);
                      }}
                      className={`px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center gap-2 ${
                        sel
                          ? "bg-gradient-to-r from-amber-500 to-rose-600 text-white shadow-lg shadow-rose-300/40 scale-105"
                          : "bg-white text-gray-800 border border-amber-200 hover:bg-amber-50 hover:border-amber-400"
                      }`}
                    >
                      <span>{bim}</span>
                      {ehAtual && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] rounded-full font-extrabold uppercase tracking-wider ${
                            sel ? "bg-white/25 text-white" : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          Atual
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── STEP 4 ou 5: Configuração + Gerar PDF ─── */}
          {turmaSelecionada && tipoLista && (tipoLista.id !== "notas_faltantes" || bimestreEfetivo) && (
            <div className="animate-fadeIn">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
                <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <span className="h-6 w-6 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-extrabold">
                    {tipoLista.id === "medias" || tipoLista.id === "notas_faltantes" ? "5" : "4"}
                  </span>
                  {tipoLista.id === "medias"
                    ? "Gerar Lista de Médias"
                    : tipoLista.id === "notas_faltantes"
                    ? "Gerar Lista de Notas Faltantes (Paisagem)"
                    : "Configurar e Gerar PDF"}
                </h3>

                {tipoLista.id === "medias" && (
                  <div className="mb-5 p-3 bg-gradient-to-r from-cyan-50 to-blue-50 rounded-lg border border-cyan-100">
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-600">
                      <span><strong className="text-cyan-700">Bimestre:</strong> {bimestreSelecionado}</span>
                      <span><strong className="text-cyan-700">Turno:</strong> {turnoSelecionado}</span>
                      <span><strong className="text-cyan-700">Turma:</strong> {turmaSelecionada.turma}</span>
                    </div>
                    <p className="mt-2 text-xs text-gray-500">
                      {"\uD83D\uDCCA"} O PDF será gerado instantaneamente com todas as médias do bimestre e estatísticas da turma!
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-end gap-4">
                  {tipoLista.id !== "medias" && (
                    <>
                      <div className="flex-1 min-w-[200px]">
                        <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Título da lista</label>
                        <input
                          type="text"
                          value={tituloPersonalizado}
                          onChange={(e) => setTituloPersonalizado(e.target.value)}
                          placeholder={tipoLista.nome}
                          className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Data</label>
                        <input
                          type="date"
                          value={dataAplicacao}
                          onChange={(e) => setDataAplicacao(e.target.value)}
                          className="mt-1 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                        />
                      </div>
                    </>
                  )}
                  {tipoLista.id === "branco" && (
                    <div>
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Linhas</label>
                      <input
                        type="number" min={5} max={60}
                        value={qtdLinhasBranco}
                        onChange={(e) => setQtdLinhasBranco(Number(e.target.value))}
                        className="mt-1 w-20 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                      />
                    </div>
                  )}
                  <button
                    onClick={
                      tipoLista.id === "medias"
                        ? handleGerarPDFMedias
                        : tipoLista.id === "notas_faltantes"
                        ? handleGerarPDFNotasFaltantes
                        : handleGerarPDF
                    }
                    disabled={gerando}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-bold text-sm shadow-lg hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {gerando ? (
                      <>
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
                        Gerando...
                      </>
                    ) : (
                      <>
                        <PrinterIcon className="h-5 w-5" />
                        Gerar PDF
                      </>
                    )}
                  </button>
                </div>

                {/* Resumo */}
                <div className="mt-4 p-3 bg-gradient-to-r from-indigo-50 to-blue-50 rounded-lg border border-indigo-100">
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-600">
                    <span><strong className="text-indigo-700">Tipo:</strong> {tipoLista.nome}</span>
                    <span><strong className="text-indigo-700">Turma:</strong> {turmaSelecionada.turma}</span>
                    <span><strong className="text-indigo-700">Turno:</strong> {turmaSelecionada.turno || turnoSelecionado}</span>
                    {tipoLista.id === "notas_faltantes" && (
                      <>
                        <span><strong className="text-indigo-700">Bimestre:</strong> {bimestreEfetivo}</span>
                        <span><strong className="text-indigo-700">Formato:</strong> A4 Paisagem</span>
                      </>
                    )}
                    <span><strong className="text-indigo-700">Ano Letivo:</strong> {ANO_LETIVO}</span>
                    <span><strong className="text-indigo-700">Data:</strong> {dataAplicacao.split("-").reverse().join("/")}</span>
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    {tipoLista.id === "notas_faltantes"
                      ? "\uD83C\uDFAF O PDF será gerado em formato paisagem com cabeçalho institucional premium e a tabela de pontos faltantes (meta anual de 20 pontos / média 5,0)."
                      : "\uD83D\uDCC4 O PDF será gerado com o cabeçalho institucional completo (logos e informações da escola) e aberto em uma nova aba para visualização e impressão."}
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
