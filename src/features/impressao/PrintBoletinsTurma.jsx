// src/features/impressao/PrintBoletinsTurma.jsx
// ============================================================================
// Componente exclusivo para renderizar boletins em lote (um por página).
// Utiliza a rota /api/impressao/boletins, que retorna todos os alunos
// da turma já com suas notas detalhadas, evitando múltiplas requisições.
// Fluxo de automação real: sem botão manual, apenas container invisível.
// Usa BoletimAnual (ano único) em vez do modelo de dois anos.
// ============================================================================

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import BoletimAnual from "../boletim/BoletimAnual"; // ← layout de um único ano letivo
import BoletimPrint from "../boletim/BoletimPrint"; // ← layout de 2 anos (quando boletim.exibir_ano_anterior = "1")
import api from "../../services/api";
import useEscolaLogos from "../../hooks/useEscolaLogos";

export default function PrintBoletinsTurma() {
  // -------------------------------------------------------------------------
  // Captura parâmetros da URL: turma_id, secret, ano
  // Exemplo: /print/boletins?turma_id=150&secret=123456&ano=2026
  // -------------------------------------------------------------------------
  const params = new URLSearchParams(window.location.search);
  const turma_id = params.get("turma_id");
  const secret = params.get("secret");
  const anoParam = params.get("ano");  // ano letivo selecionado (ex: "2026")
  const aluno_id = params.get("aluno_id"); // se presente, filtra apenas para este aluno

  // Pré-aquece o cache de logos da escola logo na montagem do container pai
  const { loading: logosLoading } = useEscolaLogos();

  // -------------------------------------------------------------------------
  // Estados locais
  // -------------------------------------------------------------------------
  const [alunos, setAlunos] = useState([]);
  const [boletimConfig, setBoletimConfig] = useState(null);
  const [carregado, setCarregado] = useState(false);
  const [erroApi, setErroApi] = useState(null);
  const [codigosProntos, setCodigosProntos] = useState(() => new Set());
  const [forcarProntoTimeout, setForcarProntoTimeout] = useState(false);

  const printRef = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // -------------------------------------------------------------------------
  // Busca os boletins da turma com timeout estendido (90s) + 1 retry automático.
  // NUNCA mascara falha técnica/timeout como "Nenhum aluno encontrado".
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!turma_id) return;
    let cancelado = false;

    const url = `/api/impressao/boletins?turma_id=${turma_id}${
      aluno_id ? `&aluno_id=${encodeURIComponent(aluno_id)}` : ""
    }${anoParam ? `&ano=${encodeURIComponent(anoParam)}` : ""}${secret ? `&secret=${secret}` : ""}`;

    async function carregarComRetry() {
      setErroApi(null);
      setCarregado(false);
      setCodigosProntos(new Set());
      setForcarProntoTimeout(false);

      let ultimaFalha = null;
      for (let tentativa = 1; tentativa <= 2; tentativa++) {
        try {
          const res = await api.get(url, { timeout: 90000 });
          if (cancelado) return;

          let resultado = [];
          let cfg = res.data?.boletim_config || res.data?.data?.boletim_config || null;

          if (Array.isArray(res.data?.alunos)) {
            resultado = res.data.alunos;
          } else if (Array.isArray(res.data?.data?.alunos)) {
            resultado = res.data.data.alunos;
          }

          if (aluno_id && resultado.length > 1) {
            resultado = resultado.filter(
              (a) =>
                String(a.id) === String(aluno_id) ||
                String(a.codigo) === String(aluno_id) ||
                Number(a.id) === Number(aluno_id)
            );
          }

          if (!cfg && resultado.length > 0 && resultado[0]?.boletim_config) {
            cfg = resultado[0].boletim_config;
          }

          if (!cfg) {
            const escId = resultado[0]?.escola_id || localStorage.getItem("escola_id");
            if (escId) {
              try {
                const cfgRes = await api.get("/api/governanca/boletim-config", {
                  params: { escola_id: escId },
                  timeout: 15000,
                });
                cfg = cfgRes.data?.config || null;
              } catch {
                cfg = null;
              }
            }
          }

          if (!cancelado) {
            setBoletimConfig(cfg);
            setAlunos(resultado);
            setErroApi(null);
            setCarregado(true);
          }
          return;
        } catch (err) {
          ultimaFalha = err;
          console.error(`[PrintBoletinsTurma] Tentativa ${tentativa}/2 falhou:`, err?.message || err);
          if (tentativa < 2 && !cancelado) {
            await new Promise((r) => setTimeout(r, 1200));
          }
        }
      }

      if (!cancelado) {
        const msg =
          ultimaFalha?.response?.data?.error ||
          ultimaFalha?.response?.data?.message ||
          ultimaFalha?.message ||
          "Falha de comunicação ao carregar os boletins da turma.";
        setErroApi(msg);
        setCarregado(true);
      }
    }

    carregarComRetry();
    return () => {
      cancelado = true;
    };
  }, [turma_id, secret, aluno_id, anoParam]);

  const alunosValidos = useMemo(
    () => (alunos || []).filter((a) => a && a.codigo),
    [alunos]
  );

  // Safety timeout para liberar #render-completo caso algum card individual demore além do esperado
  useEffect(() => {
    if (!carregado || erroApi || alunosValidos.length === 0) return;
    const t = setTimeout(() => setForcarProntoTimeout(true), 5000);
    return () => clearTimeout(t);
  }, [carregado, erroApi, alunosValidos.length]);

  const registrarCardPronto = useCallback((codigoAluno) => {
    if (!codigoAluno) return;
    setCodigosProntos((prev) => {
      if (prev.has(String(codigoAluno))) return prev;
      const next = new Set(prev);
      next.add(String(codigoAluno));
      return next;
    });
  }, []);

  const todosCardsProntos =
    carregado &&
    !erroApi &&
    (alunosValidos.length === 0 ||
      forcarProntoTimeout ||
      (codigosProntos.size >= alunosValidos.length && !logosLoading));

  if (!carregado) {
    return (
      <div
        style={{
          color: "#1e293b",
          fontSize: 22,
          textAlign: "center",
          margin: 40,
        }}
      >
        Carregando boletins...
      </div>
    );
  }

  // Em caso de falha real de API/timeout, sinaliza #render-erro (NUNCA gera PDF falso de "Nenhum aluno encontrado")
  if (erroApi) {
    return (
      <div
        id="render-erro"
        data-error={erroApi}
        style={{
          color: "#b91c1c",
          fontSize: 20,
          textAlign: "center",
          margin: 40,
        }}
      >
        Erro ao carregar boletins da turma: {erroApi}
      </div>
    );
  }

  return (
    <div id="boletins-pronto" style={{ background: "#fff", margin: 0, padding: 0 }}>
      {alunosValidos.length === 0 ? (
        <div
          style={{
            color: "#b91c1c",
            fontSize: 22,
            textAlign: "center",
            margin: 40,
          }}
        >
          Nenhum aluno encontrado para essa turma.
        </div>
      ) : (
        <div ref={printRef}>
          {alunosValidos.map((aluno, idx) => {
            const cfgEfetiva = aluno.boletim_config || boletimConfig || null;
            const exibirAnoAnterior = String(cfgEfetiva?.["boletim.exibir_ano_anterior"]) === "1";

            return (
              <div
                className="boletim-print-page"
                key={aluno.id || idx}
                style={{
                  pageBreakAfter: idx < alunosValidos.length - 1 ? "always" : "avoid",
                  breakAfter:     idx < alunosValidos.length - 1 ? "always" : "avoid",
                  pageBreakInside: "avoid",
                  breakInside: "avoid",
                  background: "#fff",
                  overflow: "hidden",
                }}
              >
                {exibirAnoAnterior ? (
                  <BoletimPrint
                    codigo={aluno.codigo}
                    alunoPreCarregado={aluno}
                    notasPreCarregadas={aluno.notas}
                    boletimConfig={cfgEfetiva}
                    exibirBotaoImprimir={false}
                    onLoaded={() => registrarCardPronto(aluno.codigo)}
                  />
                ) : (
                  <BoletimAnual
                    codigo={aluno.codigo}
                    alunoPreCarregado={aluno}
                    notasPreCarregadas={aluno.notas}
                    boletimConfig={cfgEfetiva}
                    exibirBotaoImprimir={false}
                    anoLetivo={anoParam ? Number(anoParam) : undefined}
                    onLoaded={() => registrarCardPronto(aluno.codigo)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 🔑 Sinalizador anexado apenas quando todos os boletins e logos concluíram (e sem erro de API) */}
      {todosCardsProntos && <div id="render-completo" style={{ display: "none" }} />}
    </div>
  );
}
