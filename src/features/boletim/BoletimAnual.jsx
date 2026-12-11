// src/features/boletim/BoletimAnual.jsx
// ============================================================================
// BOLETIM ANUAL — Ano Letivo Único (Modelo V2)
// Renderiza apenas um único ano letivo (configurável via prop `anoLetivo`).
// Mantém: cabeçalho institucional, colunas nota/falta, média, resultado final,
//          situação final, ranking escola/turma/série/turno.
// ============================================================================

import React, { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import api from "../../services/api";
import s from "./BoletimAnual.module.css";
import useEscolaLogos from "../../hooks/useEscolaLogos";

// Ano letivo padrão (pode ser sobrescrito via prop)
const ANO_DEFAULT = new Date().getFullYear();

// Arredondamento canônico em 2 casas decimais (imune a deriva binária IEEE-754, ex.: 4.995 -> 5.00)
const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

const normalizeName = (name) => {
  if (!name) return "";
  let n = name
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
  if (["ED. FISICA", "ED FISICA", "EDUCACAO FISICA", "EF", "EDF"].includes(n)) return "EDUCACAO FISICA";
  if (["PORTUGUES", "LINGUA PORTUGUESA", "L. PORTUGUESA", "L PORTUGUESA", "LP", "PORT"].includes(n)) return "PORTUGUES";
  if (["CIENCIAS", "CIENCIA", "CIENCIAS NATURAIS", "CIENCIAS DA NATUREZA", "CN", "CIE", "CII", "CIENCIAS II"].includes(n)) return "CIENCIAS";
  if (["ARTE", "ARTES", "ART"].includes(n)) return "ARTES";
  if (["INGLES", "LEM/INGLES", "LEM INGLES", "LINGUA INGLESA", "LINGUA ESTRANGEIRA INGLES", "ING"].includes(n)) return "INGLES";
  if (["ESPANHOL", "LEM/ESPANHOL", "LEM ESPANHOL", "LINGUA ESPANHOLA", "ESP"].includes(n)) return "ESPANHOL";
  if (["HISTORIA", "HIST", "HIS"].includes(n)) return "HISTORIA";
  if (["GEOGRAFIA", "GEO"].includes(n)) return "GEOGRAFIA";
  if (["MATEMATICA", "MAT", "MTM"].includes(n)) return "MATEMATICA";
  if (["ENSINO RELIGIOSO", "ENS RELIGIOSO", "RELIGIAO", "ER", "REL"].includes(n)) return "ENSINO RELIGIOSO";
  if (
    n === "PRATICA ESTUDANTIL" ||
    n === "PD1" ||
    n === "PARTE DIVERSIFICADA I" ||
    n === "PRATICA DIVERSIFICADA I" ||
    n === "PRATICAS DIVERSIFICADAS I"
  ) {
    return "PARTE DIVERSIFICADA I";
  }
  if (
    n === "PD2" ||
    n === "PARTE DIVERSIFICADA II" ||
    n === "PRATICA DIVERSIFICADA II" ||
    n === "PRATICAS DIVERSIFICADAS II"
  ) {
    return "PARTE DIVERSIFICADA II";
  }
  if (
    n === "PD3" ||
    n === "PARTE DIVERSIFICADA III" ||
    n === "PRATICA DIVERSIFICADA III" ||
    n === "PRATICAS DIVERSIFICADAS III"
  ) {
    return "PARTE DIVERSIFICADA III";
  }
  if (n === "PRATICA DE LEITURA E ESCRITA" || n === "PRATICAS DE LEITURA E ESCRITA") {
    return "PRATICAS DE LEITURA E ESCRITA";
  }
  if (n === "PRATICA DE MATEMATICA" || n === "PRATICAS DE MATEMATICA") {
    return "PRATICAS DE MATEMATICA";
  }
  if (n === "PROJETO INTEGRADOR" || n === "PROJETOS INTEGRADORES") {
    return "PROJETO INTEGRADOR";
  }
  return n;
};

const getEscolaDetalhes = (escolaId) => {
  const id = Number(escolaId);
  if (id === 3) {
    return {
      nome: "CENTRO EDUCACIONAL POMPÍLIO MARQUES DE SOUSA",
      inep: "53014308",
      cre: "CRE – PLANALTINA",
      estado: "GOVERNO DO DISTRITO FEDERAL",
    };
  }
  if (id === 2) {
    return {
      nome: "CENTRO DE ENSINO FUNDAMENTAL 08 DE PLANALTINA",
      inep: "53006240",
      cre: "CRE – PLANALTINA",
      estado: "GOVERNO DO DISTRITO FEDERAL",
    };
  }
  return {
    nome: "CENTRO DE ENSINO FUNDAMENTAL 04 – COLÉGIO CÍVICO MILITAR",
    inep: "53006160",
    cre: "CRE – PLANALTINA",
    estado: "GOVERNO DO DISTRITO FEDERAL",
  };
};

export default function BoletimAnual({
  codigo: codigoProp,
  exibirBotaoImprimir = true,
  onLoaded,
  // Suporte pre-carregado (impressão em lote)
  alunoPreCarregado = null,
  notasPreCarregadas = null,
  // Config de governança pré-carregada (evita segunda chamada API)
  boletimConfig: boletimConfigProp = null,
  // Ano letivo a exibir (default: ano corrente)
  anoLetivo: anoLetivoProp = null,
}) {
  const params = useParams?.() || {};
  const codigo = codigoProp || params.codigo;
  const { logoEsquerda, logoDireita } = useEscolaLogos();

  // Resolve o ano a usar: prop > URL param > default
  const ANO_CORRENTE = anoLetivoProp
    ? Number(anoLetivoProp)
    : ANO_DEFAULT;

  const [aluno, setAluno] = useState(null);
  const [notas, setNotas] = useState(notasPreCarregadas);
  const [ranking, setRanking] = useState(null);
  const [erro, setErro] = useState("");
  const [showSemNotas, setShowSemNotas] = useState(true);
  const [disciplinasList, setDisciplinasList] = useState([]);
  const [disciplinasSem1, setDisciplinasSem1] = useState([]);
  const [disciplinasSem2, setDisciplinasSem2] = useState([]);

  // Governança: config flags do boletim
  const parseGovConfig = (cfg) => ({
    exibirAnoAnterior: cfg ? String(cfg["boletim.exibir_ano_anterior"]) === "1" : false,
    exibirFaltas: cfg ? String(cfg["boletim.exibir_faltas"]) !== "0" : true,
    exibirRanking: cfg ? String(cfg["boletim.exibir_ranking"]) !== "0" : true,
    exibirMediaRodape: cfg ? String(cfg["boletim.exibir_media_rodape"]) !== "0" : true,
  });

  const initialRawCfg = boletimConfigProp || alunoPreCarregado?.boletim_config || null;
  const [govConfig, setGovConfig] = useState(() => parseGovConfig(initialRawCfg));
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  // ───────────────────────────────────────────────────────────────
  // Fetch de dados
  // ───────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelado = false;

    async function fetchConfigForEscola(escId) {
      if (!escId) return null;
      try {
        const cfgRes = await api.get("/api/governanca/boletim-config", {
          params: { escola_id: escId },
        });
        return cfgRes.data?.config || null;
      } catch {
        return null;
      }
    }

    async function fetchData() {
      let currentEscolaId = null;
      let currentEtapa = null;
      let currentTurno = null;
      let currentRegime = null;
      let currentTurmaId = null;

      // Buscar configs de governança (só se não veio como prop nem no alunoPreCarregado)
      const configPredefinida = boletimConfigProp || alunoPreCarregado?.boletim_config || null;
      const configPromise = configPredefinida
        ? Promise.resolve(configPredefinida)
        : fetchConfigForEscola(alunoPreCarregado?.escola_id || localStorage.getItem("escola_id"));

      // Fluxo pre-carregado (impressão em lote / geração de PDF)
      if (notasPreCarregadas) {
        const studentObj = {
          codigo,
          estudante: alunoPreCarregado?.nome || alunoPreCarregado?.estudante || "",
          turma: alunoPreCarregado?.turma || "",
          turno: alunoPreCarregado?.turno || "",
          serie: alunoPreCarregado?.serie || "",
          id: alunoPreCarregado?.id || null,
          escola_id: alunoPreCarregado?.escola_id || null,
          etapa: alunoPreCarregado?.etapa || null,
          regime: alunoPreCarregado?.regime || null,
          turma_id: alunoPreCarregado?.turma_id || null,
        };
        currentEscolaId = studentObj.escola_id;
        currentEtapa = studentObj.etapa;
        currentTurno = studentObj.turno;
        currentRegime = studentObj.regime;
        currentTurmaId = studentObj.turma_id;

        const resolvedConfig = await configPromise;
        if (!cancelado) {
          const parsedCfg = parseGovConfig(resolvedConfig);
          setGovConfig(parsedCfg);
          setAluno(studentObj);
          setNotas(notasPreCarregadas);
          setRanking(parsedCfg.exibirRanking ? (alunoPreCarregado?.ranking || null) : null);
          if (alunoPreCarregado?.disciplinas && Array.isArray(alunoPreCarregado.disciplinas) && alunoPreCarregado.disciplinas.length > 0) {
            setDisciplinasList(alunoPreCarregado.disciplinas);
          }
          if (Array.isArray(alunoPreCarregado?.disciplinas_sem1) && alunoPreCarregado.disciplinas_sem1.length > 0) {
            setDisciplinasSem1(alunoPreCarregado.disciplinas_sem1);
          }
          if (Array.isArray(alunoPreCarregado?.disciplinas_sem2) && alunoPreCarregado.disciplinas_sem2.length > 0) {
            setDisciplinasSem2(alunoPreCarregado.disciplinas_sem2);
          }
        }

      } else {
        // Fluxo individual
        try {
          setErro("");
          setShowSemNotas(true);

          // 1) Buscar aluno + config em PARALELO
          let [resAluno, resolvedConfig] = await Promise.all([
            api.get(`/api/alunos/${codigo}`),
            configPromise,
          ]);
          if (cancelado) return;
          setAluno(resAluno.data);
          currentEscolaId = resAluno.data.escola_id;
          currentEtapa = resAluno.data.etapa;
          currentTurno = resAluno.data.turno;
          currentRegime = resAluno.data.regime;
          currentTurmaId = resAluno.data.turma_id;

          // Se localStorage não tinha escola_id (ou era diferente), busca a config pela escola do aluno
          if (!resolvedConfig && currentEscolaId) {
            resolvedConfig = await fetchConfigForEscola(currentEscolaId);
            if (cancelado) return;
          }

          // Aplicar config de governança
          const parsedCfg = parseGovConfig(resolvedConfig);
          if (!cancelado) {
            setGovConfig(parsedCfg);
          }

          const alunoId = resAluno.data.id;

          // 2) Buscar notas (filtra apenas o ano corrente no front)
          const resNotas = await api.get(`/api/notas/alunos/${alunoId}/notas`);
          if (cancelado) return;
          const todas = Array.isArray(resNotas.data) ? resNotas.data : [];
          // Normalização nota/valor
          const norm = todas.map((n) => ({
            ...n,
            nota: n.nota != null ? n.nota : n.valor != null ? Number(n.valor) : n.nota,
          }));
          // Filtra apenas o ano corrente
          const notasAno = norm.filter((n) => Number(n.ano) === ANO_CORRENTE);
          setNotas(notasAno);

          // 3) Buscar ranking expandido (4 dimensões) SOMENTE se exibirRanking estiver habilitado na governança
          if (parsedCfg.exibirRanking) {
            try {
              const rk = await api.get(
                `/api/notas/alunos/${alunoId}/ranking-anual?ano=${ANO_CORRENTE}&ts=${Date.now()}`
              );
              if (!cancelado) setRanking(rk.data);
            } catch {
              // Fallback para ranking-completo (2 dimensões)
              try {
                const rkFb = await api.get(
                  `/api/notas/alunos/${alunoId}/ranking-completo?ts=${Date.now()}`
                );
                if (!cancelado) setRanking(rkFb.data);
              } catch {
                if (!cancelado) setRanking(null);
              }
            }
          } else if (!cancelado) {
            setRanking(null);
          }
        } catch {
          if (!cancelado) {
            setErro("Erro ao buscar dados do boletim. Tente novamente.");
            setAluno(null);
          }
        }
      }

      // Buscar disciplinas correspondentes da turma somente quando não vieram pré-carregadas no lote
      const jaTemDiscPreCarregada =
        Boolean(notasPreCarregadas) &&
        (currentRegime === "semestral"
          ? (Array.isArray(alunoPreCarregado?.disciplinas_sem1) && alunoPreCarregado.disciplinas_sem1.length > 0) ||
            (Array.isArray(alunoPreCarregado?.disciplinas_sem2) && alunoPreCarregado.disciplinas_sem2.length > 0)
          : Array.isArray(alunoPreCarregado?.disciplinas) && alunoPreCarregado.disciplinas.length > 0);

      if (currentEscolaId && !jaTemDiscPreCarregada) {
        try {
          if (currentRegime === "semestral" && currentTurmaId) {
            const [resSem1, resSem2] = await Promise.all([
              api.get("/api/cargas-horarias", { params: { turma_id: currentTurmaId, semestre: 1 } }),
              api.get("/api/cargas-horarias", { params: { turma_id: currentTurmaId, semestre: 2 } })
            ]);
            if (!cancelado) {
              setDisciplinasSem1((resSem1.data?.itens || []).map(d => ({ id: d.disciplina_id, nome: d.disciplina_nome })));
              setDisciplinasSem2((resSem2.data?.itens || []).map(d => ({ id: d.disciplina_id, nome: d.disciplina_nome })));
            }
          } else if (currentTurmaId) {
            // Tenta buscar cargas da turma registradas pela direção
            const resCargas = await api.get("/api/cargas-horarias", { params: { turma_id: currentTurmaId } });
            const itens = resCargas.data?.itens || [];
            if (!cancelado && itens.length > 0) {
              setDisciplinasList(itens.map(d => ({ id: d.disciplina_id, nome: d.disciplina_nome })));
            } else if (!cancelado && alunoPreCarregado?.disciplinas && alunoPreCarregado.disciplinas.length > 0) {
              setDisciplinasList(alunoPreCarregado.disciplinas);
            } else if (!cancelado) {
              const resDisc = await api.get("/api/disciplinas", {
                params: {
                  escola_id: currentEscolaId,
                  etapa: currentEtapa,
                  turno: currentTurno,
                },
              });
              if (!cancelado && Array.isArray(resDisc.data)) {
                const parsed = resDisc.data.map((d) => ({
                  id: d.id,
                  nome: d.nome || d.disciplina,
                }));
                setDisciplinasList(parsed);
              }
            }
          }
        } catch (err) {
          console.error("Erro ao carregar disciplinas do aluno:", err);
        }
      }

      if (!cancelado && typeof onLoadedRef.current === "function") {
        onLoadedRef.current();
      }
    }

    fetchData();
    return () => { cancelado = true; };
  }, [codigo, notasPreCarregadas, alunoPreCarregado, boletimConfigProp]);

  // ───────────────────────────────────────────────────────────────
  // Estados de loading/erro
  // ───────────────────────────────────────────────────────────────
  if (erro && !aluno) {
    return <div style={{ color: "red", margin: 30, fontSize: 22 }}>{erro}</div>;
  }

  if (!aluno || notas === null) {
    return (
      <div className={s.loading}>
        <div className={s.spinner} />
        <span className={s.loadingText}>Carregando boletim...</span>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────
  // Disciplinas (apenas as cadastradas para a turma ou extraídas das notas do aluno)
  // ───────────────────────────────────────────────────────────────
  const DEFAULT_DISCIPLINAS = [
    { id: 26, nome: "Artes" },
    { id: 25, nome: "Ciências" },
    { id: 27, nome: "Ed. Física" },
    { id: 23, nome: "Geografia" },
    { id: 29, nome: "Geometria" },
    { id: 24, nome: "História" },
    { id: 30, nome: "Inglês" },
    { id: 48, nome: "Português" },
    { id: 21, nome: "Matemática" },
    { id: 51, nome: "Prática Estudantil" },
  ];

  let disciplinasFinais = disciplinasList;
  if (disciplinasFinais.length === 0 && Array.isArray(notas) && notas.length > 0) {
    const map = new Map();
    notas.forEach((n) => {
      const key = normalizeName(n.disciplina);
      if (key && !map.has(key)) {
        map.set(key, { id: n.disciplina_id || key, nome: n.disciplina });
      }
    });
    disciplinasFinais = Array.from(map.values());
  }

  const disciplinas = (disciplinasFinais.length > 0 ? disciplinasFinais : DEFAULT_DISCIPLINAS).map((d) => ({
    ...d,
    nome: String(d.nome || "").toUpperCase(),
  }));

  // ───────────────────────────────────────────────────────────────
  // Helpers
  // ───────────────────────────────────────────────────────────────
  const findNota = (discId, bim) => {
    // Para turmas semestrais, disciplinas vêm de disciplinasSem1/Sem2, não de 'disciplinas'.
    // Monta uma lista combinada de todas as fontes para resolver o nome.
    const todasAsFontes = [
      ...disciplinas,
      ...disciplinasSem1,
      ...disciplinasSem2,
    ];
    const targetDisc = todasAsFontes.find((d) => d.id === discId);
    const targetNameNorm = targetDisc ? normalizeName(targetDisc.nome) : null;

    const doBimestre = notas.filter(
      (n) => Number(n.ano) === ANO_CORRENTE && Number(n.bimestre) === Number(bim)
    );

    // 1ª prioridade: ID exato da disciplina da turma com nota lançada
    const exataComNota = doBimestre.find(
      (n) =>
        n.disciplina_id !== undefined &&
        Number(n.disciplina_id) === Number(discId) &&
        n.nota !== null &&
        n.nota !== undefined &&
        n.nota !== ""
    );
    if (exataComNota) return exataComNota;

    // 2ª prioridade: nome canônico equivalente com nota lançada (ex.: bimestre anterior em outra escola)
    if (targetNameNorm) {
      const equivComNota = doBimestre.find(
        (n) =>
          normalizeName(n.disciplina) === targetNameNorm &&
          n.nota !== null &&
          n.nota !== undefined &&
          n.nota !== ""
      );
      if (equivComNota) return equivComNota;
    }

    // 3ª prioridade: registro apenas com faltas (sem nota ainda)
    return (
      doBimestre.find(
        (n) =>
          (n.disciplina_id !== undefined && Number(n.disciplina_id) === Number(discId)) ||
          (targetNameNorm && normalizeName(n.disciplina) === targetNameNorm)
      ) || {}
    );
  };

  const calcMedia = (arr) => {
    const hasAnyGrade = arr.some((x) => x.nota != null && x.nota !== "");
    if (!hasAnyGrade) return "";
    const sum = arr.reduce((acc, x) => {
      const val = x.nota != null && x.nota !== "" ? Number(x.nota) : 0;
      return acc + val;
    }, 0);
    return round2(sum / 4).toFixed(2);
  };

  const fmt = (val) => (val ? String(val).replace(".", ",") : "");

  // Soma total das notas do ano
  const somaNotas = round2(
    notas
      .filter((n) => Number(n.ano) === ANO_CORRENTE)
      .map((n) => n.nota || 0)
      .reduce((a, b) => Number(a) + Number(b), 0)
  ).toFixed(2);

  // Situação final (para um único ano, precisa dos 4 bimestres; avalia a mesma média arredondada em 2 casas exibida no boletim)
  function getSituacaoFinal(bimestres) {
    const nota4Bim = bimestres[3]?.nota;
    if (nota4Bim == null || nota4Bim === "") {
      return <span className={s.statusCursando}>Cursando...</span>;
    }
    const notasValidas = bimestres
      .map((x) => (x?.nota != null && x?.nota !== "" ? Number(x.nota) : NaN))
      .filter((n) => !isNaN(n));
    if (notasValidas.length < 4) {
      return <span className={s.statusCursando}>Cursando...</span>;
    }
    const media = round2(notasValidas.reduce((a, b) => a + b, 0) / 4);
    return media >= 5 ? (
      <span className={s.statusAprovado}>APROVADO</span>
    ) : (
      <span className={s.statusRecuperacao}>RECUPERAÇÃO</span>
    );
  }

  const alunoSemNotas = Array.isArray(notas) && notas.length === 0;

  // Helper para renderizar um ranking card
  function RankingCard({ icon, titulo, data }) {
    return (
      <div className={s.rankingCard}>
        <div className={s.rankingIcon}>{icon}</div>
        <div className={s.rankingTitulo}>{titulo}</div>
        {data && !data.semNotas ? (
          <div className={s.rankingValor}>
            {data.ranking}º / {data.total_alunos}
          </div>
        ) : (
          <div className={s.rankingSemNota}>Sem dados</div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────
  // RENDER
  // ───────────────────────────────────────────────────────────────
  return (
    <div className={s.boletimAnualWrapper}>
      {/* Aviso sem notas */}
      {alunoSemNotas && showSemNotas && (
        <div className={s.avisoSemNotas}>
          <span>⚠️</span>
          <span>Este aluno ainda não possui notas registradas para {ANO_CORRENTE}.</span>
          <button
            className={s.avisoSemNotasClose}
            onClick={() => setShowSemNotas(false)}
            aria-label="Fechar aviso"
          >
            ×
          </button>
        </div>
      )}

      {/* ──── CABEÇALHO INSTITUCIONAL ──── */}
      {(() => {
        const escolaInfo = getEscolaDetalhes(aluno?.escola_id);
        const showLogoEsquerda = logoEsquerda && logoEsquerda !== "/logo-escola-left.png";
        const showLogoDireita = logoDireita && logoDireita !== "/logo-escola-right.png";

        return (
          <div className={s.cabecalho}>
            {showLogoEsquerda && (
              <img
                src={logoEsquerda}
                alt="Logo esquerda"
                className={s.cabecalhoLogo}
                onError={e => { e.target.style.display = "none"; }}
              />
            )}
            <div className={s.cabecalhoTexto}>
              <div>{escolaInfo.estado}</div>
              <div>SECRETARIA DE ESTADO DE EDUCAÇÃO – {escolaInfo.cre}</div>
              <div>{escolaInfo.nome}</div>
              <div>INEP {escolaInfo.inep}</div>
              <div className={s.anoLetivoBadge}>
                📅 ANO LETIVO {ANO_CORRENTE}
              </div>
            </div>
            {showLogoDireita && (
              <img
                src={logoDireita}
                alt="Logo direita"
                className={s.cabecalhoLogoSmall}
                onError={e => { e.target.style.display = "none"; }}
              />
            )}
          </div>
        );
      })()}

      {/* ──── DADOS DO ALUNO ──── */}
      <div className={s.dadosAluno}>
        <div>
          <strong>CÓDIGO:</strong> {aluno.codigo}
        </div>
        <div>
          <strong>ESTUDANTE:</strong> {aluno.estudante}
        </div>
        <div>
          <strong>TURNO:</strong> {aluno.turno}
        </div>
        <div>
          <strong>TURMA:</strong> {aluno.turma}
        </div>
      </div>

      {/* ──── TABELA DE BOLETIM ──── */}
      {/* ──── TABELA DE BOLETIM ──── */}
      <div className={s.tabelaContainer}>
        {aluno?.regime === "semestral" ? (
          <table className={s.tabela}>
            <thead>
              <tr>
                <th rowSpan={3} className={s.cabDisc}>Componentes<br />Curriculares</th>
                <th colSpan={govConfig.exibirFaltas ? 5 : 3} className={s.anoHeader}>1º SEMESTRE ({ANO_CORRENTE})</th>
                
                <th rowSpan={3} className={s.cabDisc} style={{ borderLeft: "2px solid #cbd5e1" }}>Componentes<br />Curriculares</th>
                <th colSpan={govConfig.exibirFaltas ? 5 : 3} className={s.anoHeader}>2º SEMESTRE ({ANO_CORRENTE})</th>
                
                <th rowSpan={2} colSpan={govConfig.exibirFaltas ? 2 : 1} className={s.resultadoHeader}>Resultado Final</th>
                <th rowSpan={3} className={s.situacaoHeader}>Situação<br />Final</th>
              </tr>
              <tr>
                {/* 1º Semestre */}
                {[1, 2].map((i) => (
                  <th key={`bim${i}`} colSpan={govConfig.exibirFaltas ? 2 : 1} className={s.bimestreHeader}>{i}º BIM.</th>
                ))}
                <th rowSpan={2} className={s.mediaCell} style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontWeight: 700, fontSize: '0.7rem', padding: '4px 2px', width: '28px', maxWidth: '28px' }}>Média</th>
                
                {/* 2º Semestre */}
                {[3, 4].map((i) => (
                  <th key={`bim${i}`} colSpan={govConfig.exibirFaltas ? 2 : 1} className={s.bimestreHeader}>{i}º BIM.</th>
                ))}
                <th rowSpan={2} className={s.mediaCell} style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontWeight: 700, fontSize: '0.7rem', padding: '4px 2px', width: '28px', maxWidth: '28px' }}>Média</th>
              </tr>
              <tr>
                {[1, 2].map((i) => (
                  <React.Fragment key={`sub${i}`}>
                    <th className={s.rotated}>Notas</th>
                    {govConfig.exibirFaltas && <th className={s.rotated}>Faltas</th>}
                  </React.Fragment>
                ))}
                {[3, 4].map((i) => (
                  <React.Fragment key={`sub${i}`}>
                    <th className={s.rotated}>Notas</th>
                    {govConfig.exibirFaltas && <th className={s.rotated}>Faltas</th>}
                  </React.Fragment>
                ))}
                <th className={s.rotated}>Notas</th>
                {govConfig.exibirFaltas && <th className={s.rotated}>Faltas</th>}
              </tr>
            </thead>
            <tbody>
              {(() => {
                const maxLength = Math.max(disciplinasSem1.length, disciplinasSem2.length);
                const zippedDisciplinas = [];
                for (let i = 0; i < maxLength; i++) {
                  zippedDisciplinas.push({
                    sem1: disciplinasSem1[i] || null,
                    sem2: disciplinasSem2[i] || null
                  });
                }
                
                return zippedDisciplinas.map((row, idx) => {
                  const disc1 = row.sem1;
                  const disc2 = row.sem2;
                  
                  // Sem 1 logic
                  const bimsSem1 = disc1 ? [1, 2].map((b) => findNota(disc1.id, b)) : [];
                  const mediaSem1 = bimsSem1.some(x => x.nota != null && x.nota !== "") 
                      ? round2(bimsSem1.reduce((a, x) => a + Number(x.nota || 0), 0) / 2).toFixed(2) 
                      : "";

                  // Sem 2 logic
                  const bimsSem2 = disc2 ? [3, 4].map((b) => findNota(disc2.id, b)) : [];
                  const mediaSem2 = bimsSem2.some(x => x.nota != null && x.nota !== "") 
                      ? round2(bimsSem2.reduce((a, x) => a + Number(x.nota || 0), 0) / 2).toFixed(2) 
                      : "";

                  // Result / Final
                  let mediaFin = mediaSem2;
                  let faltasFin = disc2 ? bimsSem2.reduce((a, b) => a + (Number(b.faltas) || 0), 0) : "";
                  let sitFinal = <span className={s.statusCursando}>Cursando...</span>;
                  if (disc2) {
                     const n4 = bimsSem2[1]?.nota;
                     if (n4 != null && n4 !== "") {
                         const valid = bimsSem2
                           .map(x => (x?.nota != null && x?.nota !== "" ? Number(x.nota) : NaN))
                           .filter(n => !isNaN(n));
                         if (valid.length >= 2) {
                             const avg = round2(valid.reduce((a, b) => a + b, 0) / 2);
                             sitFinal = avg >= 5 ? <span className={s.statusAprovado}>APROVADO</span> : <span className={s.statusRecuperacao}>RECUPERAÇÃO</span>;
                         }
                     }
                  } else {
                     sitFinal = null;
                     mediaFin = "";
                  }

                  return (
                    <tr key={idx}>
                      {/* 1º Semestre */}
                      <td className={s.disc}>{disc1 ? disc1.nome.toUpperCase() : ""}</td>
                      {disc1 ? bimsSem1.map((x, i) => (
                        <React.Fragment key={`b1${i}`}>
                          <td className={s.notaCell}>{x.nota != null ? fmt(Number(x.nota).toFixed(2)) : ""}</td>
                          {govConfig.exibirFaltas && <td className={s.faltaCell}>{x.faltas != null ? x.faltas : ""}</td>}
                        </React.Fragment>
                      )) : (
                         <React.Fragment>
                            <td className={s.notaCell}></td>{govConfig.exibirFaltas && <td className={s.faltaCell}></td>}
                            <td className={s.notaCell}></td>{govConfig.exibirFaltas && <td className={s.faltaCell}></td>}
                         </React.Fragment>
                      )}
                      <td className={s.mediaCell}>{disc1 ? fmt(mediaSem1) : ""}</td>

                      {/* 2º Semestre */}
                      <td className={s.disc} style={{ borderLeft: "2px solid #cbd5e1" }}>{disc2 ? disc2.nome.toUpperCase() : ""}</td>
                      {disc2 ? bimsSem2.map((x, i) => (
                        <React.Fragment key={`b2${i}`}>
                          <td className={s.notaCell}>{x.nota != null ? fmt(Number(x.nota).toFixed(2)) : ""}</td>
                          {govConfig.exibirFaltas && <td className={s.faltaCell}>{x.faltas != null ? x.faltas : ""}</td>}
                        </React.Fragment>
                      )) : (
                         <React.Fragment>
                            <td className={s.notaCell}></td>{govConfig.exibirFaltas && <td className={s.faltaCell}></td>}
                            <td className={s.notaCell}></td>{govConfig.exibirFaltas && <td className={s.faltaCell}></td>}
                         </React.Fragment>
                      )}
                      <td className={s.mediaCell}>{disc2 ? fmt(mediaSem2) : ""}</td>
                      
                      {/* Resultado Final (for Sem 2) */}
                      <td className={s.finalCell}>{disc2 ? fmt(mediaFin) : ""}</td>
                      {govConfig.exibirFaltas && <td className={s.faltasFinalCell}>{disc2 ? faltasFin : ""}</td>}
                      <td className={s.situacaoCell}>{disc2 ? sitFinal : ""}</td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        ) : (
          <table className={s.tabela}>
            <thead>
              <tr>
                <th rowSpan={3} className={s.cabDisc}>
                  Componentes<br />Curriculares
                </th>
                <th colSpan={govConfig.exibirFaltas ? 8 : 4} className={s.anoHeader}>
                  {ANO_CORRENTE}
                </th>
                <th rowSpan={2} className={s.mediaCell} style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontWeight: 700, fontSize: '0.7rem', padding: '4px 2px', minWidth: 24 }}>
                  Média
                </th>
                <th rowSpan={2} colSpan={govConfig.exibirFaltas ? 2 : 1} className={s.resultadoHeader}>
                  Resultado Final
                </th>
                <th rowSpan={3} className={s.situacaoHeader}>
                  Situação<br />Final
                </th>
              </tr>
              <tr>
                {[1, 2, 3, 4].map((i) => (
                  <th key={`bim${i}`} colSpan={govConfig.exibirFaltas ? 2 : 1} className={s.bimestreHeader}>
                    {i}º BIM.
                  </th>
                ))}
              </tr>
              <tr>
                {[1, 2, 3, 4].map((i) => (
                  <React.Fragment key={`sub${i}`}>
                    <th className={s.rotated}>Notas</th>
                    {govConfig.exibirFaltas && <th className={s.rotated}>Faltas</th>}
                  </React.Fragment>
                ))}
                <th className={s.rotated}>Média</th>
                <th className={s.rotated}>Notas</th>
                {govConfig.exibirFaltas && <th className={s.rotated}>Faltas</th>}
              </tr>
            </thead>
            <tbody>
              {disciplinas.map((disc) => {
                const bims = [1, 2, 3, 4].map((b) => findNota(disc.id, b));
                const media = calcMedia(bims);
                const mediaFin = media;
                const faltasFin = bims.reduce((a, b) => a + (Number(b.faltas) || 0), 0);

                return (
                  <tr key={disc.id}>
                    <td className={s.disc}>{disc.nome}</td>
                    {bims.map((x, i) => (
                      <React.Fragment key={`b${i}`}>
                        <td className={s.notaCell}>
                          {x.nota != null ? fmt(Number(x.nota).toFixed(2)) : ""}
                        </td>
                        {govConfig.exibirFaltas && (
                          <td className={s.faltaCell}>
                            {x.faltas != null ? x.faltas : ""}
                          </td>
                        )}
                      </React.Fragment>
                    ))}
                    <td className={s.mediaCell}>{fmt(media)}</td>
                    <td className={s.finalCell}>{fmt(mediaFin)}</td>
                    {govConfig.exibirFaltas && (
                      <td className={s.faltasFinalCell}>{faltasFin || ""}</td>
                    )}
                    <td className={s.situacaoCell}>{getSituacaoFinal(bims)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ──── RODAPÉ COM RANKINGS ──── */}
      <div className={s.rodape}>
        {/* Soma total + Médias por Bimestre */}
        <div className={s.somaNotas}>
          <span className={s.somaNotasLabel}>Soma das notas:</span>
          <span className={s.somaNotasValor}>{fmt(somaNotas)}</span>

          {/* 4 Badges de Média por Bimestre (governança: exibirMediaRodape) */}
          {govConfig.exibirMediaRodape && (
            <div className={s.mediasBimGrid}>
              {[1, 2, 3, 4].map((bim) => {
                const discsDoBim =
                  aluno?.regime === "semestral"
                    ? (bim <= 2
                        ? (disciplinasSem1.length > 0 ? disciplinasSem1 : disciplinas)
                        : (disciplinasSem2.length > 0 ? disciplinasSem2 : disciplinas))
                    : disciplinas;
                const notasDoBim = discsDoBim
                  .map((disc) => findNota(disc.id, bim))
                  .map((x) => x.nota)
                  .filter((x) => x != null && x !== "");
                const mediaBim = notasDoBim.length
                  ? (notasDoBim.reduce((a, b) => Number(a) + Number(b), 0) / notasDoBim.length).toFixed(2)
                  : null;

                return (
                  <div key={bim} className={s.mediaBimBadge} title={`Média geral do ${bim}º bimestre`}>
                    <span className={s.mediaBimLabel}>{bim}º Bim</span>
                    {mediaBim ? (
                      <span className={s.mediaBimValor}>{fmt(mediaBim)}</span>
                    ) : (
                      <span className={s.mediaBimVazio}>—</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Grid de Rankings (governança: exibirRanking) */}
        {govConfig.exibirRanking && (
          <div className={s.rankingGrid}>
            <RankingCard icon="📊" titulo="Ranking Turma" data={ranking?.turma} />
            <RankingCard icon="📚" titulo="Ranking Série" data={ranking?.serie} />
            <RankingCard icon="🕐" titulo="Ranking Turno" data={ranking?.turno} />
            <RankingCard icon="🏆" titulo="Ranking Escola" data={ranking?.escola} />
          </div>
        )}

        {/* Observações */}
        <div className={s.observacoes}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
            Observações:
          </strong>
          <span>Procure sempre melhorar suas notas e frequência escolar!</span>
        </div>

        {/* Botão Imprimir */}
        {exibirBotaoImprimir && (
          <button
            className={s.btnImprimir}
            onClick={() => window.print()}
            type="button"
          >
            🖨️ IMPRIMIR BOLETIM
          </button>
        )}
      </div>
    </div>
  );
}
