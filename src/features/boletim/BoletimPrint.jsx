// src/features/boletim/BoletimPrint.jsx
// ============================================================================
// Componente exclusivo para IMPRESSÃO.
// Suporta dois fluxos:
//  1) Individual → busca aluno + notas + ranking pelo backend
//  2) Em lote (PrintBoletinsTurma.jsx) → recebe dados já pré-carregados
//
// Regras solicitadas (alinhado ao menu Impressão):
//  • Ranking (Escola e Turma) considera SOMENTE 2025.
//  • Soma das notas considera 2024 + 2025.
//  • No fluxo em lote, usa o objeto do aluno já pré-carregado (inclui ranking).
//
// Ajustes implementados:
//  • Busca de ranking via /api/notas/alunos/:alunoId/ranking-completo (novo),
//    com fallback para o endpoint antigo /ranking (apenas escola).
//  • Cache-busting (?ts=Date.now()) para evitar respostas 304.
//  • Normalização de "n.nota" / "n.valor" para compatibilidade.
//  • Mensagem específica quando o aluno não possui notas.
// ============================================================================

import React, { useEffect, useState, useRef } from "react";
import api from "../../services/api";
import styles from "./Boletim.module.css";
import useEscolaLogos from "../../hooks/useEscolaLogos";

const normalizeName = (name) => {
  if (!name) return "";
  let n = name
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
  if (n === "ED. FISICA" || n === "EDUCACAO FISICA") return "EDUCACAO FISICA";
  if (n === "PORTUGUES" || n === "LINGUA PORTUGUESA") return "PORTUGUES";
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

export default function BoletimPrint({
  codigo,
  exibirBotaoImprimir = false,
  onLoaded,
  notasPreCarregadas = null, // fluxo em lote
  alunoPreCarregado = null,   // dados do aluno vindos do backend (podem trazer ranking)
  boletimConfig: boletimConfigProp = null, // config de governança pré-carregada
}) {
  const { logoEsquerda, logoDireita } = useEscolaLogos();
  const [aluno, setAluno] = useState(null);
  const [notas, setNotas] = useState(notasPreCarregadas);
  const [ranking, setRanking] = useState(null);
  const [erro, setErro] = useState("");
  const [showSemNotas, setShowSemNotas] = useState(true);
  const [disciplinasList, setDisciplinasList] = useState([]);

  const initGov = boletimConfigProp || alunoPreCarregado?.boletim_config || null;
  const [govConfig, setGovConfig] = useState({
    exibirFaltas: initGov ? initGov["boletim.exibir_faltas"] !== "0" : true,
    exibirRanking: initGov ? initGov["boletim.exibir_ranking"] !== "0" : true,
    exibirMediaRodape: initGov ? initGov["boletim.exibir_media_rodape"] !== "0" : true,
  });
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  // -------------------------------------------------------------------------
  // Efeito: carrega dados (individual ou em lote)
  // -------------------------------------------------------------------------
  useEffect(() => {
    let cancelado = false;

    async function fetchData() {
      let currentEscolaId = null;
      let currentEtapa = null;
      let currentTurno = null;

      const aplicarGovConfig = (cfgData) => {
        const cfg = cfgData || {};
        const resolved = {
          exibirFaltas: cfg["boletim.exibir_faltas"] !== "0",
          exibirRanking: cfg["boletim.exibir_ranking"] !== "0",
          exibirMediaRodape: cfg["boletim.exibir_media_rodape"] !== "0",
        };
        if (!cancelado) {
          setGovConfig(resolved);
        }
        return resolved;
      };

      const fetchGovConfigByEscola = async (escolaIdRef) => {
        const cfgPrevia = boletimConfigProp || alunoPreCarregado?.boletim_config;
        if (cfgPrevia) {
          return aplicarGovConfig(cfgPrevia);
        }
        const eid = escolaIdRef || localStorage.getItem("escola_id");
        try {
          const resCfg = await api.get("/api/governanca/boletim-config", {
            params: eid ? { escola_id: eid } : {},
          });
          return aplicarGovConfig(resCfg.data);
        } catch {
          return { exibirFaltas: true, exibirRanking: true, exibirMediaRodape: true };
        }
      };

      // ---------------------------------------------------------------
      // Fluxo 2 → Impressão em lote (dados já pré-carregados)
      // ---------------------------------------------------------------
      if (notasPreCarregadas) {
        currentEscolaId = alunoPreCarregado?.escola_id;
        currentEtapa = alunoPreCarregado?.etapa;
        currentTurno = alunoPreCarregado?.turno;

        const govResolved = await fetchGovConfigByEscola(currentEscolaId);

        if (!cancelado) {
          setAluno({
            codigo,
            estudante: alunoPreCarregado?.nome || alunoPreCarregado?.estudante || "",
            turma: alunoPreCarregado?.turma || "",
            turno: alunoPreCarregado?.turno || "",
            id: alunoPreCarregado?.id || null,
            escola_id: alunoPreCarregado?.escola_id || null,
            etapa: alunoPreCarregado?.etapa || null,
          });
          setNotas(notasPreCarregadas);

          // Ranking já vem pronto no fluxo de impressão em lote (somente se governança permitir)
          setRanking(govResolved.exibirRanking ? (alunoPreCarregado?.ranking || null) : null);
          if (Array.isArray(alunoPreCarregado?.disciplinas) && alunoPreCarregado.disciplinas.length > 0) {
            setDisciplinasList(alunoPreCarregado.disciplinas);
          }
        }
      } else {
        // ---------------------------------------------------------------
        // Fluxo 1 → Impressão individual (busca backend)
        // ---------------------------------------------------------------
        try {
          setErro("");
          setShowSemNotas(true);

          // 1) Buscar aluno pelo CÓDIGO
          const resAluno = await api.get(`/api/alunos/${codigo}`);
          if (cancelado) return;
          setAluno(resAluno.data);
          currentEscolaId = resAluno.data.escola_id;
          currentEtapa = resAluno.data.etapa;
          currentTurno = resAluno.data.turno;

          const govResolved = await fetchGovConfigByEscola(currentEscolaId);
          if (cancelado) return;

          // 2) Buscar notas (detalhadas → fallback para básicas)
          const alunoId = resAluno.data.id;
          let resNotas;
          try {
            resNotas = await api.get(`/api/alunos/${alunoId}/notes-detalhadas`);
          } catch {
            try {
              resNotas = await api.get(`/api/alunos/${alunoId}/notas-detalhadas`);
            } catch {
              resNotas = await api.get(`/api/alunos/${alunoId}/notas`);
            }
          }
          if (cancelado) return;

          const dados = Array.isArray(resNotas.data) ? resNotas.data : [];
          // Normalização para compatibilidade (valor → nota)
          const norm = dados.map((n) => ({
            ...n,
            nota:
              n.nota != null
                ? n.nota
                : n.valor != null
                ? Number(n.valor)
                : n.nota,
          }));
          setNotas(norm);

          // 3) Buscar RANKING (Escola + Turma) com fallback (somente se governança permitir)
          if (govResolved.exibirRanking) {
            try {
              // Endpoint novo: escola + turma (formato igual ao PDF/Impressão)
              const rk = await api.get(
                `/api/notas/alunos/${alunoId}/ranking-completo?ts=${Date.now()}`
              );
              if (!cancelado) setRanking(rk.data);
            } catch {
              // Fallback: endpoint antigo (apenas escola)
              try {
                const rkOld = await api.get(
                  `/api/notas/alunos/${alunoId}/ranking?ts=${Date.now()}`
                );
                if (!cancelado) {
                  const r = rkOld.data || {};
                  setRanking({
                    escola:
                      r.ranking != null
                        ? {
                            ranking: r.ranking,
                            total_alunos: r.total_alunos,
                            semNotas: false,
                          }
                        : null,
                    turma: null, // endpoint antigo não retorna ranking por turma
                  });
                }
              } catch {
                if (!cancelado) setRanking(null);
              }
            }
          } else {
            if (!cancelado) setRanking(null);
          }
        } catch (e) {
          if (!cancelado) {
            setErro("Erro ao buscar dados do boletim. Tente novamente.");
            setAluno(null);
          }
        }
      }

      // Buscar disciplinas correspondentes somente quando não vieram pré-carregadas no lote
      const jaTemPreCarregadas =
        Boolean(notasPreCarregadas) &&
        Array.isArray(alunoPreCarregado?.disciplinas) &&
        alunoPreCarregado.disciplinas.length > 0;

      if (currentEscolaId && !jaTemPreCarregadas) {
        try {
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
        } catch (err) {
          console.error("Erro ao carregar disciplinas do aluno:", err);
        }
      }

      if (!cancelado && typeof onLoadedRef.current === "function") {
        onLoadedRef.current();
      }
    }

    fetchData();
    return () => {
      cancelado = true;
    };
  }, [codigo, notasPreCarregadas, alunoPreCarregado, boletimConfigProp]);

  // -------------------------------------------------------------------------
  // Estados de erro e loading
  // -------------------------------------------------------------------------
  if (erro && !aluno) {
    return <div style={{ color: "red", margin: 30, fontSize: 22 }}>{erro}</div>;
  }

  if (!aluno || notas === null) {
    return (
      <div style={{ margin: 30, fontSize: 22, textAlign: "center" }}>
        Carregando notas...
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Lista de disciplinas (com fallback para a lista padrão)
  // -------------------------------------------------------------------------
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

  const disciplinas = (disciplinasList.length > 0 ? disciplinasList : DEFAULT_DISCIPLINAS).map((d) => ({
    ...d,
    nome: String(d.nome || "").toUpperCase(),
  }));

  // -------------------------------------------------------------------------
  // Funções auxiliares
  // -------------------------------------------------------------------------
  const findNota = (discId, ano, bim) => {
    const targetDisc = disciplinas.find((d) => d.id === discId);
    if (!targetDisc) return {};
    const targetNameNorm = normalizeName(targetDisc.nome);

    return (
      notas.find((n) => {
        const noteNameNorm = normalizeName(n.disciplina);
        const matchName = noteNameNorm === targetNameNorm;
        const matchId = n.disciplina_id !== undefined && Number(n.disciplina_id) === Number(discId);

        return (
          (matchId || matchName) &&
          Number(n.ano) === Number(ano) &&
          Number(n.bimestre) === Number(bim)
        );
      }) || {}
    );
  };

  const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

  const calcMedia = (arr) => {
    const hasAnyGrade = arr.some((x) => x.nota != null && x.nota !== "");
    if (!hasAnyGrade) return "";
    const sum = arr.reduce((acc, x) => {
      const val = x.nota != null && x.nota !== "" ? Number(x.nota) : 0;
      return acc + val;
    }, 0);
    return round2(sum / 4).toFixed(2);
  };

  const somaNotas = round2(
    notas
      .map((n) => n.nota || 0)
      .reduce((a, b) => Number(a) + Number(b), 0)
  ).toFixed(2);

  // ── Detecta dinamicamente os dois anos mais recentes das notas ──
  // Garante que o boletim sempre exibe as notas corretas, independente
  // do ano letivo atual (2024/2025, 2025/2026, etc.)
  const anosPresentes = Array.isArray(notas)
    ? [...new Set(notas.map((n) => Number(n.ano)).filter((a) => a > 2000))].sort((a, b) => a - b)
    : [];

  // Sempre mostra exatamente 2 colunas de ano.
  // Se só há 1 ano, o primeiro é (anoAtual - 1); se nenhum, usa os últimos 2 anos.
  const anoAtualDefault = new Date().getFullYear();
  const anoA = anosPresentes.length >= 2
    ? anosPresentes[anosPresentes.length - 2]          // penúltimo ano
    : anosPresentes.length === 1
      ? anosPresentes[0] - 1                           // ano anterior ao único presente
      : anoAtualDefault - 1;                           // fallback
  const anoB = anosPresentes.length >= 1
    ? anosPresentes[anosPresentes.length - 1]          // último ano
    : anoAtualDefault;                                 // fallback

  function getSituacaoFinal(_bA, bB) {
    // Só decide situação quando os 4 bimestres do ano letivo atual (anoB) existem
    const nota4BimB = bB[3]?.nota;
    if (nota4BimB == null || nota4BimB === "")
      return <span style={{ color: "#888" }}>Cursando...</span>;

    const notasValidas = bB
      .map((x) => (x?.nota != null && x?.nota !== "" ? Number(x.nota) : NaN))
      .filter((n) => !isNaN(n));

    if (notasValidas.length < 4)
      return <span style={{ color: "#888" }}>Cursando...</span>;

    const mediaFinal = round2(notasValidas.reduce((a, b) => a + b, 0) / 4);
    return mediaFinal >= 5 ? (
      <span style={{ color: "green", fontWeight: "bold" }}>APROVADO</span>
    ) : (
      <span style={{ color: "red", fontWeight: "bold" }}>RECUPERAÇÃO</span>
    );
  }

  const alunoSemNotas = Array.isArray(notas) && notas.length === 0;

  // -------------------------------------------------------------------------
  // Renderização final
  // -------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-blue-50 p-6 boletimWrapper">
      {/* Aviso quando não há notas (pode ser fechado) */}
      {alunoSemNotas && showSemNotas && (
        <div
          style={{
            background: "#fff3cd",
            border: "1px solid #ffeeba",
            color: "#856404",
            borderRadius: 8,
            padding: 16,
            marginBottom: 20,
            fontSize: 20,
            position: "relative",
            maxWidth: 500,
          }}
        >
          Esse aluno ainda não têm notas registradas.
          <button
            onClick={() => setShowSemNotas(false)}
            style={{
              position: "absolute",
              top: 8,
              right: 16,
              background: "none",
              border: "none",
              fontSize: 22,
              cursor: "pointer",
              color: "#856404",
            }}
            aria-label="Fechar mensagem"
          >
            ×
          </button>
        </div>
      )}

      {/* Cabeçalho */}
      {(() => {
        const escolaInfo = getEscolaDetalhes(aluno?.escola_id);
        const showLogoEsquerda = logoEsquerda && logoEsquerda !== "/logo-escola-left.png";
        const showLogoDireita = logoDireita && logoDireita !== "/logo-escola-right.png";

        return (
          <div className="bg-white rounded-lg shadow p-4 flex justify-center items-center mb-4">
            {showLogoEsquerda && (
              <img
                src={logoEsquerda}
                alt="Logo esquerda"
                className="h-[6rem] mr-4"
                onError={e => { e.target.style.display = "none"; }}
              />
            )}
            <div className="text-center">
              <div>{escolaInfo.estado}</div>
              <div>SECRETARIA DE ESTADO DE EDUCAÇÃO – {escolaInfo.cre}</div>
              <div>{escolaInfo.nome}</div>
              <div>INEP {escolaInfo.inep}</div>
            </div>
            {showLogoDireita && (
              <img
                src={logoDireita}
                alt="Logo direita"
                className="h-[4.5rem] ml-4"
                onError={e => { e.target.style.display = "none"; }}
              />
            )}
          </div>
        );
      })()}

      {/* Dados do aluno */}
      <div className="bg-gray-200 rounded-lg shadow p-4 mb-4 grid grid-cols-2 gap-x-8">
        <div className="space-y-1">
          <div>
            <strong>CÓDIGO:</strong> {aluno.codigo}
          </div>
          <div>
            <strong>TURNO:</strong> {aluno.turno}
          </div>
        </div>
        <div className="space-y-1 text-left">
          <div>
            <strong>ESTUDANTE:</strong> {aluno.estudante}
          </div>
          <div>
            <strong>TURMA:</strong> {aluno.turma}
          </div>
        </div>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto bg-white rounded-lg shadow mb-4">
        <table className="min-w-full border-separate" style={{ borderSpacing: 0 }}>
          <thead>
            <tr>
              <th rowSpan={3} className={styles.cabDisc}>
                Componentes<br />Curriculares
              </th>
              <th colSpan={govConfig.exibirFaltas ? 9 : 5} className={styles.ano2024}>{anoA}</th>
              <th colSpan={govConfig.exibirFaltas ? 9 : 5} className={styles.ano2025}>{anoB}</th>
              <th rowSpan={2} colSpan={govConfig.exibirFaltas ? 2 : 1} className={styles.final}>Resultado Final</th>
              <th rowSpan={3} className={styles.situacao}>Situação Final</th>
            </tr>
            <tr>
              {[1, 2, 3, 4].map((i) => (
                <th key={`24b${i}`} colSpan={govConfig.exibirFaltas ? 2 : 1}>{`${i}º BIM.`}</th>
              ))}
              <th rowSpan={2} className={styles.rotated}>Média</th>
              {[1, 2, 3, 4].map((i) => (
                <th key={`25b${i}`} colSpan={govConfig.exibirFaltas ? 2 : 1}>{`${i}º BIM.`}</th>
              ))}
              <th rowSpan={2} className={styles.rotated}>Média</th>
            </tr>
            <tr>
              {[...Array(8)].map((_, idx) => (
                <React.Fragment key={idx}>
                  <th className={styles.rotated}>Notas</th>
                  {govConfig.exibirFaltas && <th className={styles.rotated}>Faltas</th>}
                </React.Fragment>
              ))}
              <th className={styles.rotated}>Notas</th>
              {govConfig.exibirFaltas && <th className={styles.rotated}>Faltas</th>}
            </tr>
          </thead>
          <tbody>
            {/* Linhas por disciplina */}
            {disciplinas.map((disc) => {
              const bA = [1, 2, 3, 4].map((b) => findNota(disc.id, anoA, b));
              const bB = [1, 2, 3, 4].map((b) => findNota(disc.id, anoB, b));

              const mA = calcMedia(bA);
              const mB = calcMedia(bB);

              const mediaFin = mB;
              const faltasFin = bB.reduce((a, b) => a + (Number(b.faltas) || 0), 0);

              return (
                <tr key={disc.id}>
                  <td className={styles.disc}>{disc.nome}</td>
                  {bA.map((x, i) => (
                    <React.Fragment key={`A-${i}`}>
                      <td>{x.nota != null ? Number(x.nota).toFixed(2).replace(".", ",") : ""}</td>
                      {govConfig.exibirFaltas && <td>{x.faltas != null ? x.faltas : ""}</td>}
                    </React.Fragment>
                  ))}
                  <td>{mA.replace(".", ",")}</td>

                  {bB.map((x, i) => (
                    <React.Fragment key={`B-${i}`}>
                      <td>{x.nota != null ? Number(x.nota).toFixed(2).replace(".", ",") : ""}</td>
                      {govConfig.exibirFaltas && <td>{x.faltas != null ? x.faltas : ""}</td>}
                    </React.Fragment>
                  ))}
                  <td>{mB.replace(".", ",")}</td>

                  <td className={styles.finalCell}>{mediaFin.replace(".", ",")}</td>
                  {govConfig.exibirFaltas && <td className={styles.faltasCell}>{faltasFin || ""}</td>}
                  <td className={styles.situacaoCell}>{getSituacaoFinal(bA, bB)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Rodapé com Rankings (padronizado com o PDF / Impressão) */}
      <div className="bg-yellow-100 rounded-lg shadow p-4 flex justify-between items-center">
        <div>
          <div>
            <strong>Soma das notas:</strong> {somaNotas.replace(".", ",")}
          </div>

          {govConfig.exibirRanking && (
            <>
              {/* Ranking Escola */}
              <div>
                <strong>Ranking Escola:</strong>{" "}
                {ranking?.escola ? (
                  ranking.escola.semNotas ? (
                    "Estudante não tem nota para entrar no ranking"
                  ) : (
                    `${ranking.escola.ranking}/${ranking.escola.total_alunos}`
                  )
                ) : (
                  "Calculando..."
                )}
              </div>

              {/* Ranking Turma */}
              <div>
                <strong>Ranking Turma:</strong>{" "}
                {ranking?.turma ? (
                  ranking.turma.semNotas ? (
                    "Estudante não tem nota para entrar no ranking"
                  ) : (
                    `${ranking.turma.ranking}/${ranking.turma.total_alunos}`
                  )
                ) : (
                  "Calculando..."
                )}
              </div>
            </>
          )}

          <div>
            <strong>Observações:</strong> Atenção!! Procure sempre melhorar suas médias e notas!!
          </div>
        </div>

        {exibirBotaoImprimir && (
          <button className="px-4 py-2 border rounded" onClick={() => window.print()}>
            IMPRIMIR
          </button>
        )}
      </div>
    </div>
  );
}
