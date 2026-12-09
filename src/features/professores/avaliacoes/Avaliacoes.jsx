import React, { useState, useEffect, useCallback, useMemo } from "react";
import api from "../../../services/api";
import {
  CheckCircleIcon,
  DocumentCheckIcon,
  TableCellsIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  ClipboardDocumentListIcon,
  LockClosedIcon,
  ArrowDownTrayIcon,
} from "@heroicons/react/24/outline";


/**
 * Avaliacoes.jsx
 * ------------------------------------------------------------
 * Onde o professor registra as notas/pontos baseado no Plano de Avaliação (PAP).
 * Os dados vêm diretamente do plano criado no submenu "Planos".
 * 
 * Fluxo:
 * 1. Professor seleciona disciplina/bimestre/turma
 * 2. Sistema carrega o plano (PAP) + alunos + notas já salvas
 * 3. Professor lança notas → SALVAR DIÁRIO persiste no banco
 * 4. Quando o diário está completo → EXPORTAR PARA BOLETIM
 * 5. Após exportação, diário fica em modo readonly
 * ------------------------------------------------------------
 */

export default function Avaliacoes() {
  // ---------------------------
  // Estados de seleção
  // ---------------------------
  const [disciplinaSelecionada, setDisciplinaSelecionada] = useState("");
  const [bimestreSelecionado, setBimestreSelecionado] = useState("");
  const [turmaSelecionada, setTurmaSelecionada] = useState("");

  const [disciplinas, setDisciplinas] = useState([]);
  const [turmas, setTurmas] = useState([]);

  // Helper para identificar semestralidade e tipo da turma
  const isTurmaSemestral = (t) => {
    const sem = Number(t?.semestre ?? 0);
    if (t?.is_agrupamento) return sem === 1 || sem === 2;
    const regime = String(t?.regime || "anual").toLowerCase().trim();
    return regime === "semestral" && (sem === 1 || sem === 2);
  };

  const getTurmaBadge = (t) => {
    if (t?.is_agrupamento) {
      const label = t.agrupamento_tipo ? `Agrupamento / ${t.agrupamento_tipo}` : "Agrupamento / IFA";
      const sem = Number(t?.semestre ?? 0);
      const semSuffix = sem === 1 ? " (1º Sem)" : sem === 2 ? " (2º Sem)" : "";
      return {
        label: `${label}${semSuffix}`,
        bg: "rgba(168,85,247,0.2)",
        text: "#d8b4fe",
        border: "rgba(168,85,247,0.4)",
      };
    }
    const regime = String(t?.regime || "anual").toLowerCase().trim();
    if (regime === "semestral") {
      const sem = Number(t?.semestre ?? 0);
      if (sem === 1) {
        return {
          label: "1º Sem (1º/2º Bim)",
          bg: "rgba(6,182,212,0.2)",
          text: "#67e8f9",
          border: "rgba(6,182,212,0.4)",
        };
      }
      if (sem === 2) {
        return {
          label: "2º Sem (3º/4º Bim)",
          bg: "rgba(245,158,11,0.2)",
          text: "#fcd34d",
          border: "rgba(245,158,11,0.4)",
        };
      }
      return {
        label: "Semestral",
        bg: "rgba(6,182,212,0.2)",
        text: "#67e8f9",
        border: "rgba(6,182,212,0.4)",
      };
    }
    return {
      label: "Anual",
      bg: "rgba(148,163,184,0.15)",
      text: "#94a3b8",
      border: "rgba(148,163,184,0.3)",
    };
  };

  // Seletor dinâmico de bimestres pelas turmas da disciplina selecionada (Etapa 1 → Etapa 2)
  const bimestresDisponiveis = React.useMemo(() => {
    if (turmas.length > 0) {
      const todasSemestrais = turmas.every((t) => isTurmaSemestral(t));
      if (todasSemestrais) {
        const temSem1 = turmas.some((t) => Number(t?.semestre ?? 0) === 1);
        const temSem2 = turmas.some((t) => Number(t?.semestre ?? 0) === 2);
        if (temSem1 && !temSem2) return ["1º Bimestre", "2º Bimestre"];
        if (temSem2 && !temSem1) return ["3º Bimestre", "4º Bimestre"];
      }
    }
    return ["1º Bimestre", "2º Bimestre", "3º Bimestre", "4º Bimestre"];
  }, [turmas]);

  // Filtro de turmas compatíveis com o bimestre selecionado (Etapa 3)
  const turmasCompativeis = React.useMemo(() => {
    const isBim1ou2 = bimestreSelecionado === "1º Bimestre" || bimestreSelecionado === "2º Bimestre";
    const isBim3ou4 = bimestreSelecionado === "3º Bimestre" || bimestreSelecionado === "4º Bimestre";

    const filtradas = !bimestreSelecionado
      ? turmas
      : turmas.filter((t) => {
          const isSemestral = isTurmaSemestral(t);
          if (!isSemestral) return true; // Turmas anuais são compatíveis com todos os bimestres

          const sem = Number(t?.semestre ?? 0);
          if (isBim1ou2 && sem === 2) return false;
          if (isBim3ou4 && sem === 1) return false;
          return true;
        });

    // Deduplica por id caso haja mais de uma entrada compatível para a mesma turma
    const seen = new Set();
    return filtradas.filter((t) => {
      const k = `${t.is_agrupamento ? "agr" : "reg"}_${t.id}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [turmas, bimestreSelecionado]);

  // Reset de bimestre se a troca de disciplina tornar o bimestre atual incompatível
  useEffect(() => {
    if (bimestreSelecionado && !bimestresDisponiveis.includes(bimestreSelecionado)) {
      setBimestreSelecionado(bimestresDisponiveis[0] || "");
    }
  }, [bimestresDisponiveis, bimestreSelecionado]);

  // ---------------------------
  // Dados Reais
  // ---------------------------
  const [carregandoDados, setCarregandoDados] = useState(false);
  const [alunos, setAlunos] = useState([]);
  const [plano, setPlano] = useState(null);
  const [planoStatus, setPlanoStatus] = useState(null); // null | "PENDENTE" | "RASCUNHO" | "ENVIADO" | "APROVADO"
  const [notas, setNotas] = useState({}); // Formato: { [alunoId_itemIdx_opIdx]: valor }
  const [alunosComGabarito, setAlunosComGabarito] = useState(new Set()); // aluno_ids com nota via gabarito
  const [coresCelulas, setCoresCelulas] = useState({});
  const [contextMenu, setContextMenu] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [mensagemSistema, setMensagemSistema] = useState(null);
  // Rastreia qual célula está sendo editada para exibir valor bruto durante digitação
  const [focusedKey, setFocusedKey] = useState(null);

  // ---------------------------
  // Estados de Fechamento / Exportação
  // ---------------------------
  const [diarioFechado, setDiarioFechado] = useState(false);
  const [bloqueadoPelaDirecao, setBloqueadoPelaDirecao] = useState(false);
  const [fechamentoInfo, setFechamentoInfo] = useState(null);
  const [modalExportar, setModalExportar] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [resultadoExportacao, setResultadoExportacao] = useState(null);
  // Exportação parcial: alunos sem nota na Avaliação Bimestral
  const [alunosSemNota, setAlunosSemNota] = useState([]);
  const [confirmarParcial, setConfirmarParcial] = useState(false); // segunda confirmação
  // Fechar diário (decisão explícita do professor)
  const [modalFechar, setModalFechar] = useState(false);
  const [fechando, setFechando] = useState(false);

  // Novo fluxo: ausência (código 1234) e modal zero
  const [ausentesSet, setAusentesSet] = useState(new Set()); // keys onde aluno estava ausente
  const [modalZero, setModalZero] = useState(null); // { key, alunoId, itemIdx, opIdx, maxVal }
  // Buffer de digitação para células de gabarito vazias (Prova Bimestral sem nota)
  const [tempGabarito, setTempGabarito] = useState({}); // key -> string parcial

  // Novo fluxo: EXPORTAR BOLETIM em etapas
  const [modalNotasPendentes, setModalNotasPendentes] = useState(false);
  const [modalDataBimestralFaltando, setModalDataBimestralFaltando] = useState(false);
  const [dataBimestralTemp, setDataBimestralTemp] = useState("");
  const [salvandoDataBimestral, setSalvandoDataBimestral] = useState(false);
  const [modalConfirmarExportar, setModalConfirmarExportar] = useState(false);
  const [modalProgressoExportar, setModalProgressoExportar] = useState(false);
  const [progressoExportar, setProgressoExportar] = useState(0); // 0-100
  const [modalSucessoExportar, setModalSucessoExportar] = useState(null); // null | { total, inseridas, atualizadas }


  // PASSO 2: FECHAR DIARIO - estados
  const [notasExportadas, setNotasExportadas] = useState(false); // true apos exportacao bem-sucedida
  const [modalSolicitarReabertura, setModalSolicitarReabertura] = useState(false);
  const [reaberturaMotivoTipo, setReaberturaMotivoTipo] = useState(""); // tipo do motivo
  const [reaberturaMotivoTexto, setReaberturaMotivoTexto] = useState(""); // descricao livre
  const [reaberaturaAlunoId, setReaberturaAlunoId] = useState(""); // aluno selecionado
  const [enviandoReabertura, setEnviandoReabertura] = useState(false);
  const [modalSucessoReabertura, setModalSucessoReabertura] = useState(false);
  // Governança: escola adota avaliação padrão bimestral (config global)
  const [escolaAdotaBimestral, setEscolaAdotaBimestral] = useState(false);
  // avaliacaoPadrao = true APENAS quando a escola adota E o plano atual tem item fixo_direcao=1
  // (derivado dos itens do plano após carregamento — respeita disciplinas de exceção)
  const [avaliacaoPadrao, setAvaliacaoPadrao] = useState(false);

  // Modal: plano ainda não aprovado (status ENVIADO) — bloqueia lançamento
  const [modalPlanoPendente, setModalPlanoPendente] = useState(false);

  // ── Recuperação Contínua (RC) e Compensatória (RCp) ──
  const [rcAtivo, setRcAtivo] = useState({}); // { [itemIdx]: boolean }
  const [rcpAtivo, setRcpAtivo] = useState({}); // { [itemIdx]: boolean }
  const [modalAvisoRCp, setModalAvisoRCp] = useState(null); // null | { itemIdx, atividade }

  const toggleRC = (itemIdx) => {
    setRcAtivo(prev => {
      const novo = !prev[itemIdx];
      if (novo) {
        // Se ativou RC, desativa RCp para não sobrepor na tela
        setRcpAtivo(p => ({ ...p, [itemIdx]: false }));
      }
      return { ...prev, [itemIdx]: novo };
    });
  };

  const toggleRCp = (itemIdx) => {
    // Se já está ativo, apenas desativa (volta ao modo normal)
    if (rcpAtivo[itemIdx]) {
      setRcpAtivo(prev => ({ ...prev, [itemIdx]: false }));
      return;
    }

    // Regra 5: Se o professor acionar o botão RCp e não tiver nenhum campo / aluno com código 1234,
    // um modal premium renderiza informando que nenhum aluno deixou de realizar essa atividade.
    const arrItensPlan = Array.isArray(plano?.itens) ? plano.itens : JSON.parse(plano?.itens || "[]");
    const freqItem = Number(arrItensPlan[itemIdx]?.oportunidades) || 1;
    const temAlunoAusente = alunos.some(aluno => {
      for (let opIdx = 0; opIdx < freqItem; opIdx++) {
        if (ausentesSet.has(getNotaKey(aluno.id, itemIdx, opIdx))) return true;
      }
      return false;
    });

    if (!temAlunoAusente) {
      const itemNome = arrItensPlan[itemIdx]?.atividade || `Atividade #${itemIdx + 1}`;
      setModalAvisoRCp({ itemIdx, atividade: itemNome });
      return;
    }

    // Se tem alunos ausentes, ativa o modo RCp e desativa RC
    setRcpAtivo(prev => ({ ...prev, [itemIdx]: true }));
    setRcAtivo(prev => ({ ...prev, [itemIdx]: false }));
  };

  // Modal: editar data de um item de avaliação no cabeçalho do diário
  const [modalDataItem, setModalDataItem] = useState(null); // null | { itemId, itemIdx, atividade, dataAtual }
  const [modalAEE, setModalAEE] = useState(null); // null | { item, itemIdx }
  const [salvandoData, setSalvandoData] = useState(false);
  const [dataEditTemp, setDataEditTemp] = useState("");

  const showMsg = (type, text) => {
    setMensagemSistema({ type, text });
    setTimeout(() => setMensagemSistema(null), 4500);
  };

  // Salva data_inicio de um item via PATCH
  const salvarDataItem = async () => {
    if (!modalDataItem || !plano?.id) return;
    setSalvandoData(true);
    try {
      const resp = await api.patch(`/avaliacoes/${plano.id}/item/${modalDataItem.itemId}/data`, {
        data_inicio: dataEditTemp,
      });
      if (resp.data?.ok) {
        // Atualiza o plano local sem recarregar
        setPlano(prev => {
          const itens = Array.isArray(prev.itens) ? prev.itens : JSON.parse(prev.itens || "[]");
          const novosItens = itens.map((it, idx) =>
            idx === modalDataItem.itemIdx ? { ...it, data_inicio: dataEditTemp } : it
          );
          return { ...prev, itens: novosItens };
        });
        showMsg("success", `Data de "${modalDataItem.atividade}" atualizada.`);
        setModalDataItem(null);
      } else {
        showMsg("error", resp.data?.error || "Erro ao salvar data.");
      }
    } catch (err) {
      showMsg("error", err.response?.data?.error || "Erro ao salvar data.");
    }
    setSalvandoData(false);
  };

  // ---------------------------
  // Carga Inicial — Disciplinas do professor
  // ---------------------------
  const [loadingInicial, setLoadingInicial] = useState(true);

  useEffect(() => {
    const fetchDadosIniciais = async () => {
      setLoadingInicial(true);
      try {
        const resDisc = await api.get("/professores/me/disciplinas");
        if (resDisc.data?.ok) {
          const names = resDisc.data.disciplinas.map(d => d.nome);
          setDisciplinas(names);
          if (names.length === 1) setDisciplinaSelecionada(names[0]);
        }
      } catch (err) {
        console.error("Erro ao carregar disciplinas", err);
      } finally {
        setLoadingInicial(false);
      }
    };
    fetchDadosIniciais();
  }, []);


  // ---------------------------
  // Busca turmas ao mudar disciplina
  // ---------------------------
  useEffect(() => {
    if (!disciplinaSelecionada) {
      setTurmas([]);
      return;
    }
    const fetchTurmas = async () => {
      try {
        const resTurmas = await api.get("/professores/me/turmas", {
          params: { disciplina: disciplinaSelecionada }
        });
        if (resTurmas.data?.ok) {
          setTurmas(resTurmas.data.turmas);
        }
      } catch (err) {
        console.error("Erro ao carregar turmas", err);
      }
    };
    fetchTurmas();
  }, [disciplinaSelecionada]);

  // ---------------------------
  // Carrega PLANO REAL + ALUNOS quando tudo estiver selecionado
  // ---------------------------
  useEffect(() => {
    if (!disciplinaSelecionada || !bimestreSelecionado || !turmaSelecionada) {
      setAlunos([]);
      setPlano(null);
      setPlanoStatus(null);
      setDiarioFechado(false);
      setBloqueadoPelaDirecao(false);
      setFechamentoInfo(null);
      return;
    }

    const carregarGrid = async () => {
      setCarregandoDados(true);
      try {
        // 0) Buscar config de governança (avaliação padrão bimestral da escola)
        try {
          const escolaId = localStorage.getItem("escola_id");
          if (escolaId) {
            const cfgRes = await api.get("/api/governanca/avaliacao-config", {
              params: { escola_id: escolaId },
            });
            const cfg = cfgRes.data?.config || {};
            // Salva a config GLOBAL da escola (não necessariamente verdadeiro para esta disciplina)
            setEscolaAdotaBimestral(cfg["escola.avaliacao_padrao_bimestral"] === "1");
            // avaliacaoPadrao será derivado dos itens do plano após carregar (mais abaixo)
          }
        } catch {
          setEscolaAdotaBimestral(false);
          setAvaliacaoPadrao(false);
        }

        const turmaObj = turmas.find(t => String(t.id) === String(turmaSelecionada));
        const turmaNome = turmaObj ? turmaObj.nome : "";
        const turmaTurno = turmaObj?.turno ? String(turmaObj.turno).trim() : "";

        // 1) Busca planos do professor para esta disciplina/bimestre/ano/turno
        const ano = new Date().getFullYear();
        const resAvaliacoes = await api.get("/avaliacoes", {
          params: {
            disciplina: disciplinaSelecionada,
            bimestre: bimestreSelecionado,
            ano,
            turno: turmaTurno || undefined,
          }
        });

        const planosRetornados = resAvaliacoes.data || [];
        const planoEncontrado = planosRetornados.find((p) => {
          if (!p.turmas) return false;
          const tNorm = String(turmaNome).trim().toLowerCase();
          const matchTurma = p.turmas
            .split(",")
            .some((item) => item.trim().toLowerCase() === tNorm);
          if (!matchTurma) return false;
          const pTurno = String(p.turno || "").trim().toLowerCase();
          if (turmaTurno && pTurno && pTurno !== turmaTurno.toLowerCase()) return false;
          return true;
        });

        // 2) Verifica se o plano existe e qual seu status
        if (!planoEncontrado) {
          setPlano(null);
          setPlanoStatus("PENDENTE");
          setAlunos([]);
          setCarregandoDados(false);
          return;
        }

        setPlanoStatus(planoEncontrado.status);

        // Status ENVIADO: exibe modal de bloqueio — aguarda aprovação da direção
        if (planoEncontrado.status === "ENVIADO") {
          setPlano(null);
          setAlunos([]);
          setCarregandoDados(false);
          setModalPlanoPendente(true);
          return;
        }

        // Demais status não permitidos (RASCUNHO, PENDENTE, etc.)
        if (planoEncontrado.status !== "APROVADO") {
          setPlano(null);
          setAlunos([]);
          setCarregandoDados(false);
          return;
        }

        // 3) Busca detalhes do plano (itens)
        let planoCompleto = planoEncontrado;
        if (planoEncontrado.id) {
          const resDetalhe = await api.get(`/avaliacoes/${planoEncontrado.id}`);
          planoCompleto = resDetalhe.data || planoEncontrado;
        }

        setPlano(planoCompleto);

        // Derivar avaliacaoPadrao dos itens reais do plano:
        // true SOMENTE se a escola adota bimestral E o plano tem item fixo_direcao=1.
        // Isso respeita automaticamente disciplinas de exceção — se o backend zerou
        // o fixo_direcao (exceção com notas) ou deletou (exceção sem notas), este
        // professor não verá o bloqueio mesmo que a escola adote a avaliação padrão.
        const itensDoPlano = Array.isArray(planoCompleto.itens)
          ? planoCompleto.itens
          : JSON.parse(planoCompleto.itens || "[]");
        const temItemFixo = itensDoPlano.some(it => it.fixo_direcao === 1 || it.fixo_direcao === true);
        setAvaliacaoPadrao(temItemFixo);

        // 4) Busca ALUNOS REAIS da turma via tabela matriculas
        try {
          const resAlunos = await api.get(`/turmas/${turmaSelecionada}/alunos`);
          if (resAlunos.data?.ok && resAlunos.data.alunos?.length > 0) {
            setAlunos(resAlunos.data.alunos);
          } else {
            setAlunos([]);
          }
        } catch {
          setAlunos([]);
        }

        // 5) Carregar notas já salvas do banco
        try {
          const resNotas = await api.get(`/avaliacoes/${planoCompleto.id}/notas-diario`, {
            params: { turma_id: turmaSelecionada }
          });
          if (resNotas.data?.ok) {
            const notasCarregadas = resNotas.data.notas || {};
            const coresCarregadas = resNotas.data.cores || {};
            setNotas(notasCarregadas);
            setCoresCelulas(coresCarregadas);
            setAlunosComGabarito(new Set(resNotas.data.alunosComGabarito || []));
            // Popular ausentesSet: células marcadas com cor 'ausente'
            setAusentesSet(new Set(Object.keys(coresCarregadas).filter(k => coresCarregadas[k] === 'ausente')));

            // Detectar automaticamente quais colunas possuem notas de RC ou RCp salvas
            const rcDetectado = {};
            const rcpDetectado = {};
            const arrItensGrid = Array.isArray(planoCompleto.itens) ? planoCompleto.itens : JSON.parse(planoCompleto.itens || "[]");
            Object.keys(notasCarregadas).forEach(key => {
              const parts = key.split('_');
              if (parts.length >= 3) {
                const itemIdx = parseInt(parts[1], 10);
                const opIdx = parseInt(parts[2], 10);
                const val = notasCarregadas[key];
                if (val !== undefined && val !== null && val !== '') {
                  const freq = Number(arrItensGrid[itemIdx]?.oportunidades) || 1;
                  if (freq > 1) {
                    if (opIdx >= 100 && opIdx < 200) rcDetectado[itemIdx] = true;
                    if (opIdx >= 200 && opIdx < 300) rcpDetectado[itemIdx] = true;
                  } else {
                    if (opIdx === 1 || (opIdx >= 100 && opIdx < 200)) rcDetectado[itemIdx] = true;
                    if (opIdx === 2 || (opIdx >= 200 && opIdx < 300)) rcpDetectado[itemIdx] = true;
                  }
                }
              }
            });
            // Se ambos tiverem notas salvas na mesma coluna, prioriza RC na exibição inicial
            Object.keys(rcDetectado).forEach(idx => {
              if (rcDetectado[idx] && rcpDetectado[idx]) {
                rcpDetectado[idx] = false;
              }
            });
            setRcAtivo(rcDetectado);
            setRcpAtivo(rcpDetectado);
          } else {
            setNotas({});
            setCoresCelulas({});
            setAlunosComGabarito(new Set());
            setAusentesSet(new Set());
            setRcAtivo({});
            setRcpAtivo({});
          }
        } catch {
          setNotas({});
          setCoresCelulas({});
          setAlunosComGabarito(new Set());
          setAusentesSet(new Set());
          setRcAtivo({});
          setRcpAtivo({});
        }

        // 6) Verificar status de fechamento do diário
        try {
          const resStatus = await api.get(`/avaliacoes/${planoCompleto.id}/status-diario`, {
            params: { turma_id: turmaSelecionada }
          });
          if (resStatus.data?.ok) {
            setDiarioFechado(Boolean(resStatus.data.fechado));
            setBloqueadoPelaDirecao(Boolean(resStatus.data.bloqueado_pela_direcao));
            setFechamentoInfo(resStatus.data.fechamento);
          }
        } catch {
          setDiarioFechado(false);
          setBloqueadoPelaDirecao(false);
          setFechamentoInfo(null);
        }

      } catch (err) {
        console.error("Erro ao carregar dados", err);
        showMsg("error", "Não foi possível carregar a grade de avaliações.");
      } finally {
        setCarregandoDados(false);
      }
    };

    carregarGrid();
  }, [disciplinaSelecionada, bimestreSelecionado, turmaSelecionada, turmas]);

  // ---------------------------
  // Funções de Cálculo e Handlers
  // ---------------------------
  const getNotaKey = (alunoId, itemIdx, opIdx) => `${alunoId}_${itemIdx}_${opIdx}`;

  // Para itens com 1 oportunidade (compatibilidade retroativa): RC = 1, RCp = 2
  // Para itens com múltiplas oportunidades (subdivisões):
  //   Normal: subIdx (0, 1, 2, ...)
  //   RC: 100 + subIdx (100, 101, 102, ...)
  //   RCp: 200 + subIdx (200, 201, 202, ...)
  const getRcOpIdx = (opIdx, freqTotal) => (freqTotal > 1 ? 100 + opIdx : 1);
  const getRcpOpIdx = (opIdx, freqTotal) => (freqTotal > 1 ? 200 + opIdx : 2);

  const getKeyRC = (alunoId, itemIdx, opIdx, freqTotal) => {
    return getNotaKey(alunoId, itemIdx, getRcOpIdx(opIdx, freqTotal));
  };

  const getKeyRCp = (alunoId, itemIdx, opIdx, freqTotal) => {
    return getNotaKey(alunoId, itemIdx, getRcpOpIdx(opIdx, freqTotal));
  };

  // Verifica se um item específico é do tipo fixo_direcao (Prova Bimestral)
  const isItemFixoDirecao = (itemIdx) => {
    if (!avaliacaoPadrao) return false;
    const arrItens = Array.isArray(plano?.itens) ? plano.itens : JSON.parse(plano?.itens || "[]");
    return !!arrItens[itemIdx]?.fixo_direcao;
  };

  // Verifica se um item específico é bloqueado (fixo_direcao + avaliacaoPadrao ativo)
  // Comportamento novo: fixo_direcao com NOTA JÁ IMPORTADA = bloqueado.
  // fixo_direcao SEM nota (aluno ausente, '-') = desbloqueado só para código 1234.
  const isItemBloqueado = (itemIdx) => {
    return false;
  };

  // Retorna true quando a célula da Prova Bimestral já tem nota importada do gabarito
  const isCelulaGabaritoImportada = (alunoId, itemIdx, opIdx) => {
    if (!isItemFixoDirecao(itemIdx)) return false;
    const key = getNotaKey(alunoId, itemIdx, opIdx);
    const val = notas[key];
    // Considera importada se: tem valor numérico (incluindo 0 apenas se marcado como ausente)
    if (ausentesSet.has(key)) return true; // ausente já marcado = bloqueado
    return val !== undefined && val !== null && val !== "";
  };

  const handleNotaChange = (alunoId, itemIdx, opIdx, maxVal, val) => {
    if (diarioFechado) return; // readonly

    const key = getNotaKey(alunoId, itemIdx, opIdx);

    // Prova Bimestral (fixo_direcao): permite notas manuais normais de 0 a 5 e código 1234 para ausência
    if (isItemFixoDirecao(itemIdx)) {
      if (val === "1234") {
        setNotas(prev => ({ ...prev, [key]: 0 }));
        setAusentesSet(prev => new Set([...prev, key]));
        setCoresCelulas(prev => ({ ...prev, [key]: "ausente" }));
        setTempGabarito(prev => { const n = { ...prev }; delete n[key]; return n; });
        return;
      }
    }

    if (isItemBloqueado(itemIdx)) return; // outras colunas bloqueadas

    // ── Código especial 1234 = ausência ──
    // Salva 0 no banco (para cálculos), exibe ✕ vermelho no frontend
    if (val === "1234") {
      setNotas(prev => ({ ...prev, [key]: 0 }));
      setAusentesSet(prev => new Set([...prev, key]));
      setCoresCelulas(prev => ({ ...prev, [key]: "ausente" }));
      return;
    }

    // Ao editar célula que era ausente, remove o status de ausência
    if (ausentesSet.has(key)) {
      setAusentesSet(prev => { const s = new Set(prev); s.delete(key); return s; });
      setCoresCelulas(prev => { const c = { ...prev }; delete c[key]; return c; });
    }

    // Permite digitação livre: aceita vírgula como separador e entrada parcial (ex: ",4" ou "1.")
    const rawAllowComma = val.replace(",", ".");

    if (rawAllowComma === "" || rawAllowComma === ".") {
      setNotas(prev => { const n = { ...prev }; delete n[key]; return n; });
      setCoresCelulas(prev => { const c = { ...prev }; delete c[key]; return c; });
      return;
    }

    // Durante a digitação, aceita strings como "1." ou ".4" sem forçar parse
    setNotas(prev => ({
      ...prev,
      [key]: rawAllowComma
    }));

    setCoresCelulas(prev => { const c = { ...prev }; delete c[key]; return c; });
  };

  // Normaliza a nota ao sair do campo (Tab / click fora) — padrão EDUCADF: 2 casas decimais
  // Exemplos: "1" → 1.00 | ",4" → 0.40 | "1." → 1.00 | "" → remove
  const handleNotaBlur = (alunoId, itemIdx, opIdx, maxVal) => {
    if (diarioFechado) return;
    const key = getNotaKey(alunoId, itemIdx, opIdx);
    if (isItemFixoDirecao(itemIdx)) {
      // Limpa buffer se não completou 1234
      setTempGabarito(prev => { const t = { ...prev }; delete t[key]; return t; });
    }
    if (isItemBloqueado(itemIdx)) return;
    setFocusedKey(null); // sai do modo de edição → exibe formatado
    const raw = notas[key];
    if (raw === undefined || raw === "") return;

    let numVal = parseFloat(String(raw));
    if (isNaN(numVal)) {
      // valor inválido → remove
      setNotas(prev => { const n = { ...prev }; delete n[key]; return n; });
      setCoresCelulas(prev => { const c = { ...prev }; delete c[key]; return c; });
      return;
    }
    if (numVal > maxVal) numVal = maxVal;
    if (numVal < 0) numVal = 0;

    // Arredonda para 2 casas decimais e armazena como número (padrão EDUCADF)
    const normalizado = Math.round(numVal * 100) / 100;
    setNotas(prev => ({ ...prev, [key]: normalizado }));

    // ── Aviso nota zero (não é ausência) ──
    // Se o professor digitar 0,00 manualmente (sem usar código 1234),
    // exibimos um modal perguntando se é ausência ou zero legítimo.
    if (normalizado === 0 && !ausentesSet.has(key)) {
      setModalZero({ key, alunoId, itemIdx, opIdx, maxVal });
    }
  };

  const handleContextMenu = (e, alunoId, itemIdx, opIdx, maxVal) => {
    if (diarioFechado) return; // readonly
    if (isItemFixoDirecao(itemIdx)) return; // Prova Bimestral não tem menu de contexto
    if (isItemBloqueado(itemIdx)) return; // outras colunas padronizadas bloqueadas
    e.preventDefault();
    setContextMenu({
      alunoId, itemIdx, opIdx, maxVal,
      x: e.clientX,
      y: e.clientY
    });
  };

  const handleSelectColor = (color) => {
    if (!contextMenu || diarioFechado) return;
    const { alunoId, itemIdx, opIdx, maxVal } = contextMenu;
    const key = getNotaKey(alunoId, itemIdx, opIdx);

    setCoresCelulas(prev => ({ ...prev, [key]: color }));

    let numVal = 0;
    if (color === "red") numVal = 0;
    else if (color === "yellow") numVal = maxVal / 2;
    else if (color === "green") numVal = maxVal;

    setNotas(prev => ({ ...prev, [key]: numVal }));
    setContextMenu(null);
  };

  const calcularTotalAluno = (alunoId) => {
    let totalRegular = 0;
    let totalExtra = 0;
    if (!plano || typeof plano !== 'object' || !plano.itens) return 0;

    const arrItens = Array.isArray(plano.itens) ? plano.itens : JSON.parse(plano.itens || "[]");
    arrItens.forEach((item, itemIdx) => {
      const isExtra = !!item.ponto_extra || !!item.eh_ponto_extra || item.tipo_avaliacao === "Ponto Extra";

      // Prova Bimestral padronizada (fixo_direcao): pega nota direta opIdx = 0
      if (item.fixo_direcao) {
        const val = notas[getNotaKey(alunoId, itemIdx, 0)];
        if (val !== undefined && val !== null && val !== "" && !isNaN(Number(val))) {
          totalRegular += Number(val);
        }
        return;
      }

      // Se for Ponto Extra: bonificação direta no opIdx = 0 (sem RC nem RCp)
      if (isExtra) {
        const valExtra = notas[getNotaKey(alunoId, itemIdx, 0)];
        if (valExtra !== undefined && valExtra !== null && valExtra !== "" && !isNaN(Number(valExtra))) {
          totalExtra += Number(valExtra);
        }
        return;
      }

      // Para itens normais: percorre cada oportunidade / subdivisão do item
      const freq = Number(item.oportunidades) || 1;
      for (let opIdx = 0; opIdx < freq; opIdx++) {
        const keyOrig = getNotaKey(alunoId, itemIdx, opIdx);
        const isAusente = ausentesSet.has(keyOrig);

        // Nota original (subdivisão opIdx)
        const valOrig = notas[keyOrig];
        const numOrig = (!isAusente && valOrig !== undefined && valOrig !== null && valOrig !== "" && !isNaN(Number(valOrig)))
          ? Number(valOrig)
          : null;

        // Nota RC (subdivisão opIdx)
        const keyRC = getKeyRC(alunoId, itemIdx, opIdx, freq);
        const valRC = notas[keyRC] ?? (freq === 1 ? notas[getNotaKey(alunoId, itemIdx, 100)] : undefined);
        const numRC = (valRC !== undefined && valRC !== null && valRC !== "" && !isNaN(Number(valRC)))
          ? Number(valRC)
          : null;

        // Nota RCp (subdivisão opIdx) - Recuperação Compensatória para ausentes
        const keyRCp = getKeyRCp(alunoId, itemIdx, opIdx, freq);
        const valRCp = notas[keyRCp] ?? (freq === 1 ? notas[getNotaKey(alunoId, itemIdx, 200)] : undefined);
        const numRCp = (valRCp !== undefined && valRCp !== null && valRCp !== "" && !isNaN(Number(valRCp)))
          ? Number(valRCp)
          : null;

        // Se o aluno estava ausente nesta subdivisão e realizou RCp:
        if (isAusente) {
          if (numRCp !== null) {
            totalRegular += numRCp;
          }
          continue;
        }

        // Se o aluno não estava ausente: prevalece a maior nota entre original, RC e RCp
        const candidatos = [numOrig, numRC, numRCp].filter(n => n !== null);
        if (candidatos.length > 0) {
          totalRegular += Math.max(...candidatos);
        }
      }
    });

    // Regras 3 e 4: A pontuação extra é considerada até o limite onde o total não ultrapasse 10,00 pontos
    let totalFinal = totalRegular + totalExtra;
    if (totalFinal > 10) {
      totalFinal = 10;
    }

    // Padrão EDUCADF: 2 casas decimais (ex: 3.00, 4.50, 10.00)
    return parseFloat(totalFinal.toFixed(2));
  };

  // ---------------------------
  // SALVAR DIÁRIO NO BANCO
  // ---------------------------
  const salvarAvaliacoes = async () => {
    if (!plano?.id || !turmaSelecionada || diarioFechado) return;
    setSalvando(true);
    try {
      const resp = await api.post(`/avaliacoes/${plano.id}/salvar-notas`, {
        turma_id: turmaSelecionada,
        notas,
        cores: coresCelulas,
      });
      if (resp.data?.ok) {
        showMsg("success", resp.data?.message || `Diário salvo com sucesso! (${resp.data.total} notas)`);
      } else {
        showMsg("error", resp.data?.error || "Erro ao salvar.");
      }
    } catch (err) {
      const msg = err.response?.data?.error || "Erro ao salvar o diário.";
      showMsg("error", msg);
    }
    setSalvando(false);
  };

  // ---------------------------
  // EXPORTAR NOTAS PARA BOLETIM
  // ---------------------------

  // Identifica o índice do item "Avaliação Bimestral" (fixo_direcao) no plano
  const idxBimestral = (() => {
    if (!plano?.itens) return -1;
    const arr = Array.isArray(plano.itens) ? plano.itens : JSON.parse(plano.itens || "[]");
    return arr.findIndex(item => item.fixo_direcao);
  })();

  // Alunos sem nota na coluna Bimestral
  const calcAlunosSemNotaBimestral = () => {
    if (idxBimestral === -1) return []; // sem coluna bimestral, usa total
    return alunos.filter(a => notas[getNotaKey(a.id, idxBimestral, 0)] === undefined);
  };

  // Abre o modal: calcula quem está sem nota
  const abrirModalExportar = () => {
    const semNota = calcAlunosSemNotaBimestral();
    setAlunosSemNota(semNota);
    setConfirmarParcial(false);
    setModalExportar(true);
  };

  // Executa a exportação (NÃO fecha o diário — professor decide quando fechar)
  const handleExportarBoletim = async () => {
    if (!plano?.id || !turmaSelecionada) return;
    // Se há alunos sem nota e ainda não confirmou, exige 2ª confirmação
    if (alunosSemNota.length > 0 && !confirmarParcial) {
      setConfirmarParcial(true);
      return;
    }
    setExportando(true);
    try {
      // Salvar notas antes
      await api.post(`/avaliacoes/${plano.id}/salvar-notas`, {
        turma_id: turmaSelecionada,
        notas,
        cores: coresCelulas,
      });
      // Exportar — diário permanece aberto para possíveis atualizações
      const resp = await api.post(`/avaliacoes/${plano.id}/exportar-boletim`, {
        turma_id: turmaSelecionada,
      });
      if (resp.data?.ok) {
        setResultadoExportacao(resp.data);
        // ✅ NÃO fecha o diário automaticamente
        setModalExportar(false);
        setConfirmarParcial(false);
        showMsg("success", `${resp.data.message} — O diário permanece aberto para atualizações.`);
      }
    } catch (err) {
      const msg = err.response?.data?.error || "Erro ao exportar notas.";
      showMsg("error", msg);
    }
    setExportando(false);
  };

  // Fecha o diário por decisão explícita do professor
  const handleFecharDiario = async () => {
    if (!plano?.id || !turmaSelecionada) return;
    setFechando(true);
    try {
      // Salvar notas primeiro
      await api.post(`/avaliacoes/${plano.id}/salvar-notas`, {
        turma_id: turmaSelecionada,
        notas,
        cores: coresCelulas,
      });
      // Fechar diário (endpoint de fechamento definitivo)
      const resp = await api.post(`/avaliacoes/${plano.id}/exportar-boletim`, {
        turma_id: turmaSelecionada,
        fechar_diario: true,
      });
      if (resp.data?.ok) {
        setDiarioFechado(true);
        setModalFechar(false);
        showMsg("success", "Diário fechado com sucesso! Notas bloqueadas para edição.");
      }
    } catch (err) {
      const msg = err.response?.data?.error || "Erro ao fechar o diário.";
      showMsg("error", msg);
    }
    setFechando(false);
  };

  // Handler: professor solicita reabertura do diário fechado
  const handleSolicitarReabertura = async () => {
    if (!plano?.id || !turmaSelecionada) return;
    const alunoSelecionado = alunos.find(a => String(a.id) === String(reaberaturaAlunoId));
    const motivoFinal = [reaberturaMotivoTipo, reaberturaMotivoTexto].filter(Boolean).join(" — ").trim();
    if (!motivoFinal) return;
    setEnviandoReabertura(true);
    try {
      const resp = await api.post(`/avaliacoes/${plano.id}/solicitar-reabertura-diario`, {
        turma_id: turmaSelecionada,
        motivo: motivoFinal,
        aluno_id: alunoSelecionado?.id || null,
        aluno_nome: alunoSelecionado?.nome || null,
      });
      if (resp.data?.ok) {
        setModalSolicitarReabertura(false);
        setReaberturaMotivoTipo("");
        setReaberturaMotivoTexto("");
        setReaberturaAlunoId("");
        setModalSucessoReabertura(true);
      } else {
        showMsg("error", resp.data?.error || "Erro ao enviar solicitação.");
      }
    } catch (err) {
      showMsg("error", err.response?.data?.error || "Erro ao enviar solicitação.");
    }
    setEnviandoReabertura(false);
  };

  // Conta quantos alunos têm pelo menos 1 nota
  const alunosComNota = alunos.filter(a => {
    if (!plano?.itens) return false;
    const arrItens = Array.isArray(plano.itens) ? plano.itens : JSON.parse(plano.itens || "[]");
    return arrItens.some((item, itemIdx) => {
      const freq = Number(item.oportunidades) || 1;
      for (let opIdx = 0; opIdx < freq; opIdx++) {
        if (notas[getNotaKey(a.id, itemIdx, opIdx)] !== undefined) return true;
      }
      return false;
    });
  }).length;

  // ---------------------------
  // Construção do header dinâmico
  // ---------------------------
  const columns = [];
  if (plano && typeof plano === 'object' && plano.itens) {
    const arrItens = Array.isArray(plano.itens) ? plano.itens : JSON.parse(plano.itens || "[]");
    arrItens.forEach((item, itemIdx) => {
      const freq = Number(item.oportunidades) || 1;
      const maxPorOcorrencia = Number(item.nota_total) / freq;
      const isExtra = !!item.ponto_extra || !!item.eh_ponto_extra || item.tipo_avaliacao === "Ponto Extra";

      for (let opIdx = 0; opIdx < freq; opIdx++) {
        columns.push({
          itemIdx,
          opIdx,
          title: item.atividade,
          label: isExtra ? "★ Extra" : freq > 1 ? `#${opIdx + 1}` : "Nota",
          maxVal: maxPorOcorrencia,
          freqTotal: freq,
          ponto_extra: isExtra
        });
      }
    });
  }

  const turmaObj = turmas.find(t => String(t.id) === String(turmaSelecionada));
  const selecaoCompleta = disciplinaSelecionada && bimestreSelecionado && turmaSelecionada;

  // ---------------------------
  // Verifica se TODAS as notas foram lançadas (incluindo coluna bimestral)
  // Coluna bimestral bloqueada (fixo_direcao + avaliacaoPadrao) SEM nota = bloqueia exportação
  // Uma célula é considerada preenchida se: tem nota numérica (incl. 0) OU está em ausentesSet
  // Colunas de Ponto Extra são opcionais (não bloqueiam exportação)
  // ---------------------------
  const todasNotasLancadas = useMemo(() => {
    if (!plano?.itens || alunos.length === 0 || columns.length === 0) return false;
    for (const aluno of alunos) {
      for (const col of columns) {
        if (col.ponto_extra) continue;
        const key = getNotaKey(aluno.id, col.itemIdx, col.opIdx);
        const val = notas[key];
        const temNota = (val !== undefined && val !== "" && !isNaN(Number(val)));
        const ausente = ausentesSet.has(key);
        if (!temNota && !ausente) return false;
      }
    }
    return true;
  }, [alunos, columns, notas, ausentesSet, plano]);

  // Detalhes de colunas com notas faltando (para o modal de pendências)
  const colunasPendentes = useMemo(() => {
    if (!plano?.itens || alunos.length === 0) return [];
    const resultado = [];
    for (const col of columns) {
      if (col.ponto_extra) continue;
      const alunosSemNota = alunos.filter(a => {
        const key = getNotaKey(a.id, col.itemIdx, col.opIdx);
        const val = notas[key];
        return (val === undefined || val === "" || isNaN(Number(val))) && !ausentesSet.has(key);
      });
      if (alunosSemNota.length > 0) {
        resultado.push({ col, faltando: alunosSemNota.length, total: alunos.length });
      }
    }
    return resultado;
  }, [alunos, columns, notas, ausentesSet, plano]);

  // ---------------------------
  // NOVO FLUXO: EXPORTAR BOLETIM com progresso
  // ---------------------------
  const handleClickExportarBoletim = () => {
    // NOVA VALIDAÇÃO: Prova Bimestral sem data
    const arrItens = Array.isArray(plano?.itens) ? plano.itens : JSON.parse(plano?.itens || "[]");
    const provaBimestralItem = arrItens.find(i => Number(i.fixo_direcao) === 1);
    if (provaBimestralItem && !provaBimestralItem.data_inicio) {
      setDataBimestralTemp("");
      setModalDataBimestralFaltando(true);
      return;
    }

    if (!todasNotasLancadas) {
      setModalNotasPendentes(true);
    } else {
      setModalConfirmarExportar(true);
    }
  };

  // Salva a data da Prova Bimestral diretamente pelo modal de bloqueio e avança para exportação
  const salvarDataBimestralEContinuar = async () => {
    if (!plano?.id || !dataBimestralTemp) return;
    const arrItens = Array.isArray(plano?.itens) ? plano.itens : JSON.parse(plano?.itens || "[]");
    const itemIdx = arrItens.findIndex(i => Number(i.fixo_direcao) === 1);
    const provaBimestralItem = itemIdx >= 0 ? arrItens[itemIdx] : null;
    if (!provaBimestralItem?.id) return;

    setSalvandoDataBimestral(true);
    try {
      const resp = await api.patch(`/avaliacoes/${plano.id}/item/${provaBimestralItem.id}/data`, {
        data_inicio: dataBimestralTemp,
      });
      if (resp.data?.ok) {
        setPlano(prev => {
          const itens = Array.isArray(prev.itens) ? prev.itens : JSON.parse(prev.itens || "[]");
          const novosItens = itens.map((it, idx) =>
            idx === itemIdx ? { ...it, data_inicio: dataBimestralTemp } : it
          );
          return { ...prev, itens: novosItens };
        });
        showMsg("success", `Data de "${provaBimestralItem.atividade}" registrada com sucesso.`);
        setModalDataBimestralFaltando(false);
        if (!todasNotasLancadas) {
          setModalNotasPendentes(true);
        } else {
          setModalConfirmarExportar(true);
        }
      } else {
        showMsg("error", resp.data?.error || "Erro ao salvar data da Prova Bimestral.");
      }
    } catch (err) {
      showMsg("error", err.response?.data?.error || "Erro ao salvar data da Prova Bimestral.");
    }
    setSalvandoDataBimestral(false);
  };

  const handleExportarBoletimComProgresso = async () => {
    if (!plano?.id || !turmaSelecionada) return;
    setModalConfirmarExportar(false);
    setProgressoExportar(0);
    setModalProgressoExportar(true);

    // Progresso simulado: avança até 85% enquanto aguarda API
    const timer = setInterval(() => {
      setProgressoExportar(prev => {
        if (prev >= 85) { clearInterval(timer); return 85; }
        return prev + (prev < 30 ? 15 : prev < 60 ? 8 : 3);
      });
    }, 350);

    try {
      // 1) Salvar notas primeiro
      await api.post(`/avaliacoes/${plano.id}/salvar-notas`, {
        turma_id: turmaSelecionada,
        notas,
        cores: coresCelulas,
      });
      setProgressoExportar(60);

      // 2) Exportar para o boletim (sem fechar diário)
      const resp = await api.post(`/avaliacoes/${plano.id}/exportar-boletim`, {
        turma_id: turmaSelecionada,
      });

      clearInterval(timer);
      setProgressoExportar(100);

      await new Promise(r => setTimeout(r, 600)); // pausa para mostrar 100%
      setModalProgressoExportar(false);

      if (resp.data?.ok) {
        setNotasExportadas(true); // desbloqueia botao FECHAR DIARIO
        setModalSucessoExportar({
          total: resp.data.resumo?.totalAlunos ?? 0,
          inseridas: resp.data.resumo?.notasInseridas ?? 0,
          atualizadas: resp.data.resumo?.notasAtualizadas ?? 0,
        });
      } else {
        showMsg("error", resp.data?.error || "Erro ao exportar notas.");
      }
    } catch (err) {
      clearInterval(timer);
      setModalProgressoExportar(false);
      const msg = err.response?.data?.error || "Erro ao exportar notas.";
      showMsg("error", msg);
    }
  };

  // ---------------------------
  // Mensagem contextual para planos não prontos
  // ---------------------------
  const renderMensagemPlanoNaoDisponivel = () => {
    if (!selecaoCompleta || carregandoDados) return null;
    if (plano) return null; // Plano existe e é válido

    let icon, titulo, descricao, corBg, corBorder, corTexto, corIcone;

    if (planoStatus === "PENDENTE") {
      icon = <ClipboardDocumentListIcon className="w-12 h-12" />;
      titulo = "Plano de Avaliação não encontrado";
      descricao = (
        <>
          Não existe um Plano de Avaliação para{" "}
          <strong>{disciplinaSelecionada}</strong> — <strong>{turmaObj?.nome}</strong> — <strong>{bimestreSelecionado}</strong>.
          <br />
          Acesse o submenu <strong className="text-indigo-700">"Planos"</strong> para criar e enviar o plano antes de lançar notas.
        </>
      );
      corBg = "bg-slate-50";
      corBorder = "border-slate-200";
      corTexto = "text-slate-600";
      corIcone = "text-slate-400";
    } else if (planoStatus === "RASCUNHO") {
      icon = <ExclamationTriangleIcon className="w-12 h-12" />;
      titulo = "Plano em Rascunho";
      descricao = (
        <>
          O Plano de Avaliação para{" "}
          <strong>{disciplinaSelecionada}</strong> — <strong>{turmaObj?.nome}</strong> — <strong>{bimestreSelecionado}</strong>{" "}
          ainda está em <strong className="text-orange-700">RASCUNHO</strong>.
          <br />
          Finalize e envie o plano para a Direção no submenu <strong className="text-indigo-700">"Planos"</strong> para habilitar o lançamento de notas.
        </>
      );
      corBg = "bg-orange-50";
      corBorder = "border-orange-200";
      corTexto = "text-orange-700";
      corIcone = "text-orange-400";
    } else {
      // Status desconhecido
      icon = <ExclamationCircleIcon className="w-12 h-12" />;
      titulo = "Plano não disponível para lançamento";
      descricao = (
        <>
          O Plano de Avaliação para esta combinação não está disponível para lançamento de notas.
          <br />
          Status atual: <strong>{planoStatus || "Desconhecido"}</strong>
        </>
      );
      corBg = "bg-gray-50";
      corBorder = "border-gray-200";
      corTexto = "text-gray-600";
      corIcone = "text-gray-400";
    }

    return (
      <section className={`${corBg} rounded-2xl shadow-sm border ${corBorder} p-10 transition-all duration-500 ease-in-out`}>
        <div className="flex flex-col items-center justify-center text-center gap-4 max-w-lg mx-auto">
          <div className={corIcone}>
            {icon}
          </div>
          <h3 className={`text-xl font-bold ${corTexto}`}>
            {titulo}
          </h3>
          <p className="text-sm text-gray-500 leading-relaxed">
            {descricao}
          </p>
        </div>
      </section>
    );
  };

  // ── Etapa ativa do sequenciador (1=Disciplina, 2=Bimestre, 3=Turma)
  const [etapaAtiva, setEtapaAtiva] = useState(1);

  return (
    <div className="flex flex-col gap-6 w-full pb-20">

      {/* ═══════════════════════════════════════════════════════
          HEADER PREMIUM — Sequenciador de Etapas (3 etapas)
      ═══════════════════════════════════════════════════════ */}
      <div
        style={{
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #160f2e 100%)",
          borderRadius: "1.25rem",
          overflow: "hidden",
          boxShadow: "0 8px 32px rgba(0,0,0,0.28)",
        }}
      >
        {/* Topo do banner */}
        <div style={{ padding: "1.75rem 2rem 1.25rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <div style={{
              background: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)",
              borderRadius: "0.875rem",
              padding: "0.75rem",
              boxShadow: "0 4px 14px rgba(139,92,246,0.45)",
              flexShrink: 0,
            }}>
              <DocumentCheckIcon style={{ width: 28, height: 28, color: "#fff" }} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "0.75rem" }}>
                <h1 style={{ fontSize: "1.7rem", fontWeight: 900, color: "#fff", letterSpacing: "-0.02em", margin: 0 }}>AVALIAÇÕES</h1>
                <span style={{ fontSize: "0.8rem", color: "#94a3b8", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>REGISTRO DE NOTAS</span>
              </div>
              {selecaoCompleta && (
                <div style={{ marginTop: "0.25rem", fontSize: "0.78rem", color: "#64748b", fontWeight: 500 }}>
                  {disciplinaSelecionada} · {bimestreSelecionado} · {turmaObj?.nome || ""}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Separador */}
        <div style={{ height: 1, background: "rgba(255,255,255,0.07)", margin: "0 2rem" }} />

        {/* ─── Tabs de Etapas ─── */}
        <div style={{ display: "flex", gap: 0 }}>
          {[
            { num: 1, label: "Selecionar Disciplina", done: !!disciplinaSelecionada, value: disciplinaSelecionada },
            { num: 2, label: "Selecionar Bimestre",   done: !!bimestreSelecionado,  value: bimestreSelecionado?.replace(" Bimestre", " Bim") },
            { num: 3, label: "Selecionar Turma",      done: !!turmaSelecionada,     value: turmaObj?.nome },
          ].map((et, idx) => {
            const isActive = etapaAtiva === et.num;
            const canClick = et.num === 1 || (et.num === 2 && !!disciplinaSelecionada) || (et.num === 3 && !!disciplinaSelecionada && !!bimestreSelecionado);
            return (
              <button
                key={et.num}
                onClick={() => canClick && setEtapaAtiva(et.num)}
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  gap: "0.65rem",
                  padding: "1rem 1.4rem",
                  background: "transparent",
                  border: "none",
                  borderBottom: isActive ? "3px solid #22d3ee" : "3px solid transparent",
                  cursor: canClick ? "pointer" : "not-allowed",
                  opacity: canClick ? 1 : 0.4,
                  transition: "all 0.2s",
                  borderRight: idx < 2 ? "1px solid rgba(255,255,255,0.06)" : "none",
                  textAlign: "left",
                }}
              >
                {/* Círculo / check */}
                <div style={{
                  width: 30, height: 30, borderRadius: "50%",
                  background: et.done ? "linear-gradient(135deg,#22d3ee,#0ea5e9)" : isActive ? "rgba(34,211,238,0.18)" : "rgba(255,255,255,0.07)",
                  border: et.done ? "none" : isActive ? "2px solid #22d3ee" : "2px solid rgba(255,255,255,0.15)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  flexShrink: 0,
                  boxShadow: et.done ? "0 2px 8px rgba(34,211,238,0.35)" : "none",
                  transition: "all 0.25s",
                }}>
                  {et.done ? (
                    <svg width="15" height="15" fill="none" viewBox="0 0 24 24"><path stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                  ) : (
                    <span style={{ color: isActive ? "#22d3ee" : "#64748b", fontWeight: 800, fontSize: "0.78rem" }}>{et.num}</span>
                  )}
                </div>

                {/* Texto */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <span style={{ fontSize: "0.68rem", fontWeight: 700, color: isActive ? "#22d3ee" : et.done ? "#38bdf8" : "#64748b", letterSpacing: "0.08em", textTransform: "uppercase" }}>ETAPA {et.num}</span>
                    {et.done && <span style={{ fontSize: "0.6rem", background: "rgba(34,211,238,0.18)", color: "#22d3ee", padding: "1px 6px", borderRadius: 999, fontWeight: 700 }}>✓</span>}
                  </div>
                  <div style={{ fontSize: "0.83rem", fontWeight: 700, color: isActive ? "#f8fafc" : et.done ? "#cbd5e1" : "#64748b", marginTop: 1 }}>
                    {et.done ? et.value : et.label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* ─── Painel de seleção da etapa ativa ─── */}
        <div style={{ padding: "1.4rem 2rem 1.7rem", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          {/* ETAPA 1 — Disciplina */}
          {etapaAtiva === 1 && (
            <div>
              <p style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.7rem" }}>Selecione a disciplina</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {loadingInicial ? (
                  <span style={{ color: "#64748b", fontSize: "0.875rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid #334155", borderTop: "2px solid #6366f1", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                    Carregando disciplinas...
                  </span>
                ) : disciplinas.length === 0 ? (
                  <span style={{ color: "#64748b", fontSize: "0.875rem" }}>Nenhuma disciplina encontrada para o ano letivo atual.</span>
                ) : null}

                {disciplinas.map(d => {
                  const isSel = disciplinaSelecionada === d;
                  return (
                    <button key={d} onClick={() => { setDisciplinaSelecionada(d); setTurmaSelecionada(""); setEtapaAtiva(2); }} style={{
                      padding: "0.55rem 1.3rem", borderRadius: "0.6rem", fontWeight: 700, fontSize: "0.875rem", cursor: "pointer", transition: "all 0.2s",
                      background: isSel ? "linear-gradient(135deg,#6366f1,#8b5cf6)" : "rgba(255,255,255,0.07)",
                      color: isSel ? "#fff" : "#cbd5e1",
                      border: isSel ? "none" : "1px solid rgba(255,255,255,0.12)",
                      boxShadow: isSel ? "0 4px 14px rgba(139,92,246,0.4)" : "none",
                      transform: isSel ? "scale(1.04)" : "scale(1)",
                    }}>{d}</button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ETAPA 2 — Bimestre */}
          {etapaAtiva === 2 && (
            <div>
              <p style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.7rem" }}>Selecione o bimestre</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {bimestresDisponiveis.map(b => {
                  const isSel = bimestreSelecionado === b;
                  return (
                    <button key={b} onClick={() => { setBimestreSelecionado(b); setTurmaSelecionada(""); setEtapaAtiva(3); }} style={{
                      padding: "0.55rem 1.4rem", borderRadius: "0.6rem", fontWeight: 700, fontSize: "0.875rem", cursor: "pointer", transition: "all 0.2s",
                      background: isSel ? "linear-gradient(135deg,#4ade80,#22c55e)" : "rgba(255,255,255,0.07)",
                      color: isSel ? "#0f172a" : "#cbd5e1",
                      border: isSel ? "none" : "1px solid rgba(255,255,255,0.12)",
                      boxShadow: isSel ? "0 4px 14px rgba(74,222,128,0.35)" : "none",
                      transform: isSel ? "scale(1.04)" : "scale(1)",
                    }}>{b.replace(" Bimestre", " Bim")}</button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ETAPA 3 — Turma */}
          {etapaAtiva === 3 && (
            <div>
              <p style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.7rem" }}>Selecione a turma</p>
              {turmasCompativeis.length === 0 ? (
                <span style={{ color: "#64748b", fontSize: "0.875rem" }}>Sem turmas disponíveis para este bimestre</span>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  {turmasCompativeis.map(t => {
                    const isSel = String(turmaSelecionada) === String(t.id);
                    const badge = getTurmaBadge(t);
                    return (
                      <button key={t.id} onClick={() => setTurmaSelecionada(t.id)} style={{
                        padding: "0.5rem 1rem", borderRadius: "0.6rem", fontWeight: 700, fontSize: "0.875rem", cursor: "pointer", transition: "all 0.2s",
                        background: isSel ? "linear-gradient(135deg,#22d3ee,#0ea5e9)" : "rgba(255,255,255,0.07)",
                        color: isSel ? "#0f172a" : "#cbd5e1",
                        border: isSel ? "none" : "1px solid rgba(255,255,255,0.12)",
                        boxShadow: isSel ? "0 4px 14px rgba(34,211,238,0.35)" : "none",
                        transform: isSel ? "scale(1.04)" : "scale(1)",
                        display: "inline-flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        gap: "3px",
                      }}>
                        <span>{t.nome}</span>
                        <span style={{
                          fontSize: "0.65rem",
                          padding: "1px 6px",
                          borderRadius: "4px",
                          fontWeight: 700,
                          background: badge.bg,
                          color: badge.text,
                          border: `1px solid ${badge.border}`,
                        }}>
                          {badge.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ───────────────── ALERTAS ───────────────── */}
      {mensagemSistema && (
         <div className={`p-4 rounded-xl font-bold shadow-sm flex items-center gap-3 ${
             mensagemSistema.type === 'success' ? 'bg-green-100 text-green-800 border border-green-200' :
             mensagemSistema.type === 'error' ? 'bg-red-100 text-red-800 border border-red-200' :
             'bg-blue-100 text-blue-800 border border-blue-200'
         }`}>
             <ExclamationCircleIcon className="w-6 h-6" />
             {mensagemSistema.text}
         </div>
      )}

      {/* ───────────────── BANNER AVALIAÇÃO PADRONIZADA ───────────────── */}
      {/* Aparece quando: escola adota avaliação padrão bimestral E este plano tem coluna fixo_direcao */}
      {escolaAdotaBimestral && avaliacaoPadrao && plano && !diarioFechado && (
        <section className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl shadow-sm border border-amber-200 p-6 flex items-center gap-5">
          <div className="p-3 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl shadow-md flex-shrink-0">
            <LockClosedIcon className="w-7 h-7 text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-black text-amber-800 flex items-center gap-2">
              📝 Avaliação Padrão Bimestral Ativada
            </h3>
            <p className="text-sm text-amber-700 mt-1">
              Esta escola adota o sistema de <strong>avaliação padrão bimestral (semana de prova)</strong>. A coluna <strong>"Prova Bimestral"</strong> será definida automaticamente.
            </p>
            <p className="text-xs text-amber-600 mt-1 font-medium">
              ✏️ A coluna "Prova Bimestral" (5,00 pts) foi gerada automaticamente e irá receber notas importadas do Gabarito.
            </p>
          </div>
        </section>
      )}

      {/* ───────────────── BANNER DIÁRIO FECHADO / BLOQUEADO PELA DIREÇÃO ───────────────── */}
      {diarioFechado && plano && (
        bloqueadoPelaDirecao ? (
          <section className="bg-gradient-to-r from-red-50 to-rose-50 rounded-2xl shadow-sm border border-red-200 p-6 flex items-center gap-5">
            <div className="p-3 bg-gradient-to-br from-red-500 to-rose-600 rounded-xl shadow-md flex-shrink-0">
              <LockClosedIcon className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-black text-red-800 flex items-center gap-2">
                🔒 Edição Bloqueada pela Direção
              </h3>
              <p className="text-sm text-red-700 mt-1">
                A edição do diário de <strong>{disciplinaSelecionada}</strong> — <strong>{turmaObj?.nome}</strong> — <strong>{bimestreSelecionado}</strong> foi bloqueada institucionalmente pela Direção.
              </p>
              <p className="text-xs text-red-600 mt-1 font-medium">
                Todas as colunas deste plano de avaliação estão em modo somente leitura. Somente o Diretor ou Vice-Diretor pode desbloquear a edição.
              </p>
            </div>
          </section>
        ) : (
          <section className="bg-gradient-to-r from-emerald-50 to-green-50 rounded-2xl shadow-sm border border-emerald-200 p-6 flex items-center gap-5">
            <div className="p-3 bg-gradient-to-br from-emerald-400 to-green-500 rounded-xl shadow-md flex-shrink-0">
              <LockClosedIcon className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-black text-emerald-800 flex items-center gap-2">
                📗 Diário Fechado — Notas Exportadas para o Boletim
              </h3>
              <p className="text-sm text-emerald-600 mt-1">
                As notas de <strong>{disciplinaSelecionada}</strong> — <strong>{turmaObj?.nome}</strong> — <strong>{bimestreSelecionado}</strong> foram 
                exportadas para o boletim{fechamentoInfo?.fechado_em ? ` em ${new Date(fechamentoInfo.fechado_em).toLocaleDateString("pt-BR")}` : ""}.
                {fechamentoInfo?.total_alunos ? ` (${fechamentoInfo.total_alunos} alunos)` : ""}
              </p>
              <p className="text-xs text-emerald-500 mt-1 font-medium">
                O diário está em modo somente leitura. Para reabrir, solicite à Secretaria.
              </p>
            </div>
          </section>
        )
      )}

      {/* ───────────────── MENSAGEM DE PLANO NÃO DISPONÍVEL ───────────────── */}
      {renderMensagemPlanoNaoDisponivel()}

      {/* ═══════════════ MODAL PREMIUM — RCP AVISO NENHUM ALUNO AUSENTE ═══════════════ */}
      {modalAvisoRCp && (
        <div
          style={{
            position: "fixed", inset: 0, zIndex: 600,
            background: "rgba(2,6,23,0.82)",
            backdropFilter: "blur(14px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: "1rem",
            animation: "fadeInModal 0.25s ease",
          }}
          onClick={() => setModalAvisoRCp(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: 480,
              borderRadius: "1.5rem",
              overflow: "hidden",
              background: "linear-gradient(160deg, #0c1e33 0%, #081524 100%)",
              border: "1px solid rgba(56,189,248,0.3)",
              boxShadow: "0 32px 80px rgba(0,0,0,0.7), 0 0 60px rgba(56,189,248,0.1)",
            }}
          >
            {/* ── Faixa superior azul / sky ── */}
            <div style={{
              background: "linear-gradient(135deg, #0369a1 0%, #0284c7 60%, #38bdf8 100%)",
              padding: "2rem 2rem 1.5rem",
              textAlign: "center",
              position: "relative",
              overflow: "hidden",
            }}>
              {/* círculos decorativos */}
              <div style={{ position:"absolute", top:-40, right:-40, width:140, height:140, borderRadius:"50%", background:"rgba(255,255,255,0.08)", pointerEvents:"none" }} />
              <div style={{ position:"absolute", bottom:-30, left:-30, width:100, height:100, borderRadius:"50%", background:"rgba(255,255,255,0.05)", pointerEvents:"none" }} />

              <div style={{
                width: 64, height: 64, borderRadius: "1rem",
                background: "rgba(255,255,255,0.15)",
                border: "2px solid rgba(255,255,255,0.3)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "1.5rem", margin: "0 auto 1rem",
                fontWeight: 900, color: "#fff",
                animation: "floatIcon 3s ease-in-out infinite",
              }}>RCp</div>

              <h2 style={{ fontSize: "1.25rem", fontWeight: 900, color: "#fff", letterSpacing: "-0.02em", margin: 0 }}>
                Recuperação Compensatória
              </h2>
              <p style={{ fontSize: "0.82rem", color: "rgba(224,242,254,0.9)", marginTop: "0.4rem", fontWeight: 500 }}>
                Nenhum estudante ausente nesta atividade
              </p>
            </div>

            {/* ── Corpo ── */}
            <div style={{ padding: "1.75rem 2rem" }}>

              {/* Card de contexto */}
              <div style={{
                padding: "1rem 1.25rem",
                borderRadius: "0.875rem",
                background: "rgba(56,189,248,0.07)",
                border: "1px solid rgba(56,189,248,0.22)",
                marginBottom: "1.25rem",
              }}>
                <div style={{ fontSize: "0.65rem", fontWeight: 800, color: "#38bdf8", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.6rem" }}>
                  📌 Detalhes da Atividade
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                  {[
                    { label: "Atividade",  value: modalAvisoRCp.atividade },
                    { label: "Turma",      value: turmaObj?.nome || "" },
                    { label: "Bimestre",   value: bimestreSelecionado },
                    { label: "Faltosos",   value: "0 alunos (cód. 1234)" },
                  ].map(({ label, value }) => (
                    <div key={label} style={{
                      padding: "0.55rem 0.75rem", borderRadius: "0.6rem",
                      background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
                    }}>
                      <div style={{ fontSize: "0.58rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>{label}</div>
                      <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#e2e8f0" }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Explicação */}
              <div style={{
                padding: "0.9rem 1.1rem",
                borderRadius: "0.875rem",
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.07)",
                marginBottom: "1.5rem",
                fontSize: "0.82rem",
                color: "#94a3b8",
                lineHeight: 1.65,
              }}>
                A <strong style={{ color: "#38bdf8" }}>Recuperação Compensatória (RCp)</strong> tem por finalidade oportunizar a realização da atividade para estudantes que <strong style={{ color: "#f8fafc" }}>não fizeram ou não entregaram</strong> o trabalho (marcados com o código <strong style={{ color: "#f87171" }}>1234</strong>).
                <br /><br />
                Todos os alunos desta turma realizaram a avaliação normalmente ou ainda estão com nota em aberto. Caso algum aluno tenha faltado, registre primeiro o código <strong style={{ color: "#f87171" }}>1234</strong> na nota original para habilitar a RCp.
              </div>

              {/* Botão fechar */}
              <button
                onClick={() => setModalAvisoRCp(null)}
                style={{
                  width: "100%", padding: "0.85rem",
                  borderRadius: "0.875rem",
                  background: "linear-gradient(135deg, #0284c7, #0369a1)",
                  border: "none", color: "#fff",
                  fontWeight: 800, fontSize: "0.9rem",
                  cursor: "pointer",
                  boxShadow: "0 4px 20px rgba(2,132,199,0.4)",
                  transition: "all 0.2s",
                  letterSpacing: "0.02em",
                }}
                onMouseEnter={e => e.currentTarget.style.background = "linear-gradient(135deg, #0369a1, #075985)"}
                onMouseLeave={e => e.currentTarget.style.background = "linear-gradient(135deg, #0284c7, #0369a1)"}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ MODAL PREMIUM — PAP AGUARDANDO APROVAÇÃO ═══════════════ */}
      {modalPlanoPendente && (
        <div
          style={{
            position: "fixed", inset: 0, zIndex: 600,
            background: "rgba(2,6,23,0.82)",
            backdropFilter: "blur(14px)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: "1rem",
            animation: "fadeInModal 0.25s ease",
          }}
          onClick={() => setModalPlanoPendente(false)}
        >
          <style>{`
            @keyframes fadeInModal { from { opacity:0; transform:scale(0.96); } to { opacity:1; transform:scale(1); } }
            @keyframes floatIcon { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
          `}</style>

          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: 480,
              borderRadius: "1.5rem",
              overflow: "hidden",
              background: "linear-gradient(160deg, #1a1f3a 0%, #0f1629 100%)",
              border: "1px solid rgba(245,158,11,0.3)",
              boxShadow: "0 32px 80px rgba(0,0,0,0.7), 0 0 60px rgba(245,158,11,0.08)",
            }}
          >
            {/* ── Faixa superior âmbar ── */}
            <div style={{
              background: "linear-gradient(135deg, #b45309 0%, #d97706 60%, #f59e0b 100%)",
              padding: "2rem 2rem 1.5rem",
              textAlign: "center",
              position: "relative",
              overflow: "hidden",
            }}>
              {/* círculos decorativos */}
              <div style={{ position:"absolute", top:-40, right:-40, width:140, height:140, borderRadius:"50%", background:"rgba(255,255,255,0.06)", pointerEvents:"none" }} />
              <div style={{ position:"absolute", bottom:-30, left:-30, width:100, height:100, borderRadius:"50%", background:"rgba(255,255,255,0.04)", pointerEvents:"none" }} />

              <div style={{
                width: 64, height: 64, borderRadius: "1rem",
                background: "rgba(255,255,255,0.15)",
                border: "2px solid rgba(255,255,255,0.25)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "2rem", margin: "0 auto 1rem",
                animation: "floatIcon 3s ease-in-out infinite",
              }}>⏳</div>

              <h2 style={{ fontSize: "1.2rem", fontWeight: 900, color: "#fff", letterSpacing: "-0.02em", margin: 0 }}>
                Aguardando Aprovação
              </h2>
              <p style={{ fontSize: "0.8rem", color: "rgba(254,243,199,0.85)", marginTop: "0.4rem", fontWeight: 500 }}>
                O lançamento de notas ainda não está liberado
              </p>
            </div>

            {/* ── Corpo ── */}
            <div style={{ padding: "1.75rem 2rem" }}>

              {/* Card de contexto */}
              <div style={{
                padding: "1rem 1.25rem",
                borderRadius: "0.875rem",
                background: "rgba(245,158,11,0.07)",
                border: "1px solid rgba(245,158,11,0.22)",
                marginBottom: "1.25rem",
              }}>
                <div style={{ fontSize: "0.65rem", fontWeight: 800, color: "#f59e0b", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.6rem" }}>
                  📋 Plano de avaliação
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                  {[
                    { label: "Disciplina", value: disciplinaSelecionada },
                    { label: "Turma",      value: turmaObj?.nome || "" },
                    { label: "Bimestre",   value: bimestreSelecionado },
                    { label: "Status",     value: "⏳ ENVIADO" },
                  ].map(({ label, value }) => (
                    <div key={label} style={{
                      padding: "0.55rem 0.75rem", borderRadius: "0.6rem",
                      background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)",
                    }}>
                      <div style={{ fontSize: "0.58rem", color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 2 }}>{label}</div>
                      <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#e2e8f0" }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Explicação */}
              <div style={{
                padding: "0.9rem 1.1rem",
                borderRadius: "0.875rem",
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.07)",
                marginBottom: "1.5rem",
                fontSize: "0.82rem",
                color: "#94a3b8",
                lineHeight: 1.65,
              }}>
                O Plano de Avaliação foi <strong style={{ color: "#fbbf24" }}>enviado para a Direção/Coordenação</strong> e está
                aguardando aprovação.<br /><br />
                O lançamento de notas só será liberado após a <strong style={{ color: "#e2e8f0" }}>aprovação do plano</strong>.
                Você receberá acesso automaticamente quando a direção aprovar.
                <br /><br />
                <span style={{ fontSize: "0.75rem", color: "#475569" }}>
                  💡 A coluna <strong style={{ color: "#fbbf24" }}>Prova Bimestral</strong> permanece bloqueada para edição manual
                  independentemente do status — ela é preenchida automaticamente pelo módulo Gabarito.
                </span>
              </div>

              {/* Botão fechar */}
              <button
                onClick={() => setModalPlanoPendente(false)}
                style={{
                  width: "100%", padding: "0.85rem",
                  borderRadius: "0.875rem",
                  background: "linear-gradient(135deg, #b45309, #d97706)",
                  border: "none", color: "#fff",
                  fontWeight: 800, fontSize: "0.9rem",
                  cursor: "pointer",
                  boxShadow: "0 4px 20px rgba(180,83,9,0.4)",
                  transition: "all 0.2s",
                  letterSpacing: "0.02em",
                }}
                onMouseEnter={e => e.currentTarget.style.background = "linear-gradient(135deg, #92400e, #b45309)"}
                onMouseLeave={e => e.currentTarget.style.background = "linear-gradient(135deg, #b45309, #d97706)"}
              >
                Entendido — Aguardar Aprovação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────── GRID DE AVALIAÇÃO ───────────────── */}
      {selecaoCompleta && plano && (
        <section className="bg-white rounded-2xl shadow-xl border border-gray-200 flex flex-col relative transition-all duration-500 ease-in-out">
            <div className={`${diarioFechado ? (bloqueadoPelaDirecao ? 'bg-red-900' : 'bg-emerald-800') : 'bg-slate-800'} text-white p-6 flex items-center justify-between transition-colors duration-300 rounded-t-2xl`}>
                <div>
                   <h3 className="text-xl font-bold flex items-center gap-2">
                      {diarioFechado ? (
                        <LockClosedIcon className={`w-6 h-6 ${bloqueadoPelaDirecao ? 'text-red-300' : 'text-emerald-400'}`} />
                      ) : (
                        <TableCellsIcon className="w-6 h-6 text-indigo-400" />
                      )}
                      {diarioFechado
                        ? (bloqueadoPelaDirecao ? "Edição Bloqueada pela Direção (Somente Leitura)" : "Diário Fechado (Somente Leitura)")
                        : "Lançamento de Notas"}
                   </h3>
                   <div className="flex gap-4 mt-2 text-sm text-slate-300 font-medium">
                       <span><strong className="text-white">Turma:</strong> {turmaObj?.nome || "Carregando"}</span>
                       <span><strong className="text-white">Disciplina:</strong> {disciplinaSelecionada}</span>
                       <span><strong className="text-white">Bimestre:</strong> {bimestreSelecionado}</span>
                   </div>
                   <div className="mt-1 flex items-center gap-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        diarioFechado
                          ? (bloqueadoPelaDirecao ? "bg-red-500/25 text-red-200 border border-red-400/30" : "bg-emerald-500/20 text-emerald-300")
                          : planoStatus === "APROVADO" ? "bg-blue-500/20 text-blue-300" : "bg-green-500/20 text-green-300"
                      }`}>
                        {diarioFechado ? (bloqueadoPelaDirecao ? "BLOQUEADO PELA DIREÇÃO" : "FECHADO") : `Plano ${planoStatus}`}
                      </span>
                      {!diarioFechado && alunosComNota > 0 && (
                        <span className="text-xs font-medium text-slate-400">
                          · {alunosComNota}/{alunos.length} alunos com nota
                        </span>
                      )}
                   </div>
                </div>
                <div className="flex items-center gap-3">
                    {/* BOTAO FECHAR DIARIO - dinamico: disabled / ativo / diario ja fechado */}
                    {!carregandoDados && plano && (
                      diarioFechado ? (
                        bloqueadoPelaDirecao ? (
                          <span
                            className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-bold text-xs text-red-100 border border-red-400/40 bg-red-950/50"
                            title="Bloqueado institucionalmente pela Direção"
                          >
                            <LockClosedIcon className="w-4 h-4 text-red-300" />
                            BLOQUEADO PELA DIREÇÃO
                          </span>
                        ) : (
                        /* Diario fechado pelo professor: mostrar botao de solicitar reabertura */
                        <button
                          onClick={() => setModalSolicitarReabertura(true)}
                          className="flex items-center gap-2 px-5 py-3 rounded-lg font-bold text-amber-300 border transition-all hover:scale-105 active:scale-95"
                          style={{background:"linear-gradient(135deg,rgba(245,158,11,0.12),rgba(217,119,6,0.18))",borderColor:"rgba(245,158,11,0.3)",boxShadow:"0 2px 12px rgba(245,158,11,0.15)"}}
                          title="Solicitar reabertura do diario ao Pedagogico"
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 3C9.24 3 7 5.24 7 8v1H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2V8c0-2.76-2.24-5-5-5zm0 12c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3-11V8H9V4h6z" fill="currentColor" opacity="0.4"/>
                            <circle cx="12" cy="13" r="2" fill="#f59e0b"/>
                          </svg>
                          SOLICITAR REABERTURA
                        </button>
                        )
                      ) : notasExportadas ? (
                        /* Notas exportadas: FECHAR DIARIO ativo com cadeado aberto colorido */
                        <button
                          onClick={() => setModalFechar(true)}
                          className="flex items-center gap-2 px-5 py-3 rounded-lg font-bold text-white border transition-all hover:scale-105 active:scale-95"
                          style={{background:"linear-gradient(135deg,#dc2626,#991b1b)",borderColor:"rgba(239,68,68,0.4)",boxShadow:"0 4px 18px rgba(220,38,38,0.4)"}}
                          title="Fechar o diario - as notas ficarao bloqueadas para edicao"
                        >
                          {/* Cadeado aberto colorido - convida ao clique */}
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <defs>
                              <linearGradient id="lockOpenGrad" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stopColor="#fbbf24"/>
                                <stop offset="100%" stopColor="#f87171"/>
                              </linearGradient>
                            </defs>
                            <path d="M7 13V8C7 5.24 9.24 3 12 3s5 2.24 5 5" stroke="url(#lockOpenGrad)" strokeWidth="2" strokeLinecap="round" fill="none"/>
                            <rect x="3" y="11" width="18" height="11" rx="2" fill="url(#lockOpenGrad)" opacity="0.9"/>
                            <circle cx="12" cy="17" r="2" fill="white"/>
                            <line x1="12" y1="17" x2="12" y2="20" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                          FECHAR DIARIO
                        </button>
                      ) : (
                        /* Default: disabled com cadeado fechado cinza */
                        <button
                          disabled
                          className="flex items-center gap-2 px-5 py-3 rounded-lg font-bold border cursor-not-allowed"
                          style={{background:"rgba(255,255,255,0.03)",borderColor:"rgba(255,255,255,0.08)",color:"rgba(148,163,184,0.5)",opacity:0.55}}
                          title="Exporte as notas primeiro para habilitar o fechamento do diario"
                        >
                          {/* Cadeado fechado neutro */}
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M7 11V8a5 5 0 0 1 10 0v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/>
                            <rect x="3" y="11" width="18" height="11" rx="2" fill="currentColor" opacity="0.3"/>
                            <circle cx="12" cy="17" r="1.5" fill="currentColor" opacity="0.6"/>
                          </svg>
                          FECHAR DIARIO
                        </button>
                      )
                    )}

                    {/* BOTÃO SALVAR */}
                    {!carregandoDados && plano && !diarioFechado && (
                        <button
                          onClick={salvarAvaliacoes}
                          disabled={salvando}
                          className="flex items-center gap-2 px-6 py-3 rounded-lg bg-green-500 hover:bg-green-400 font-bold text-slate-900 shadow-lg transition-all active:scale-95 disabled:opacity-50"
                        >
                            <CheckCircleIcon className="w-5 h-5" />
                            {salvando ? "SALVANDO..." : "SALVAR DIÁRIO"}
                        </button>
                    )}
                     {/* BOTAO EXPORTAR BOLETIM - ativo, redireciona conforme estado */}
                     {!carregandoDados && plano && !diarioFechado && (
                         <button
                           onClick={handleClickExportarBoletim}
                            className="flex items-center gap-2 px-5 py-3 rounded-lg font-bold text-white border relative transition-all duration-200"
                           style={{
                             background: todasNotasLancadas
                               ? "linear-gradient(135deg, #7c3aed, #4f46e5)"
                               : "linear-gradient(135deg, rgba(139,92,246,0.35), rgba(99,102,241,0.35))",
                             borderColor: todasNotasLancadas ? "rgba(167,139,250,0.5)" : "rgba(139,92,246,0.2)",
                             boxShadow: todasNotasLancadas ? "0 4px 14px rgba(124,58,237,0.4)" : "none",
                           }}
                           title={todasNotasLancadas ? "Todas as notas lancadas" : "Ha notas pendentes - clique para ver"}
                         >
                             <ArrowDownTrayIcon className="w-5 h-5" />
                             EXPORTAR BOLETIM
                              {!todasNotasLancadas && (() => { const total = colunasPendentes.reduce((acc,c)=>acc+c.faltando,0); return total > 0 ? (
                                <span style={{position:"absolute",top:"-10px",right:"-10px",background:"#f59e0b",color:"#1e293b",fontSize:"11px",fontWeight:900,minWidth:"22px",height:"22px",padding:"0 5px",borderRadius:"999px",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 2px 8px rgba(0,0,0,0.3)",zIndex:10,whiteSpace:"nowrap",lineHeight:1}}>
                                  {total}
                                </span>
                              ) : null; })()}
                         </button>
                     )}
                </div>
            </div>

            <div className="flex-1 w-full bg-gray-50 relative min-h-[300px]">
                {carregandoDados ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
                       <div className="flex flex-col items-center gap-3">
                           <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                           <span className="text-sm font-bold text-gray-500">Montando Diário...</span>
                       </div>
                    </div>
                ) : (
                    <div className="overflow-x-auto w-full p-0">
                        <table className="w-full text-left border-collapse whitespace-nowrap">
                            <thead className="bg-slate-100 text-slate-600 sticky top-0 z-20 shadow-sm shadow-slate-200">
                                <tr>
                                    <th rowSpan={2} className="px-6 py-4 font-bold border-b border-r border-slate-200 w-10 text-center">Nº</th>
                                    <th rowSpan={2} className="px-6 py-4 font-bold border-b border-r border-slate-200 bg-slate-100 sticky left-0 z-30 min-w-[250px] shadow-sm">Estudante</th>

                                     {/* CABEÇALHO 1 - Títulos das Atividades */}
                                     {(Array.isArray(plano.itens) ? plano.itens : JSON.parse(plano.itens || "[]")).map((item, idx) => {
                                       const dataExibir = item.data_inicio ? String(item.data_inicio).slice(0, 10) : null;
                                       const dataFormatada = dataExibir
                                         ? new Date(dataExibir + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
                                         : null;
                                       const podeEditar = !diarioFechado;
                                       const isExtra = !!item.ponto_extra || !!item.eh_ponto_extra || item.tipo_avaliacao === "Ponto Extra";
                                       const isRcAtivo = !!rcAtivo[idx];
                                       const isRcpAtivo = !!rcpAtivo[idx];

                                       const btnData = (
                                         <button
                                           onClick={() => { if (!podeEditar) return; setDataEditTemp(dataExibir || ""); setModalDataItem({ itemId: item.id, itemIdx: idx, atividade: item.atividade, dataAtual: dataExibir }); }}
                                           title={podeEditar ? "Clique para definir a data" : "Diário fechado"}
                                           style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 3, fontSize: "0.62rem", fontWeight: 700, color: isExtra ? "#b45309" : dataFormatada ? "#1d4ed8" : "#94a3b8", background: isExtra ? "rgba(245,158,11,0.1)" : dataFormatada ? "rgba(59,130,246,0.1)" : "rgba(148,163,184,0.1)", border: "1px dashed " + (isExtra ? "rgba(245,158,11,0.5)" : dataFormatada ? "rgba(59,130,246,0.4)" : "rgba(148,163,184,0.4)"), borderRadius: "0.3rem", padding: "1px 5px", cursor: podeEditar ? "pointer" : "default", width: "100%", transition: "all 0.15s" }}
                                         >
                                           {"\uD83D\uDCC5"} {dataFormatada || "+ data"}
                                         </button>
                                       );
                                       return (
                                         <th key={idx} colSpan={Number(item.oportunidades) || 1} className={`px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider border-b border-r ${
                                           isExtra
                                             ? "text-amber-800 border-amber-200 bg-amber-50/70"
                                             : "text-indigo-800 border-indigo-100 bg-indigo-50/50"
                                         }`}>
                                           {item.atividade}
                                           <div className={`text-[10px] font-semibold lowercase mt-0.5 ${isExtra ? "text-amber-600" : "text-indigo-500"}`}>
                                             (Max: {item.nota_total} pts)
                                           </div>
                                           {isExtra ? (
                                             <div className="flex flex-col items-center justify-center gap-1 mt-1 w-full">
                                               {btnData}
                                               <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs">
                                                 ★ Ponto Extra
                                               </span>
                                             </div>
                                           ) : item.fixo_direcao ? (
                                             <div className="flex flex-col items-center justify-center gap-1 mt-1">
                                               {btnData}
                                               {!diarioFechado && (
                                                 <button
                                                   onClick={() => setModalAEE({ item, itemIdx: idx })}
                                                   title="Lançar nota manual para alunos com Atendimento Diferencial (AEE)"
                                                   style={{ fontSize: "0.55rem", padding: "2px 6px", borderRadius: "4px", backgroundColor: "#fef3c7", border: "1px solid #f59e0b", color: "#b45309", cursor: "pointer", fontWeight: "bold" }}
                                                 >
                                                   Lançar AEE
                                                 </button>
                                               )}
                                             </div>
                                           ) : (
                                             <div className="flex flex-col items-center justify-center gap-1 mt-1 w-full">
                                               {btnData}
                                               {!diarioFechado && (
                                                 <div className="flex items-center justify-center gap-1 w-full mt-0.5">
                                                   {/* Botão Editar Data (ícone lápis) */}
                                                   <button
                                                     onClick={() => {
                                                       if (!podeEditar) return;
                                                       setDataEditTemp(dataExibir || "");
                                                       setModalDataItem({ itemId: item.id, itemIdx: idx, atividade: item.atividade, dataAtual: dataExibir });
                                                     }}
                                                     title="Editar data da avaliação"
                                                     className="px-1.5 py-0.5 rounded border transition-all text-slate-500 hover:text-indigo-600 bg-white hover:bg-slate-50 border-slate-300 shadow-2xs"
                                                     style={{ fontSize: "9px", lineHeight: 1.1 }}
                                                   >
                                                     ✏️
                                                   </button>

                                                   {/* Botão RC (Recuperação Contínua) */}
                                                   <button
                                                     onClick={() => toggleRC(idx)}
                                                     title={isRcAtivo ? "Ocultar Recuperação Contínua (RC)" : "Ativar Recuperação Contínua (RC)"}
                                                     className={`px-2 py-0.5 rounded text-[10px] font-black transition-all border shadow-2xs cursor-pointer ${
                                                       isRcAtivo
                                                         ? "bg-cyan-600 text-white border-cyan-600 ring-1 ring-cyan-400"
                                                         : "bg-white text-cyan-700 border-cyan-300 hover:bg-cyan-50"
                                                     }`}
                                                   >
                                                     RC
                                                   </button>

                                                   {/* Botão RCp (Recuperação Compensatória) */}
                                                   <button
                                                     onClick={() => toggleRCp(idx)}
                                                     title={isRcpAtivo ? "Ocultar Recuperação Compensatória (RCp)" : "Ativar Recuperação Compensatória (RCp)"}
                                                     className={`px-1.5 py-0.5 rounded text-[10px] font-black transition-all border shadow-2xs cursor-pointer ${
                                                       isRcpAtivo
                                                         ? "bg-sky-700 text-white border-sky-700 ring-1 ring-sky-400"
                                                         : "bg-white text-sky-700 border-sky-300 hover:bg-sky-50"
                                                     }`}
                                                   >
                                                     RCp
                                                   </button>
                                                 </div>
                                               )}
                                             </div>
                                           )}
                                         </th>
                                       );
                                     })}

                                    <th rowSpan={2} className="px-6 py-4 font-black uppercase tracking-widest text-center border-b border-slate-200 text-slate-800 bg-slate-200 min-w-[120px]">TOTAL</th>
                                </tr>
                                <tr>
                                     {/* CABEÇALHO 2 - Oportunidades detalhadas */}
                                     {columns.map((col, idx) => {
                                         const isExtraCol = !!col.ponto_extra;
                                         const isRcCol = !isExtraCol && !isItemFixoDirecao(col.itemIdx) && !!rcAtivo[col.itemIdx];
                                         const isRcpCol = !isExtraCol && !isItemFixoDirecao(col.itemIdx) && !isRcCol && !!rcpAtivo[col.itemIdx];
                                         return (
                                         <th key={`sub_${idx}`} className={`px-2 py-2 text-center text-xs font-bold border-b border-r transition-all ${
                                           isExtraCol ? "border-amber-200 bg-amber-50/40 text-amber-800 min-w-[90px]" : "border-slate-200 text-slate-500 " + ((isRcCol || isRcpCol) ? "min-w-[170px]" : "min-w-[80px]")
                                         }`}>
                                             <div className="flex flex-col items-center justify-center">
                                                {isRcCol ? (
                                                  <div className="flex items-center justify-center gap-2 text-[11px] font-bold text-cyan-800">
                                                    <span>{col.freqTotal > 1 ? `#${col.opIdx + 1}` : "Nota"}</span>
                                                    <span className="text-[9px] text-cyan-600 font-normal">/</span>
                                                    <span className="text-[10px] text-cyan-700 font-black">RC</span>
                                                  </div>
                                                ) : isRcpCol ? (
                                                  <div className="flex items-center justify-center gap-2 text-[11px] font-bold text-sky-800">
                                                    <span>{col.freqTotal > 1 ? `#${col.opIdx + 1}` : "Nota"}</span>
                                                    <span className="text-[9px] text-sky-600 font-normal">/</span>
                                                    <span className="text-[10px] text-sky-700 font-black">RCp</span>
                                                  </div>
                                                ) : isExtraCol ? (
                                                  <span className="text-amber-800 font-black flex items-center gap-0.5" title={`Ponto Extra: Max ${col.maxVal} (limitado a 10 no total bimestral)`}>
                                                    ★ Extra
                                                  </span>
                                                ) : (
                                                  <span title={`Valor máximo para este item: ${col.maxVal}`}>{col.label}</span>
                                                )}
                                                {col.freqTotal > 1 && !isRcCol && !isRcpCol && !isExtraCol && <span className="text-[10px] text-slate-400 font-normal">v. {col.maxVal.toFixed(1)}</span>}
                                             </div>
                                         </th>
                                         );
                                     })}
                                </tr>
                            </thead>
                            <tbody>
                                {alunos.length === 0 ? (
                                    <tr>
                                        <td colSpan={columns.length + 3} className="p-8 text-center text-gray-400 font-medium">
                                            Nenhum aluno matriculado nesta turma.
                                        </td>
                                    </tr>
                                ) : (
                                    alunos.map((aluno, index) => {
                                        const total = calcularTotalAluno(aluno.id);
                                        const percentage = (total / 10) * 100;

                                        return (
                                        <tr key={aluno.id} className={`hover:bg-indigo-50/30 transition-colors border-b border-slate-100 group ${diarioFechado ? 'opacity-90' : ''}`}>
                                            <td className="px-6 py-3 text-center text-sm font-semibold text-slate-400">{index + 1}</td>
                                            <td className="px-6 py-3 font-bold text-slate-700 sticky left-0 bg-white group-hover:bg-indigo-50/30 transition-colors border-r border-slate-100 z-10 flex flex-col">
                                                <span className="font-bold text-slate-800 uppercase">{aluno.nome}</span>
                                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                                    <span className="text-xs font-medium text-slate-400">Mat: {aluno.matricula || "---"}</span>
                                                    {aluno.turma_origem_nome && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                                                            Origem: {aluno.turma_origem_nome}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* CÉLULAS DE INPUT */}
                                             {columns.map((col, i) => {
                                                const key = getNotaKey(aluno.id, col.itemIdx, col.opIdx);
                                                const val = notas[key];
                                                const cor = coresCelulas[key];
                                                const isGabaritoVazio = isItemFixoDirecao(col.itemIdx) && (val === undefined || val === null || val === "") && !ausentesSet.has(key);
                                                const cellBloqueada = diarioFechado;
                                                const isFocused = focusedKey === key;
                                                const isAusente = ausentesSet.has(key);

                                                let displayVal = "";
                                                if (isGabaritoVazio && tempGabarito[key] !== undefined) {
                                                  // Célula de gabarito vazia: exibe o que o professor está digitando
                                                  displayVal = tempGabarito[key];
                                                } else if (!isAusente && val !== undefined && val !== null && val !== "") {
                                                  if (isFocused) {
                                                    displayVal = String(val).replace(".", ",");
                                                  } else {
                                                    const numV = Number(val);
                                                    displayVal = isNaN(numV) ? "" : numV.toFixed(2).replace(".", ",");
                                                  }
                                                }

                                                const bgClass =
                                                   isAusente ? "bg-red-50" :
                                                   cor === "red" ? "bg-red-200 text-red-900" :
                                                   cor === "yellow" ? "bg-yellow-200 text-yellow-900" :
                                                   cor === "green" ? "bg-green-200 text-green-900" :
                                                   "bg-transparent text-indigo-900";

                                                  const isExtraCol = !!col.ponto_extra;
                                                  const isRcAtivoCol = !isExtraCol && !isItemFixoDirecao(col.itemIdx) && !!rcAtivo[col.itemIdx];
                                                  const rcOpIdx = getRcOpIdx(col.opIdx, col.freqTotal);
                                                   const keyRC = getKeyRC(aluno.id, col.itemIdx, col.opIdx, col.freqTotal);
                                                  const valRC = notas[keyRC] ?? (col.freqTotal === 1 ? notas[getNotaKey(aluno.id, col.itemIdx, 100)] : undefined);
                                                  const isFocusedRC = focusedKey === keyRC;
                                                  const isAusenteRC = ausentesSet.has(keyRC);

                                                  let displayValRC = "";
                                                  if (!isAusenteRC && valRC !== undefined && valRC !== null && valRC !== "") {
                                                    if (isFocusedRC) {
                                                      displayValRC = String(valRC).replace(".", ",");
                                                    } else {
                                                      const numRC = Number(valRC);
                                                      displayValRC = isNaN(numRC) ? "" : numRC.toFixed(2).replace(".", ",");
                                                    }
                                                  }

                                                  const isRcpAtivoCol = !isExtraCol && !isItemFixoDirecao(col.itemIdx) && !isRcAtivoCol && !!rcpAtivo[col.itemIdx];
                                                  const rcpOpIdx = getRcpOpIdx(col.opIdx, col.freqTotal);
                                                   const keyRCp = getKeyRCp(aluno.id, col.itemIdx, col.opIdx, col.freqTotal);
                                                  const valRCp = notas[keyRCp] ?? (col.freqTotal === 1 ? notas[getNotaKey(aluno.id, col.itemIdx, 200)] : undefined);
                                                  const isFocusedRCp = focusedKey === keyRCp;
                                                  const isAusenteRCp = ausentesSet.has(keyRCp);

                                                  let displayValRCp = "";
                                                  if (!isAusenteRCp && valRCp !== undefined && valRCp !== null && valRCp !== "") {
                                                    if (isFocusedRCp) {
                                                      displayValRCp = String(valRCp).replace(".", ",");
                                                    } else {
                                                      const numRCp = Number(valRCp);
                                                      displayValRCp = isNaN(numRCp) ? "" : numRCp.toFixed(2).replace(".", ",");
                                                    }
                                                  }

                                                  return (
                                                  <td
                                                     key={`cell_${i}`}
                                                     onContextMenu={(e) => !isAusente && !isItemFixoDirecao(col.itemIdx) && !isExtraCol && handleContextMenu(e, aluno.id, col.itemIdx, col.opIdx, col.maxVal)}
                                                     className={`px-1 py-1 border-r border-slate-100 text-center relative group/cell transition-colors duration-300 ${isAusente ? "bg-red-50" : cor === "red" ? "bg-red-100" : cor === "yellow" ? "bg-yellow-100" : cor === "green" ? "bg-green-100" : isExtraCol ? "bg-amber-50/25" : ""} ${cellBloqueada && !isAusente ? "bg-amber-50/40" : ""}`}
                                                   >
                                                      {isRcpAtivoCol ? (
                                                        /* Modo RCp Ativo:
                                                           1) Aluno Ausente (código 1234): [ ✕ ausente ] [ RCp ] [ Input editável RCp ]
                                                           2) Aluno com Nota: [ Nota Original ] [ RCp ] [ Campo Bloqueado Vazio ]
                                                           3) Aluno com (-): Não recebe campo extra, permanece input normal único
                                                        */
                                                        isAusente ? (
                                                          <div className="flex items-center justify-center gap-1.5 px-1 py-0.5">
                                                            {/* Indicador Ausente à esquerda */}
                                                            <div
                                                              className="flex-1 min-w-[52px] py-1.5 px-1 bg-red-100/80 border border-red-300 rounded-lg flex items-center justify-center gap-1 text-red-700 cursor-pointer select-none shadow-2xs hover:bg-red-200 transition-colors"
                                                              title="Aluno ausente nesta avaliação (código 1234). Clique para remover ausência."
                                                              onClick={() => {
                                                                if (!cellBloqueada) {
                                                                  setAusentesSet(prev => { const s = new Set(prev); s.delete(key); return s; });
                                                                  setCoresCelulas(prev => { const c = { ...prev }; delete c[key]; return c; });
                                                                  setNotas(prev => { const n = { ...prev }; delete n[key]; return n; });
                                                                }
                                                              }}
                                                            >
                                                              <span className="font-black text-xs">✕</span>
                                                              <span className="text-[9px] font-black uppercase tracking-tight">ausente</span>
                                                            </div>

                                                            {/* Separador RCp */}
                                                            <span className="text-[9px] font-black text-sky-800 bg-sky-100 border border-sky-300 px-1 py-1 rounded select-none shadow-2xs">
                                                              RCp
                                                            </span>

                                                            {/* Campo de Nota RCp (APTO A RECEBER NOTA) */}
                                                            <div className="flex-1 min-w-[52px] relative">
                                                              <input
                                                                type="text"
                                                                inputMode="decimal"
                                                                value={displayValRCp}
                                                                onChange={(e) => handleNotaChange(aluno.id, col.itemIdx, rcpOpIdx, col.maxVal, e.target.value)}
                                                                onFocus={() => setFocusedKey(keyRCp)}
                                                                onBlur={() => handleNotaBlur(aluno.id, col.itemIdx, rcpOpIdx, col.maxVal)}
                                                                readOnly={diarioFechado}
                                                                tabIndex={diarioFechado ? -1 : 0}
                                                                placeholder="-"
                                                                title={`Nota de Recuperação Compensatória (Max: ${col.maxVal})`}
                                                                className={`w-full text-center py-2 text-xs font-bold border border-sky-300 rounded-lg outline-none transition-all shadow-2xs focus:border-sky-500 focus:ring-1 focus:ring-sky-500 bg-sky-50/70 text-sky-900 ${
                                                                  isAusenteRCp ? "bg-red-50 text-red-700" : ""
                                                                }`}
                                                             />
                                                            </div>
                                                          </div>
                                                        ) : (val !== undefined && val !== null && val !== "") ? (
                                                          <div className="flex items-center justify-center gap-1.5 px-1 py-0.5">
                                                            {/* Campo 1: Nota Original */}
                                                            <div className="flex-1 min-w-[52px] relative">
                                                              <input
                                                                type="text"
                                                                inputMode="decimal"
                                                                value={displayVal}
                                                                onChange={(e) => handleNotaChange(aluno.id, col.itemIdx, col.opIdx, col.maxVal, e.target.value)}
                                                                onFocus={() => setFocusedKey(key)}
                                                                onBlur={() => handleNotaBlur(aluno.id, col.itemIdx, col.opIdx, col.maxVal)}
                                                                readOnly={cellBloqueada}
                                                                tabIndex={cellBloqueada ? -1 : 0}
                                                                placeholder="-"
                                                                title={`Nota original (Max: ${col.maxVal})`}
                                                                className={`w-full text-center py-2 text-xs font-bold border border-slate-200 rounded-lg outline-none transition-all shadow-2xs focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 ${bgClass}`}
                                                              />
                                                            </div>

                                                            {/* Separador RCp */}
                                                            <span className="text-[9px] font-black text-slate-400 bg-slate-100 border border-slate-200 px-1 py-1 rounded select-none shadow-2xs">
                                                              RCp
                                                            </span>

                                                            {/* Campo 2: Bloqueado Vazio */}
                                                            <div className="flex-1 min-w-[52px] relative">
                                                              <input
                                                                type="text"
                                                                value=""
                                                                readOnly
                                                                disabled
                                                                tabIndex={-1}
                                                                placeholder="-"
                                                                title="Aluno realizou a avaliação regular. Campo de RCp bloqueado para presentes."
                                                                className="w-full text-center py-2 text-xs font-bold border border-slate-200 rounded-lg outline-none bg-slate-100 text-slate-400 cursor-not-allowed shadow-2xs"
                                                              />
                                                            </div>
                                                          </div>
                                                        ) : (
                                                          /* Aluno com traço (-) -> Permanece input normal único */
                                                          <>
                                                            <input
                                                              type="text"
                                                              inputMode="decimal"
                                                              value={displayVal}
                                                              onChange={(e) => handleNotaChange(aluno.id, col.itemIdx, col.opIdx, col.maxVal, e.target.value)}
                                                              onFocus={() => setFocusedKey(key)}
                                                              onBlur={() => handleNotaBlur(aluno.id, col.itemIdx, col.opIdx, col.maxVal)}
                                                              readOnly={cellBloqueada}
                                                              tabIndex={cellBloqueada ? -1 : 0}
                                                              placeholder="-"
                                                              className={`w-full text-center py-2.5 font-bold border border-transparent rounded-lg outline-none transition-all ${bgClass}`}
                                                            />
                                                            {!cellBloqueada && !isItemFixoDirecao(col.itemIdx) && (
                                                              <div className="absolute opacity-0 group-hover/cell:opacity-100 -top-8 left-1/2 transform -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded z-50">
                                                                Max: {col.maxVal}
                                                              </div>
                                                            )}
                                                          </>
                                                        )
                                                      ) : isAusente ? (
                                                        <div className="flex flex-col items-center justify-center py-2 cursor-pointer group/ausente select-none"
                                                             title="Aluno ausente (codigo 1234)"
                                                             onClick={() => { if (!cellBloqueada) { setAusentesSet(prev=>{const s=new Set(prev);s.delete(key);return s;}); setCoresCelulas(prev=>{const c={...prev};delete c[key];return c;}); setNotas(prev=>{const n={...prev};delete n[key];return n;}); } }}>
                                                          <span className="text-red-600 font-black text-lg leading-none">X</span>
                                                          <span className="text-red-400 text-[9px] font-bold mt-0.5">ausente</span>
                                                        </div>
                                                      ) : isRcAtivoCol ? (
                                                        /* Modo RC Ativo: Dual Input [ Nota Original ] [ RC ] [ Nota RC ] */
                                                        <div className="flex items-center justify-center gap-1.5 px-1 py-0.5">
                                                          {/* Campo 1: Nota Original */}
                                                          <div className="flex-1 min-w-[52px] relative">
                                                            <input
                                                              type="text"
                                                              inputMode="decimal"
                                                              value={displayVal}
                                                              onChange={(e) => handleNotaChange(aluno.id, col.itemIdx, col.opIdx, col.maxVal, e.target.value)}
                                                              onFocus={() => setFocusedKey(key)}
                                                              onBlur={() => handleNotaBlur(aluno.id, col.itemIdx, col.opIdx, col.maxVal)}
                                                              readOnly={cellBloqueada}
                                                              tabIndex={cellBloqueada ? -1 : 0}
                                                              placeholder="-"
                                                              title={`Nota original (Max: ${col.maxVal})`}
                                                              className={`w-full text-center py-2 text-xs font-bold border border-slate-200 rounded-lg outline-none transition-all shadow-2xs focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 ${bgClass}`}
                                                            />
                                                          </div>

                                                          {/* Separador RC */}
                                                          <span className="text-[9px] font-black text-cyan-700 bg-cyan-100/80 border border-cyan-300 px-1 py-1 rounded select-none shadow-2xs">
                                                            RC
                                                          </span>

                                                          {/* Campo 2: Nota RC */}
                                                          <div className="flex-1 min-w-[52px] relative">
                                                            <input
                                                              type="text"
                                                              inputMode="decimal"
                                                              value={displayValRC}
                                                              onChange={(e) => handleNotaChange(aluno.id, col.itemIdx, rcOpIdx, col.maxVal, e.target.value)}
                                                              onFocus={() => setFocusedKey(keyRC)}
                                                              onBlur={() => handleNotaBlur(aluno.id, col.itemIdx, rcOpIdx, col.maxVal)}
                                                              readOnly={diarioFechado}
                                                              tabIndex={diarioFechado ? -1 : 0}
                                                              placeholder="-"
                                                              title={`Nota de Recuperação Contínua (Max: ${col.maxVal})`}
                                                              className={`w-full text-center py-2 text-xs font-bold border border-cyan-200 rounded-lg outline-none transition-all shadow-2xs focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 bg-cyan-50/50 text-cyan-900 ${
                                                                isAusenteRC ? "bg-red-50 text-red-700" : ""
                                                              }`}
                                                            />
                                                          </div>
                                                        </div>
                                                      ) : (<>
                                                         <input type="text" inputMode="decimal" value={displayVal}
                                                           onChange={(e)=>handleNotaChange(aluno.id,col.itemIdx,col.opIdx,col.maxVal,e.target.value)}
                                                           onFocus={()=>setFocusedKey(key)} onBlur={()=>handleNotaBlur(aluno.id,col.itemIdx,col.opIdx,col.maxVal)}
                                                           readOnly={cellBloqueada} tabIndex={cellBloqueada?-1:0} placeholder="-"
                                                           title={isExtraCol ? `Ponto Extra (Max: ${col.maxVal} - Limitado ao teto de 10 no bimestre)` : undefined}
                                                           className={`w-full text-center py-2.5 font-bold border rounded-lg outline-none transition-all ${
                                                             isExtraCol
                                                               ? "border-amber-200/80 focus:border-amber-500 focus:ring-1 focus:ring-amber-300 text-amber-900 bg-amber-50/40"
                                                               : "border-transparent " + bgClass
                                                           }`}/>
                                                         {/* Tooltip: célula bloqueada com nota importada */}
                                                         {cellBloqueada&&!diarioFechado&&!isGabaritoVazio&&(
                                                           <div className="absolute opacity-0 group-hover/cell:opacity-100 -top-8 left-1/2 transform -translate-x-1/2 bg-amber-700 text-white text-[10px] px-2 py-1 rounded z-50 whitespace-nowrap">
                                                             Preenchido via Gabarito
                                                           </div>
                                                         )}
                                                         {/* Hint: célula de gabarito vazia — só aceita 1234 */}
                                                         {!cellBloqueada&&isItemFixoDirecao(col.itemIdx)&&(
                                                           <div className="absolute opacity-0 group-hover/cell:opacity-100 -top-8 left-1/2 transform -translate-x-1/2 bg-cyan-700 text-white text-[10px] px-2 py-1 rounded z-50 whitespace-nowrap">
                                                             Digite 1234 para ausente
                                                           </div>
                                                         )}
                                                         {/* Tooltip: max val em células normais ou extra */}
                                                         {!cellBloqueada&&!isItemFixoDirecao(col.itemIdx)&&(
                                                           <div className="absolute opacity-0 group-hover/cell:opacity-100 -top-8 left-1/2 transform -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded z-50 whitespace-nowrap">
                                                             {isExtraCol ? `★ Extra (Max: ${col.maxVal})` : `Max: ${col.maxVal}`}
                                                           </div>
                                                         )}
                                                      </>)}
                                                 </td>
                                             )})}

                                             {/* CÉLULA TOTAL (Readonly) */}
                                            <td className="px-6 py-3 text-center border-l-2 border-slate-200 bg-slate-50/50">
                                                <div className="flex flex-col items-center">
                                                    <span className={`text-lg font-black ${
                                                        Number(total) >= 6 ? 'text-green-600' :
                                                        Number(total) >= 4 ? 'text-orange-500' : 'text-red-600'
                                                    }`}>
                                                         {String(Number(total).toFixed(2)).replace(".", ",")}
                                                    </span>
                                                    <div className="w-16 h-1 bg-slate-200 rounded-full mt-1 overflow-hidden">
                                                        <div
                                                          className={`h-full rounded-full transition-all duration-700 ease-out ${
                                                              Number(total) >= 6 ? 'bg-green-500' :
                                                              Number(total) >= 4 ? 'bg-orange-500' : 'bg-red-500'
                                                          }`}
                                                          style={{ width: `${Math.min(percentage, 100)}%` }}
                                                        ></div>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <div className="bg-slate-50 border-t border-slate-200 p-4 flex items-center justify-between text-xs text-slate-500 font-medium rounded-b-2xl">
                {diarioFechado ? (
                  bloqueadoPelaDirecao ? (
                    <span className="flex items-center gap-1.5 text-red-600 font-bold">
                      <LockClosedIcon className="w-4 h-4" /> Edição bloqueada pela Direção. Todas as colunas estão em modo somente leitura.
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-emerald-600 font-bold">
                      <LockClosedIcon className="w-4 h-4" /> Diário fechado. Notas exportadas para o boletim.
                    </span>
                  )
                ) : avaliacaoPadrao ? (
                  <span className="flex items-center gap-1.5 text-amber-600 font-bold">
                    <LockClosedIcon className="w-4 h-4" /> Avaliação padronizada: coluna "Prova Bimestral" bloqueada (preenchida via Gabarito). Demais colunas editáveis.
                  </span>
                ) : (
                  <span>Pressione <strong>Tab</strong> ou use as setas para navegar rapidamente pelas células. <strong className="text-indigo-600">Dica: Clique com o botão direito</strong> em qualquer célula para dar nota rápida por cores.</span>
                )}
                <span className="flex items-center gap-1.5"><DocumentCheckIcon className="w-4 h-4"/> Os dados são salvos separadamente por bimestre.</span>
            </div>
        </section>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: AVISO NOTA ZERO                                         */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalZero && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center" style={{background:"rgba(0,0,0,0.7)",backdropFilter:"blur(8px)"}} onClick={()=>setModalZero(null)}>
          <div onClick={e=>e.stopPropagation()} className="w-full max-w-md mx-4 rounded-2xl overflow-hidden shadow-2xl" style={{background:"linear-gradient(145deg,#1e1b4b,#312e81)"}}>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl" style={{background:"rgba(251,191,36,0.2)"}}>⚠️</div>
                <div>
                  <div className="text-white font-black text-lg">Nota Zero Registrada</div>
                  <div className="text-indigo-300 text-sm font-medium">Este aluno recebeu 0,00</div>
                </div>
              </div>
              <div className="rounded-xl p-4 mb-5" style={{background:"rgba(255,255,255,0.06)"}}>
                <p className="text-slate-200 text-sm leading-relaxed">Se o aluno <strong className="text-white">não entregou, faltou ou não teve outra oportunidade</strong>, use o código <strong className="text-amber-300 text-base">1234</strong> para registrar como ausência — isso diferencia quem faltou de quem realizou e errou tudo.</p>
                <p className="text-slate-400 text-xs mt-2">O código 1234 salva <strong>zero no banco</strong> (sem prejuízo nos cálculos) e exibe um <strong className="text-red-400">✕ vermelho</strong> para sua identificação visual.</p>
              </div>
              <div className="flex gap-3">
                <button onClick={()=>{
                  if(modalZero){const{key,alunoId,itemIdx,opIdx}=modalZero; setNotas(p=>({...p,[key]:0})); setAusentesSet(p=>new Set([...p,key])); setCoresCelulas(p=>({...p,[key]:"ausente"}));} setModalZero(null);
                }} className="flex-1 py-3 rounded-xl font-bold text-sm transition-all" style={{background:"rgba(239,68,68,0.15)",color:"#fca5a5",border:"1px solid rgba(239,68,68,0.3)"}}>
                  ✕ Registrar como Ausência (1234)
                </button>
                <button onClick={()=>setModalZero(null)} className="flex-1 py-3 rounded-xl font-bold text-sm transition-all" style={{background:"rgba(99,102,241,0.2)",color:"#a5b4fc",border:"1px solid rgba(99,102,241,0.3)"}}>
                  Manter Nota 0,00
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: DATA DA PROVA BIMESTRAL FALTANDO                        */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalDataBimestralFaltando && (
        <div
          className="fixed inset-0 z-[300] flex items-center justify-center"
          style={{ background: "rgba(2,6,23,0.78)", backdropFilter: "blur(10px)" }}
          onClick={() => !salvandoDataBimestral && setModalDataBimestralFaltando(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md mx-4 rounded-2xl overflow-hidden shadow-2xl"
            style={{
              background: "linear-gradient(155deg, #1e293b 0%, #0f172a 100%)",
              border: "1px solid rgba(245,158,11,0.35)",
              boxShadow: "0 28px 68px rgba(0,0,0,0.65)",
            }}
          >
            {/* Header */}
            <div
              className="p-5 flex items-center gap-3.5"
              style={{
                background: "linear-gradient(135deg, rgba(245,158,11,0.18), rgba(217,119,6,0.08))",
                borderBottom: "1px solid rgba(245,158,11,0.2)",
              }}
            >
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                style={{ background: "rgba(245,158,11,0.2)", border: "1px solid rgba(245,158,11,0.35)" }}
              >
                📅
              </div>
              <div>
                <div className="text-white font-black text-base leading-tight">
                  Data da Prova Bimestral Pendente
                </div>
                <div className="text-amber-400 text-xs font-semibold mt-0.5">
                  Requisito obrigatório antes de exportar ao boletim
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              <div
                className="rounded-xl p-3.5 text-xs leading-relaxed"
                style={{
                  background: "rgba(245,158,11,0.08)",
                  border: "1px solid rgba(245,158,11,0.22)",
                  color: "#fde68a",
                }}
              >
                Para exportar as notas para o boletim, é necessário informar a{" "}
                <strong className="text-white">data de realização da Prova Bimestral</strong>{" "}
                (exigida no registro oficial do diário).
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Informe a data de realização da Prova Bimestral
                </label>
                <input
                  type="date"
                  value={dataBimestralTemp}
                  onChange={e => setDataBimestralTemp(e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-base font-bold outline-none transition-all"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(245,158,11,0.4)",
                    color: "#f8fafc",
                  }}
                />
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                  Você também pode alterar essa data a qualquer momento clicando no botão{" "}
                  <strong className="text-amber-300">📅 + data</strong> no cabeçalho da coluna Prova Bimestral.
                </p>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => setModalDataBimestralFaltando(false)}
                  disabled={salvandoDataBimestral}
                  className="flex-1 py-3 rounded-xl font-bold text-sm transition-all cursor-pointer"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    color: "#94a3b8",
                    border: "1px solid rgba(255,255,255,0.12)",
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={salvarDataBimestralEContinuar}
                  disabled={salvandoDataBimestral || !dataBimestralTemp}
                  className="px-5 py-3 rounded-xl font-bold text-white text-sm transition-all"
                  style={{
                    flex: 2,
                    background:
                      salvandoDataBimestral || !dataBimestralTemp
                        ? "rgba(245,158,11,0.25)"
                        : "linear-gradient(135deg, #d97706, #b45309)",
                    boxShadow:
                      !salvandoDataBimestral && dataBimestralTemp
                        ? "0 4px 14px rgba(217,119,6,0.4)"
                        : "none",
                    cursor: salvandoDataBimestral || !dataBimestralTemp ? "not-allowed" : "pointer",
                    opacity: salvandoDataBimestral || !dataBimestralTemp ? 0.6 : 1,
                  }}
                >
                  {salvandoDataBimestral ? "Salvando..." : "📅 Salvar Data e Exportar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: NOTAS PENDENTES (clicou exportar sem todas as notas)    */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalNotasPendentes && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center" style={{background:"rgba(0,0,0,0.75)",backdropFilter:"blur(8px)"}} onClick={()=>setModalNotasPendentes(false)}>
          <div onClick={e=>e.stopPropagation()} className="w-full max-w-lg mx-4 rounded-2xl overflow-hidden shadow-2xl" style={{background:"linear-gradient(145deg,#1c1917,#292524)"}}>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl" style={{background:"rgba(234,179,8,0.15)"}}>📋</div>
                <div>
                  <div className="text-white font-black text-lg">Notas Pendentes</div>
                  <div className="text-amber-400 text-sm font-medium">{colunasPendentes.reduce((acc,c)=>acc+c.faltando,0)} nota(s) não lançada(s) em {colunasPendentes.length} coluna(s)</div>
                </div>
              </div>
              <div className="rounded-xl overflow-hidden mb-5" style={{background:"rgba(255,255,255,0.04)"}}>
                <div className="px-4 py-2 text-xs font-bold text-stone-400 uppercase tracking-wider border-b" style={{borderColor:"rgba(255,255,255,0.06)"}}>Colunas com pendências</div>
                <div className="max-h-48 overflow-y-auto">
                  {colunasPendentes.map((item,idx)=>(
                    <div key={idx} className="flex items-center justify-between px-4 py-3 border-b" style={{borderColor:"rgba(255,255,255,0.04)"}}>
                      <div>
                        <div className="text-white text-sm font-bold">{item.col.title} {item.col.freqTotal>1?`#${item.col.opIdx+1}`:""}</div>
                        <div className="text-stone-400 text-xs">Coluna {item.col.itemIdx+1}</div>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-black" style={{background:"rgba(251,146,60,0.15)",color:"#fb923c"}}>
                        {item.faltando}/{item.total} alunos
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl p-3 mb-4 flex items-start gap-2" style={{background:"rgba(245,158,11,0.1)"}}>
                <span className="text-amber-400 text-sm">💡</span>
                <p className="text-amber-200 text-xs leading-relaxed">Preencha todas as notas antes de exportar. Se um aluno faltou, use o código <strong className="text-amber-300">1234</strong> para registrar ausência.</p>
              </div>
              <button onClick={()=>setModalNotasPendentes(false)} className="w-full py-3 rounded-xl font-bold text-white transition-all" style={{background:"linear-gradient(135deg,#7c3aed,#4f46e5)"}}>
                Entendi, vou preencher
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: CONFIRMAR EXPORTAÇÃO (etapa 6)                          */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalConfirmarExportar && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center" style={{background:"rgba(0,0,0,0.75)",backdropFilter:"blur(8px)"}} onClick={()=>setModalConfirmarExportar(false)}>
          <div onClick={e=>e.stopPropagation()} className="w-full max-w-md mx-4 rounded-2xl overflow-hidden shadow-2xl" style={{background:"linear-gradient(145deg,#0f172a,#1e293b)"}}>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl" style={{background:"rgba(99,102,241,0.15)"}}>📊</div>
                <div>
                  <div className="text-white font-black text-lg">Confirmar Exportação</div>
                  <div className="text-indigo-300 text-sm">Enviar notas para o boletim</div>
                </div>
              </div>
              <div className="rounded-xl p-4 mb-4" style={{background:"rgba(255,255,255,0.05)"}}>
                <p className="text-slate-200 text-sm leading-relaxed mb-3">Tem certeza que <strong className="text-white">todos os lançamentos de notas estão corretos e atualizados</strong>? As notas serão enviadas para o boletim de cada aluno.</p>
                <div className="grid grid-cols-3 gap-3 mt-3">
                  <div className="rounded-lg p-3 text-center" style={{background:"rgba(99,102,241,0.1)"}}>
                    <div className="text-2xl font-black text-indigo-300">{alunos.length}</div>
                    <div className="text-xs text-slate-400 mt-1">alunos</div>
                  </div>
                  <div className="rounded-lg p-3 text-center" style={{background:"rgba(16,185,129,0.1)"}}>
                    <div className="text-2xl font-black text-emerald-300">{columns.length}</div>
                    <div className="text-xs text-slate-400 mt-1">colunas</div>
                  </div>
                  <div className="rounded-lg p-3 text-center" style={{background:"rgba(239,68,68,0.1)"}}>
                    <div className="text-2xl font-black text-red-300">{ausentesSet.size}</div>
                    <div className="text-xs text-slate-400 mt-1">ausências</div>
                  </div>
                </div>
              </div>
              <div className="rounded-xl p-3 mb-5 flex items-start gap-2" style={{background:"rgba(99,102,241,0.08)"}}>
                <span className="text-indigo-400 text-sm">ℹ️</span>
                <p className="text-indigo-200 text-xs leading-relaxed">O diário permanecerá <strong>aberto</strong> após a exportação — você poderá atualizar notas e exportar novamente. Use <strong>FECHAR DIÁRIO</strong> somente quando não houver mais edições.</p>
              </div>
              <div className="flex gap-3">
                <button onClick={()=>setModalConfirmarExportar(false)} className="flex-1 py-3 rounded-xl font-bold text-sm" style={{background:"rgba(255,255,255,0.05)",color:"#94a3b8",border:"1px solid rgba(255,255,255,0.1)"}}>
                  Cancelar
                </button>
                <button onClick={handleExportarBoletimComProgresso} className="flex-2 px-6 py-3 rounded-xl font-bold text-white text-sm transition-all" style={{background:"linear-gradient(135deg,#7c3aed,#4f46e5)",flex:2,boxShadow:"0 4px 14px rgba(124,58,237,0.4)"}}>
                  ✅ Sim, exportar para o boletim
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: PROGRESSO DA EXPORTAÇÃO (etapa 7)                       */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalProgressoExportar && (
        <div className="fixed inset-0 z-[350] flex items-center justify-center" style={{background:"rgba(0,0,0,0.85)",backdropFilter:"blur(12px)"}}>
          <div className="w-full max-w-md mx-4 rounded-2xl overflow-hidden shadow-2xl" style={{background:"linear-gradient(145deg,#0f172a,#1e293b)"}}>
            <div className="p-8">
              <div className="flex flex-col items-center text-center mb-6">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mb-4" style={{background:"linear-gradient(135deg,rgba(124,58,237,0.3),rgba(79,70,229,0.3))"}}>
                  {progressoExportar < 60 ? "💾" : progressoExportar < 100 ? "📤" : "✅"}
                </div>
                <div className="text-white font-black text-xl mb-1">
                  {progressoExportar < 60 ? "Salvando notas..." : progressoExportar < 100 ? "Enviando para o boletim..." : "Concluído!"}
                </div>
                <div className="text-slate-400 text-sm">
                  {progressoExportar < 60 ? "Persistindo os dados no servidor" : progressoExportar < 100 ? "Calculando totais e atualizando o boletim" : "Notas exportadas com sucesso"}
                </div>
              </div>
              <div className="rounded-full overflow-hidden mb-3" style={{height:12,background:"rgba(255,255,255,0.08)"}}>
                <div className="h-full rounded-full transition-all duration-500" style={{width:`${progressoExportar}%`,background:"linear-gradient(90deg,#7c3aed,#4f46e5,#06b6d4)"}}></div>
              </div>
              <div className="text-right text-indigo-300 font-black text-sm">{progressoExportar}%</div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: SUCESSO DA EXPORTAÇÃO (etapa 7 concluído)               */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalSucessoExportar && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center" style={{background:"rgba(0,0,0,0.75)",backdropFilter:"blur(8px)"}} onClick={()=>setModalSucessoExportar(null)}>
          <div onClick={e=>e.stopPropagation()} className="w-full max-w-md mx-4 rounded-2xl overflow-hidden shadow-2xl" style={{background:"linear-gradient(145deg,#052e16,#14532d)"}}>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-14 h-14 rounded-xl flex items-center justify-center text-3xl" style={{background:"rgba(16,185,129,0.2)"}}>🎉</div>
                <div>
                  <div className="text-white font-black text-xl">Notas Exportadas!</div>
                  <div className="text-emerald-400 text-sm font-medium">{modalSucessoExportar.total} aluno(s) processado(s)</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-5">
                <div className="rounded-xl p-3 text-center" style={{background:"rgba(16,185,129,0.1)"}}>
                  <div className="text-2xl font-black text-emerald-300">{modalSucessoExportar.inseridas}</div>
                  <div className="text-xs text-emerald-500 mt-1">notas inseridas</div>
                </div>
                <div className="rounded-xl p-3 text-center" style={{background:"rgba(59,130,246,0.1)"}}>
                  <div className="text-2xl font-black text-blue-300">{modalSucessoExportar.atualizadas}</div>
                  <div className="text-xs text-blue-500 mt-1">notas atualizadas</div>
                </div>
              </div>
              <div className="rounded-xl p-4 mb-5" style={{background:"rgba(16,185,129,0.08)",border:"1px solid rgba(16,185,129,0.2)"}}>
                <p className="text-emerald-200 text-sm leading-relaxed">✅ Notas enviadas ao boletim com sucesso. O diário permanece <strong>aberto</strong> caso precise de alguma correção.</p>
                <p className="text-emerald-300 text-sm font-bold mt-2">🔒 Se você tem certeza que <strong>não haverá mais edições</strong>, clique em <strong>FECHAR DIÁRIO</strong> para que a secretaria tome conhecimento que o lançamento desta turma foi finalizado.</p>
              </div>
              <div className="flex gap-3">
                <button onClick={()=>setModalSucessoExportar(null)} className="flex-1 py-3 rounded-xl font-bold text-sm" style={{background:"rgba(255,255,255,0.05)",color:"#94a3b8",border:"1px solid rgba(255,255,255,0.1)"}}>
                  Fechar
                </button>
                <button onClick={()=>{setModalSucessoExportar(null);setModalFechar(true);}} className="flex-1 py-3 rounded-xl font-bold text-white text-sm transition-all" style={{background:"linear-gradient(135deg,#dc2626,#b91c1c)",boxShadow:"0 4px 14px rgba(220,38,38,0.3)"}}>
                  🔒 Fechar Diário Agora
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: FECHAR DIÁRIO                                           */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalFechar && plano && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }}
          onClick={() => !fechando && setModalFechar(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full mx-4 overflow-hidden"
            style={{
              maxWidth: 460, borderRadius: 24,
              background: "linear-gradient(160deg, #1a1f35 0%, #12172a 100%)",
              border: "1px solid rgba(239,68,68,0.2)",
              boxShadow: "0 32px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)",
            }}
          >
            {/* Header */}
            <div style={{
              background: "linear-gradient(135deg, #991b1b, #7f1d1d)",
              padding: "26px 32px 22px", textAlign: "center", position: "relative",
            }}>
              <div style={{
                width: 56, height: 56, borderRadius: "50%", margin: "0 auto 14px",
                background: "rgba(255,255,255,0.1)", backdropFilter: "blur(8px)",
                border: "2px solid rgba(255,255,255,0.2)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "1.5rem",
              }}>🔒</div>
              <div style={{ fontSize: "1.15rem", fontWeight: 900, color: "#fff" }}>
                Fechar Diário?
              </div>
              <div style={{ fontSize: "0.78rem", color: "rgba(252,165,165,0.85)", marginTop: 6, fontWeight: 500 }}>
                Esta ação coloca o diário em <strong style={{color:"#fca5a5"}}>somente leitura</strong>
              </div>
            </div>

            {/* Body */}
            <div style={{ padding: "22px 28px" }}>

              {/* Resumo */}
              <div style={{
                display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 18,
              }}>
                {[
                  { label: "Disciplina", value: disciplinaSelecionada },
                  { label: "Turma",      value: turmaObj?.nome },
                  { label: "Bimestre",   value: bimestreSelecionado },
                  { label: "Com nota",   value: `${alunosComNota} / ${alunos.length} alunos` },
                ].map(({ label, value }) => (
                  <div key={label} style={{
                    padding: "9px 13px", borderRadius: 10,
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)",
                  }}>
                    <div style={{ fontSize: "0.6rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 2 }}>{label}</div>
                    <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#e2e8f0" }}>{value}</div>
                  </div>
                ))}
              </div>

              {/* Aviso */}
              <div style={{
                padding: "12px 16px", borderRadius: 12, marginBottom: 18,
                background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.25)",
                fontSize: "0.78rem", color: "#fca5a5", lineHeight: 1.7,
              }}>
                <strong style={{color:"#f87171"}}>⚠️ Após fechar:</strong><br />
                — O diário ficará em <strong>modo somente leitura</strong><br />
                — Você <strong>não poderá mais editar</strong> as notas<br />
                — Para reabrir, será necessário solicitar à <strong>Secretaria</strong>
              </div>

              {/* Alunos sem nota (aviso adicional) */}
              {alunosComNota < alunos.length && (
                <div style={{
                  padding: "10px 14px", borderRadius: 10, marginBottom: 16,
                  background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.2)",
                  fontSize: "0.75rem", color: "#fcd34d",
                }}>
                  ⚠️ <strong>{alunos.length - alunosComNota} aluno(s)</strong> ainda sem nota — serão incluídos sem nota no boletim.
                </div>
              )}

              {/* Botões */}
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={() => setModalFechar(false)}
                  disabled={fechando}
                  style={{
                    flex: 1, padding: "12px", borderRadius: 12, fontWeight: 700, fontSize: "0.85rem",
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                    color: "#94a3b8", cursor: fechando ? "not-allowed" : "pointer", opacity: fechando ? 0.5 : 1,
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleFecharDiario}
                  disabled={fechando}
                  style={{
                    flex: 2, padding: "12px", borderRadius: 12, fontWeight: 800, fontSize: "0.88rem",
                    background: "linear-gradient(135deg, #dc2626, #991b1b)",
                    border: "none", color: "#fff",
                    cursor: fechando ? "not-allowed" : "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    boxShadow: "0 4px 20px rgba(220,38,38,0.3)",
                    opacity: fechando ? 0.7 : 1,
                    transition: "all 0.2s",
                  }}
                >
                  {fechando ? (
                    <>
                      <div style={{
                        width: 17, height: 17, borderRadius: "50%",
                        border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff",
                        animation: "spin 0.8s linear infinite",
                      }} />
                      Fechando...
                    </>
                  ) : (
                    <>🔒 Sim, Fechar Diário</>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: SOLICITAR REABERTURA DE DIARIO                          */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalSolicitarReabertura && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center" style={{background:"rgba(0,0,0,0.8)",backdropFilter:"blur(10px)"}} onClick={()=>!enviandoReabertura&&setModalSolicitarReabertura(false)}>
          <div onClick={e=>e.stopPropagation()} className="w-full max-w-lg mx-4 rounded-2xl overflow-hidden shadow-2xl" style={{background:"linear-gradient(160deg,#1c1917,#292524)"}}>
            {/* Header */}
            <div className="p-6 pb-4" style={{background:"linear-gradient(135deg,rgba(245,158,11,0.15),rgba(217,119,6,0.08))"}}>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{background:"linear-gradient(135deg,rgba(245,158,11,0.2),rgba(217,119,6,0.15))"}}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                    <path d="M8 11V7a4 4 0 0 1 8 0" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round"/>
                    <rect x="3" y="11" width="18" height="11" rx="2.5" fill="#f59e0b" opacity="0.85"/>
                    <circle cx="12" cy="16.5" r="1.8" fill="white"/>
                    <line x1="12" y1="16.5" x2="12" y2="19.5" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                </div>
                <div>
                  <div className="text-white font-black text-xl">Solicitar Reabertura</div>
                  <div className="text-amber-400 text-sm font-medium">O Pedagógico receberá e analisará sua solicitação</div>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              {/* Info contextual */}
              <div className="rounded-xl p-4 flex items-start gap-3" style={{background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.2)"}}>
                <span className="text-amber-400 text-xl">⚠️</span>
                <p className="text-amber-200 text-sm leading-relaxed">Este diário está <strong className="text-amber-300">fechado e bloqueado</strong>. Para realizar qualquer ajuste nas notas, você precisa solicitar a reabertura ao Pedagógico (Coordenação/Direção). Eles analisarão e poderão aprovar ou negar.</p>
              </div>

              {/* Motivo - tipo */}
              <div>
                <label className="block text-slate-300 text-sm font-bold mb-2">Motivo da Reabertura *</label>
                <select
                  value={reaberturaMotivoTipo}
                  onChange={e=>setReaberturaMotivoTipo(e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-sm font-medium outline-none transition-all"
                  style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.12)",color:"#e2e8f0"}}
                >
                  <option value="">Selecione o motivo...</option>
                  <option value="Erro no lancamento da nota">Erro no lançamento da nota</option>
                  <option value="Aluno entregou atividade com atraso justificado">Aluno entregou atividade com atraso justificado</option>
                  <option value="Aluno apresentou atestado medico">Aluno apresentou atestado médico</option>
                  <option value="Solicitacao da coordenacao">Solicitação da coordenação</option>
                  <option value="Outro motivo">Outro motivo</option>
                </select>
              </div>

              {/* Complemento do motivo */}
              <div>
                <label className="block text-slate-300 text-sm font-bold mb-2">Descrição detalhada *</label>
                <textarea
                  value={reaberturaMotivoTexto}
                  onChange={e=>setReaberturaMotivoTexto(e.target.value)}
                  placeholder="Descreva com detalhes o motivo da reabertura e o que será corrigido..."
                  rows={3}
                  maxLength={500}
                  className="w-full rounded-xl px-4 py-3 text-sm resize-none outline-none transition-all"
                  style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.12)",color:"#e2e8f0"}}
                />
                <div className="text-right text-slate-500 text-xs mt-1">{reaberturaMotivoTexto.length}/500</div>
              </div>

              {/* Aluno que terá nota alterada */}
              <div>
                <label className="block text-slate-300 text-sm font-bold mb-2">Aluno que terá nota alterada</label>
                <select
                  value={reaberaturaAlunoId}
                  onChange={e=>setReaberturaAlunoId(e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-sm font-medium outline-none transition-all"
                  style={{background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.12)",color:"#e2e8f0"}}
                >
                  <option value="">Selecione o aluno (opcional)...</option>
                  {alunos.map(a=>(
                    <option key={a.id} value={a.id}>{a.nome} {a.matricula ? `(Mat: ${a.matricula})` : ""}</option>
                  ))}
                </select>
              </div>

              {/* Botoes */}
              <div className="flex gap-3 pt-2">
                <button
                  onClick={()=>setModalSolicitarReabertura(false)}
                  disabled={enviandoReabertura}
                  className="flex-1 py-3 rounded-xl font-bold text-sm"
                  style={{background:"rgba(255,255,255,0.05)",color:"#94a3b8",border:"1px solid rgba(255,255,255,0.1)"}}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSolicitarReabertura}
                  disabled={enviandoReabertura || (!reaberturaMotivoTipo && !reaberturaMotivoTexto.trim())}
                  className="flex-2 px-6 py-3 rounded-xl font-bold text-white text-sm transition-all"
                  style={{
                    flex:2,
                    background:enviandoReabertura||(!reaberturaMotivoTipo&&!reaberturaMotivoTexto.trim())
                      ? "rgba(245,158,11,0.2)" : "linear-gradient(135deg,#d97706,#b45309)",
                    boxShadow:(!enviandoReabertura&&(reaberturaMotivoTipo||reaberturaMotivoTexto.trim()))
                      ? "0 4px 14px rgba(217,119,6,0.4)" : "none",
                    cursor:enviandoReabertura||(!reaberturaMotivoTipo&&!reaberturaMotivoTexto.trim()) ? "not-allowed":"pointer",
                  }}
                >
                  {enviandoReabertura ? "Enviando..." : "📨 Enviar Solicitação"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL: SOLICITACAO DE REABERTURA ENVIADA COM SUCESSO           */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalSucessoReabertura && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center" style={{background:"rgba(0,0,0,0.75)",backdropFilter:"blur(8px)"}} onClick={()=>setModalSucessoReabertura(false)}>
          <div onClick={e=>e.stopPropagation()} className="w-full max-w-md mx-4 rounded-2xl overflow-hidden shadow-2xl" style={{background:"linear-gradient(145deg,#1c1917,#292524)"}}>
            <div className="p-6">
              <div className="flex flex-col items-center text-center mb-6">
                <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-4" style={{background:"linear-gradient(135deg,rgba(245,158,11,0.2),rgba(217,119,6,0.15))"}}>
                  <span className="text-4xl">📨</span>
                </div>
                <div className="text-white font-black text-xl mb-2">Solicitação Enviada!</div>
                <div className="text-amber-400 font-medium text-sm">Aguardando análise do Pedagógico</div>
              </div>
              <div className="rounded-xl p-4 mb-5 space-y-2" style={{background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.2)"}}>
                <p className="text-amber-200 text-sm leading-relaxed">✅ Sua solicitação de reabertura foi registrada com sucesso.</p>
                <p className="text-stone-400 text-sm leading-relaxed">O <strong className="text-amber-300">Coordenador/Direção</strong> receberá a solicitação no módulo Pedagógico e poderá <strong>aprovar</strong> ou <strong>negar</strong> com uma justificativa.</p>
                <p className="text-stone-400 text-sm leading-relaxed">Você será informado assim que houver uma resposta.</p>
              </div>
              <button onClick={()=>setModalSucessoReabertura(false)} className="w-full py-3 rounded-xl font-bold text-white transition-all" style={{background:"linear-gradient(135deg,#d97706,#b45309)",boxShadow:"0 4px 14px rgba(217,119,6,0.3)"}}>
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONTEXTUAL DE CORES */}
      {contextMenu && !diarioFechado && (

        <>
          <div
            className="fixed inset-0 z-[100]"
            onClick={() => setContextMenu(null)}
            onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}
          ></div>
          <div
            className="fixed z-[101] bg-white rounded-xl shadow-2xl border border-slate-200 p-3 transform transition-all animate-in fade-in zoom-in duration-200"
            style={{
               left: Math.min(contextMenu.x, window.innerWidth - 180),
               top: Math.min(contextMenu.y, window.innerHeight - 150)
            }}
          >
            <div className="text-[10px] font-bold text-slate-400 mb-2 uppercase tracking-wide text-center">Classificação Rápida</div>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => handleSelectColor('red')}
                className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 hover:scale-110 shadow-md shadow-red-500/30 transition-all flex items-center justify-center group"
                title="Sem aproveitamento (0 pts)"
              >
                  <span className="text-white text-xs opacity-0 group-hover:opacity-100 font-bold">0%</span>
              </button>
              <button
                onClick={() => handleSelectColor('yellow')}
                className="w-10 h-10 rounded-full bg-yellow-400 hover:bg-yellow-500 hover:scale-110 shadow-md shadow-yellow-500/30 transition-all flex items-center justify-center group"
                title="Cumpriu parcialmente (Metade dos pts)"
              >
                  <span className="text-white text-xs opacity-0 group-hover:opacity-100 font-bold">50%</span>
              </button>
              <button
                onClick={() => handleSelectColor('green')}
                className="w-10 h-10 rounded-full bg-green-500 hover:bg-green-600 hover:scale-110 shadow-md shadow-green-500/30 transition-all flex items-center justify-center group"
                title="Apresentou satisfatoriamente (Max pts)"
              >
                  <span className="text-white text-xs opacity-0 group-hover:opacity-100 font-bold">100%</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* MODAL PREMIUM: EXPORTAR NOTAS PARA O BOLETIM                  */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {modalExportar && plano && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.72)", backdropFilter: "blur(8px)" }}
          onClick={() => !exportando && (setModalExportar(false), setConfirmarParcial(false))}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full mx-4 overflow-hidden"
            style={{
              maxWidth: 520, borderRadius: 24,
              background: "linear-gradient(160deg, #1a1f35 0%, #12172a 100%)",
              border: "1px solid rgba(139,92,246,0.25)",
              boxShadow: "0 32px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)",
            }}
          >
            {/* ── Header ── */}
            <div style={{
              background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
              padding: "28px 32px 24px", textAlign: "center", position: "relative",
            }}>
              {/* glow */}
              <div style={{
                position: "absolute", top: -40, left: "50%", transform: "translateX(-50%)",
                width: 160, height: 160, borderRadius: "50%",
                background: "radial-gradient(circle, rgba(139,92,246,0.4), transparent 70%)",
                pointerEvents: "none",
              }} />
              <div style={{
                width: 60, height: 60, borderRadius: "50%", margin: "0 auto 14px",
                background: "rgba(255,255,255,0.12)", backdropFilter: "blur(8px)",
                border: "2px solid rgba(255,255,255,0.25)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "1.6rem",
              }}>📤</div>
              <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#fff", letterSpacing: "-0.3px" }}>
                Exportar para o Boletim
              </div>
              <div style={{ fontSize: "0.78rem", color: "rgba(196,181,253,0.85)", marginTop: 6, fontWeight: 500 }}>
                Apenas a <strong style={{color:"#c4b5fd"}}>Avaliação Bimestral</strong> será exportada nesta etapa
              </div>
            </div>

            {/* ── Body ── */}
            <div style={{ padding: "24px 28px" }}>

              {/* Resumo */}
              <div style={{
                display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 20,
              }}>
                {[
                  { label: "Disciplina", value: disciplinaSelecionada },
                  { label: "Turma", value: turmaObj?.nome },
                  { label: "Bimestre", value: bimestreSelecionado },
                  { label: "Alunos", value: `${alunos.length - alunosSemNota.length} / ${alunos.length} com nota` },
                ].map(({ label, value }) => (
                  <div key={label} style={{
                    padding: "10px 14px", borderRadius: 12,
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.07)",
                  }}>
                    <div style={{ fontSize: "0.62rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 3 }}>{label}</div>
                    <div style={{ fontSize: "0.88rem", fontWeight: 800, color: "#e2e8f0" }}>{value}</div>
                  </div>
                ))}
              </div>

              {/* Escopo — apenas Bimestral */}
              <div style={{
                padding: "12px 16px", borderRadius: 12, marginBottom: 16,
                background: "rgba(139,92,246,0.07)", border: "1px solid rgba(139,92,246,0.2)",
                fontSize: "0.78rem", color: "#c4b5fd", lineHeight: 1.6,
              }}>
                <span style={{ fontWeight: 700, color: "#a78bfa" }}>📋 Escopo desta exportação:</span><br />
                Somente a coluna <strong style={{color:"#e2e8f0"}}>Avaliação Bimestral</strong> será lançada no
                boletim do <strong style={{color:"#e2e8f0"}}>{bimestreSelecionado}</strong>.
                As demais colunas (Caderno, Testes etc.) permanecem no diário do professor.
              </div>

              {/* ── ALERTA: alunos sem nota ── */}
              {alunosSemNota.length > 0 && !confirmarParcial && (
                <div style={{
                  padding: "14px 16px", borderRadius: 12, marginBottom: 16,
                  background: "rgba(245,158,11,0.07)", border: "1px solid rgba(245,158,11,0.3)",
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <ExclamationTriangleIcon style={{ width: 20, height: 20, color: "#f59e0b", flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#fbbf24", marginBottom: 6 }}>
                        {alunosSemNota.length} aluno{alunosSemNota.length > 1 ? "s" : ""} sem nota na Avaliação Bimestral
                      </div>
                      <div style={{ maxHeight: 102, overflowY: "auto", marginBottom: 8 }}>
                        {alunosSemNota.map(a => (
                          <div key={a.id} style={{
                            fontSize: "0.72rem", color: "#fcd34d", padding: "2px 0",
                            borderBottom: "1px solid rgba(245,158,11,0.1)",
                          }}>• {a.nome}</div>
                        ))}
                      </div>
                      <div style={{ fontSize: "0.72rem", color: "#d97706", lineHeight: 1.5 }}>
                        ⚠️ Esses alunos serão exportados com nota <strong>vazia (nula)</strong> no boletim.
                        Pode ser previsto uma <strong>segunda chamada</strong> — você poderá exportar novamente
                        as notas ausentes individualmente ou atualizar a turma completa enquanto o diário estiver aberto.
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── CONFIRMAÇÃO DE EXPORTAÇÃO PARCIAL ── */}
              {alunosSemNota.length > 0 && confirmarParcial && (
                <div style={{
                  padding: "14px 16px", borderRadius: 12, marginBottom: 16,
                  background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.3)",
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <ExclamationCircleIcon style={{ width: 20, height: 20, color: "#ef4444", flexShrink: 0, marginTop: 2 }} />
                    <div style={{ fontSize: "0.8rem", color: "#fca5a5", lineHeight: 1.6 }}>
                      <strong style={{color:"#f87171"}}>Confirme:</strong> Você está exportando com{" "}
                      <strong style={{color:"#fca5a5"}}>{alunosSemNota.length} aluno{alunosSemNota.length > 1 ? "s" : ""} sem nota</strong>.
                      O diário ficará <strong>fechado</strong> — notas ausentes poderão ser complementadas
                      em uma segunda exportação posterior.
                    </div>
                  </div>
                </div>
              )}

              {/* ── Aviso de fechamento (sem ausências) ── */}
              {alunosSemNota.length === 0 && (
                <div style={{
                  padding: "12px 16px", borderRadius: 12, marginBottom: 16,
                  background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.2)",
                  fontSize: "0.78rem", color: "#6ee7b7", lineHeight: 1.6,
                }}>
                  ✅ Todos os alunos possuem nota na Avaliação Bimestral.
                  O diário <strong style={{color:"#a7f3d0"}}>permanece aberto</strong> após exportar — você pode atualizar notas e exportar novamente.
                  Quando quiser fechar definitivamente, use o botão <strong style={{color:"#a7f3d0"}}>FECHAR DIÁRIO</strong>.
                </div>
              )}

              {/* ── Botões ── */}
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={() => { setModalExportar(false); setConfirmarParcial(false); }}
                  disabled={exportando}
                  style={{
                    flex: 1, padding: "12px", borderRadius: 12, fontWeight: 700, fontSize: "0.85rem",
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
                    color: "#94a3b8", cursor: exportando ? "not-allowed" : "pointer", opacity: exportando ? 0.5 : 1,
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleExportarBoletim}
                  disabled={exportando}
                  style={{
                    flex: 2, padding: "12px", borderRadius: 12, fontWeight: 800, fontSize: "0.88rem",
                    background: confirmarParcial
                      ? "linear-gradient(135deg, #f59e0b, #ea580c)"
                      : "linear-gradient(135deg, #7c3aed, #4338ca)",
                    border: "none", color: "#fff",
                    cursor: exportando ? "not-allowed" : "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    boxShadow: "0 4px 20px rgba(124,58,237,0.35)",
                    opacity: exportando ? 0.7 : 1,
                    transition: "all 0.2s",
                  }}
                >
                  {exportando ? (
                    <>
                      <div style={{
                        width: 18, height: 18, borderRadius: "50%",
                        border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff",
                        animation: "spin 0.8s linear infinite",
                      }} />
                      Exportando...
                    </>
                  ) : confirmarParcial ? (
                    <>⚠️ Sim, exportar mesmo assim</>
                  ) : alunosSemNota.length > 0 ? (
                    <>📤 Continuar mesmo assim</>
                  ) : (
                    <>📤 Confirmar Exportação</>
                  )}
                </button>
              </div>

              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════ */}
      {/* MODAL: RESULTADO DA EXPORTAÇÃO                         */}
      {/* ═══════════════════════════════════════════════════════ */}
      {resultadoExportacao && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm"
             onClick={() => setResultadoExportacao(null)}>
          <div onClick={e => e.stopPropagation()}
               className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-full max-w-md mx-4 overflow-hidden">
            
            {/* Header */}
            <div className="bg-gradient-to-r from-emerald-500 to-green-600 p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-sm border-2 border-white/20 mx-auto mb-3 flex items-center justify-center text-3xl">
                ✅
              </div>
              <h3 className="text-xl font-black text-white">
                Exportação Concluída!
              </h3>
              <p className="text-green-100 text-sm mt-1">
                {resultadoExportacao.message}
              </p>
            </div>

            {/* Body */}
            <div className="p-6">
              <div className="grid grid-cols-3 gap-3 mb-4">
                {[
                  { label: "Alunos", value: resultadoExportacao.resumo?.totalAlunos, color: "text-indigo-600" },
                  { label: "Inseridas", value: resultadoExportacao.resumo?.notasInseridas, color: "text-emerald-600" },
                  { label: "Atualizadas", value: resultadoExportacao.resumo?.notasAtualizadas, color: "text-amber-600" },
                ].map((item, i) => (
                  <div key={i} className="bg-slate-50 rounded-xl p-3 text-center border border-slate-200">
                    <div className={`text-2xl font-black ${item.color}`}>{item.value || 0}</div>
                    <div className="text-xs text-gray-500 mt-1 font-medium">{item.label}</div>
                  </div>
                ))}
              </div>

              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 mb-4 text-sm text-gray-600 space-y-1">
                <div><strong>Disciplina:</strong> {resultadoExportacao.resumo?.disciplina}</div>
                <div><strong>Bimestre:</strong> {resultadoExportacao.resumo?.bimestre}</div>
                <div><strong>Ano:</strong> {resultadoExportacao.resumo?.ano}</div>
              </div>

              <button
                onClick={() => setResultadoExportacao(null)}
                className="w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 transition-all shadow-lg"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ MODAL — EDITAR DATA DE AVALIAÇÃO ═══════════════ */}
      {modalDataItem && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 700, background: "rgba(2,6,23,0.75)", backdropFilter: "blur(12px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}
          onClick={() => setModalDataItem(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 400, borderRadius: "1.25rem", background: "linear-gradient(160deg, #1e293b 0%, #0f172a 100%)", border: "1px solid rgba(59,130,246,0.3)", boxShadow: "0 24px 64px rgba(0,0,0,0.6)", overflow: "hidden" }}
          >
            {/* Header */}
            <div style={{ background: "linear-gradient(135deg, #1d4ed8, #3b82f6)", padding: "1.25rem 1.5rem", display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <div style={{ width: 36, height: 36, borderRadius: "0.6rem", background: "rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.1rem" }}>📅</div>
              <div>
                <div style={{ fontSize: "0.65rem", color: "rgba(191,219,254,0.8)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em" }}>Data da avaliação</div>
                <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "#fff" }}>{modalDataItem.atividade}</div>
              </div>
            </div>

            {/* Body */}
            <div style={{ padding: "1.5rem" }}>
              <label style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: "0.5rem" }}>
                Data de realização
              </label>
              <input
                type="date"
                value={dataEditTemp}
                onChange={e => setDataEditTemp(e.target.value)}
                style={{ width: "100%", padding: "0.7rem 1rem", borderRadius: "0.6rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)", color: "#e2e8f0", fontSize: "1rem", fontWeight: 600, outline: "none", boxSizing: "border-box" }}
              />
              <p style={{ marginTop: "0.6rem", fontSize: "0.7rem", color: "#475569", lineHeight: 1.5 }}>
                Esta data será exibida no cabeçalho da coluna como referência para os alunos e para o registro do diário.
              </p>

              <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.25rem" }}>
                <button
                  onClick={() => setModalDataItem(null)}
                  style={{ flex: 1, padding: "0.7rem", borderRadius: "0.6rem", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "#94a3b8", fontWeight: 700, fontSize: "0.85rem", cursor: "pointer" }}
                >
                  Cancelar
                </button>
                <button
                  onClick={salvarDataItem}
                  disabled={salvandoData || !dataEditTemp}
                  style={{ flex: 2, padding: "0.7rem", borderRadius: "0.6rem", background: "linear-gradient(135deg, #1d4ed8, #3b82f6)", border: "none", color: "#fff", fontWeight: 800, fontSize: "0.85rem", cursor: salvandoData || !dataEditTemp ? "not-allowed" : "pointer", opacity: salvandoData || !dataEditTemp ? 0.55 : 1, transition: "all 0.2s", boxShadow: "0 4px 14px rgba(59,130,246,0.35)" }}
                >
                  {salvandoData ? "Salvando..." : "Salvar Data"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL LANÇAR AEE */}
      {modalAEE && (() => {
        const alunosAEE = alunos.filter(a => Number(a.atendimento_diferencial) === 1);
        const comNotaGabarito = alunosAEE.filter(a => alunosComGabarito.has(a.id));
        return (
          <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", backdropFilter: "blur(2px)" }} onClick={() => setModalAEE(null)} />
            <div style={{ position: "relative", backgroundColor: "#fff", borderRadius: "14px", width: "100%", maxWidth: "480px", padding: "22px", boxShadow: "0 16px 40px rgba(0,0,0,0.22)" }}>
              
              {/* Header */}
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "12px" }}>
                <div>
                  <h3 style={{ margin: 0, color: "#1e293b", fontSize: "1.1rem", fontWeight: 800 }}>
                    🧩 Avaliação Adaptada (AEE)
                  </h3>
                  <p style={{ margin: "4px 0 0", fontSize: "0.78rem", color: "#64748b" }}>
                    Atividade: <strong style={{ color: "#334155" }}>{modalAEE.item.atividade}</strong> &nbsp;|&nbsp; Máx: <strong>{modalAEE.item.nota_total} pts</strong>
                  </p>
                </div>
                <button onClick={() => setModalAEE(null)} style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#94a3b8", lineHeight: 1 }}>✕</button>
              </div>

              {/* Banner de alerta quando algum aluno já tem nota do gabarito */}
              {comNotaGabarito.length > 0 && (
                <div style={{ display: "flex", gap: "10px", alignItems: "flex-start", backgroundColor: "#fffbeb", border: "1px solid #f59e0b", borderRadius: "8px", padding: "10px 12px", marginBottom: "14px" }}>
                  <span style={{ fontSize: "1.1rem", lineHeight: 1 }}>⚠️</span>
                  <div style={{ fontSize: "0.77rem", color: "#92400e", lineHeight: 1.5 }}>
                    <strong>{comNotaGabarito.length} aluno{comNotaGabarito.length > 1 ? "s" : ""}</strong> já {comNotaGabarito.length > 1 ? "têm" : "tem"} nota preenchida automaticamente pelo <strong>Gabarito</strong>. Os campos destacados em amarelo indicam essa situação. Altere <strong>apenas se a prova foi realmente adaptada</strong> para esse estudante.
                  </div>
                </div>
              )}

              {/* Lista de alunos */}
              <div style={{ maxHeight: "300px", overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden" }}>
                {alunosAEE.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "24px", color: "#64748b", fontSize: "0.85rem" }}>
                    Nenhum aluno com Atendimento Diferencial (AEE) cadastrado nesta turma.
                  </div>
                ) : (
                  alunosAEE.map((aluno, i) => {
                    const notaKey = getNotaKey(aluno.id, modalAEE.itemIdx, 0);
                    const temNotaGabarito = alunosComGabarito.has(aluno.id);
                    return (
                      <div key={aluno.id} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "10px 12px",
                        borderBottom: i < alunosAEE.length - 1 ? "1px solid #f1f5f9" : "none",
                        backgroundColor: temNotaGabarito ? "#fffbeb" : "#fff",
                        transition: "background-color 0.2s"
                      }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#1e293b" }}>
                            {aluno.estudante || aluno.nome}
                          </div>
                          {temNotaGabarito && (
                            <div style={{ fontSize: "0.67rem", color: "#b45309", fontWeight: 600, marginTop: "2px", display: "flex", alignItems: "center", gap: "3px" }}>
                              🤖 Nota preenchida pelo Gabarito — altere somente se necessário
                            </div>
                          )}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "3px", marginLeft: "12px" }}>
                          <input
                            type="text"
                            inputMode="decimal"
                            style={{
                              width: "64px", padding: "5px", textAlign: "center",
                              border: `1.5px solid ${temNotaGabarito ? "#f59e0b" : "#cbd5e1"}`,
                              borderRadius: "6px", fontSize: "0.9rem", fontWeight: 700, outline: "none",
                              backgroundColor: temNotaGabarito ? "#fef3c7" : "#f8fafc",
                              color: "#1e293b",
                              transition: "all 0.2s"
                            }}
                            placeholder="—"
                            defaultValue={notas[notaKey] ?? ""}
                            onFocus={e => { e.target.style.borderColor = "#3b82f6"; e.target.style.backgroundColor = "#eff6ff"; }}
                            onBlur={(e) => {
                              e.target.style.borderColor = temNotaGabarito ? "#f59e0b" : "#cbd5e1";
                              e.target.style.backgroundColor = temNotaGabarito ? "#fef3c7" : "#f8fafc";
                              let val = e.target.value.replace(",", ".");
                              setNotas(prev => {
                                const n = { ...prev };
                                if (val && !isNaN(val)) {
                                  let num = parseFloat(val);
                                  if (num > Number(modalAEE.item.nota_total)) num = Number(modalAEE.item.nota_total);
                                  if (num < 0) num = 0;
                                  n[notaKey] = num;
                                  e.target.value = num;
                                } else {
                                  delete n[notaKey];
                                  e.target.value = "";
                                }
                                return n;
                              });
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "16px" }}>
                <span style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                  {alunosAEE.length} aluno{alunosAEE.length !== 1 ? "s" : ""} AEE nesta turma
                </span>
                <button
                  onClick={() => setModalAEE(null)}
                  style={{ padding: "9px 22px", backgroundColor: "#3b82f6", color: "#fff", border: "none", borderRadius: "8px", fontWeight: 800, fontSize: "0.9rem", cursor: "pointer", boxShadow: "0 4px 12px rgba(59,130,246,0.35)", transition: "all 0.2s" }}
                  onMouseEnter={e => e.target.style.backgroundColor = "#2563eb"}
                  onMouseLeave={e => e.target.style.backgroundColor = "#3b82f6"}
                >
                  Concluir ✓
                </button>
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
}
