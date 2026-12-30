import React, { useState, useEffect } from "react";
import api from "../../../services/api";
import ModalBoletimAnual from "../../boletim/ModalBoletimAnual";
import ModalFichaAluno from "./ModalFichaAluno";
import ModalZoomFoto from "./ModalZoomFoto";
import ModalRegistroConselhoPedagogico from "./ModalRegistroConselhoPedagogico";
import ModalMapaNotaPedagogico from "./ModalMapaNota";
import ModalMediaAnualPedagogico from "./ModalMediaAnual";
import ModalDeliberacaoConselho, { obterEstiloDeliberacao } from "./ModalDeliberacaoConselho";
import {
  EyeIcon,
  DocumentTextIcon,
  IdentificationIcon,
  PencilIcon,
} from "@heroicons/react/24/outline";
import { getFotoURL } from "../../../utils/foto";

function normalizaTexto(str) {
  if (!str) return "";
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Helper: ano letivo com data de corte 31/jan (espelha a lógica do backend)
function anoLetivoPadrao() {
  const hoje = new Date();
  const mes = hoje.getMonth() + 1;
  return mes <= 1 ? hoje.getFullYear() - 1 : hoje.getFullYear();
}

export default function ConselhoClasse() {
  const [turnoSelecionado, setTurnoSelecionado] = useState(null);
  const [turmas, setTurmas] = useState([]);
  const [turmaSelecionada, setTurmaSelecionada] = useState(null);
  const [alunosTurma, setAlunosTurma] = useState([]);
  const [loadingAlunos, setLoadingAlunos] = useState(false);
  const [loadingTurmas, setLoadingTurmas] = useState(false);

  // Ano Letivo
  const [anosLetivos, setAnosLetivos] = useState([]);
  const [anoLetivo, setAnoLetivo] = useState(anoLetivoPadrao());

  // Boletim
  const [modalBoletimOpen, setModalBoletimOpen] = useState(false);
  const [codigoAlunoBoletim, setCodigoAlunoBoletim] = useState(null);

  // Ficha do Estudante (modal)
  const [modalFichaOpen, setModalFichaOpen] = useState(false);
  const [codigoAlunoFicha, setCodigoAlunoFicha] = useState(null);

  // Cache-buster p/ fotos na lista
  const [fotoStamp, setFotoStamp] = useState(0);

  // Zoom da Foto
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomSrc, setZoomSrc] = useState("");
  const [zoomAlt, setZoomAlt] = useState("");

  // Registro de Conselho de Classe
  const [modalRegistroOpen, setModalRegistroOpen] = useState(false);
  const [alunoRegistro, setAlunoRegistro] = useState(null);

  // Mapa de Nota
  const [modalMapaNotaOpen, setModalMapaNotaOpen] = useState(false);

  // Média Anual
  const [modalMediaAnualOpen, setModalMediaAnualOpen] = useState(false);

  // Deliberação Soberana & Ata do Conselho (Res. nº 2/2023–CEDF)
  const [modalDeliberacaoOpen, setModalDeliberacaoOpen] = useState(false);
  const [alunoDeliberacaoFocoId, setAlunoDeliberacaoFocoId] = useState(null);
  const [deliberacoesPorAlunoId, setDeliberacoesPorAlunoId] = useState({});
  const [ataFechadaTurma, setAtaFechadaTurma] = useState(false);

  const carregarDeliberacoesTurma = async (turmaIdAlvo, anoAlvo) => {
    if (!turmaIdAlvo) return;
    try {
      const { data } = await api.get("/api/conselho/deliberacoes", {
        params: { turma_id: turmaIdAlvo, ano_letivo: anoAlvo, periodo: "FINAL" },
      });
      if (data?.ok) {
        const mapa = {};
        for (const al of data.alunos || []) {
          if (al.deliberacao) {
            mapa[al.aluno_id] = al.deliberacao;
          }
        }
        setDeliberacoesPorAlunoId(mapa);
        setAtaFechadaTurma(Boolean(data.ata?.fechada));
      }
    } catch {
      setDeliberacoesPorAlunoId({});
      setAtaFechadaTurma(false);
    }
  };

  function abrirModalBoletim(codigo) {
    setCodigoAlunoBoletim(codigo);
    setModalBoletimOpen(true);
  }

  function abrirModalFicha(codigo) {
    setCodigoAlunoFicha(codigo);
    setModalFichaOpen(true);
  }

  function abrirModalRegistro(aluno) {
    setAlunoRegistro(aluno);
    setModalRegistroOpen(true);
  }

  const turnos = ["Matutino", "Vespertino", "Noturno"];

  useEffect(() => {
    async function carregarAnos() {
      try {
        const res = await api.get("/api/matriculas/anos");
        setAnosLetivos(Array.isArray(res.data) ? res.data : []);
      } catch {
        setAnosLetivos([anoLetivoPadrao()]);
      }
    }
    carregarAnos();
    fetchTurmas();
    // eslint-disable-next-line
  }, []);

  const fetchTurmas = async () => {
    setLoadingTurmas(true);
    try {
      const escola_id = localStorage.getItem("escola_id") || 1;
      const { data } = await api.get("/api/turmas", {
        params: { escola_id },
      });
      setTurmas(data);
    } catch (error) {
      console.error("Erro ao buscar turmas:", error);
      setTurmas([]);
    } finally {
      setLoadingTurmas(false);
    }
  };

  const turmasFiltradas = turmas.filter(
    (t) =>
      turnoSelecionado &&
      normalizaTexto(t.turno) === normalizaTexto(turnoSelecionado) &&
      Number(t.ano) === anoLetivo
  );

  const handleClickTurno = (turno) => {
    setTurnoSelecionado(turno);
    setTurmaSelecionada(null);
    setAlunosTurma([]);
  };

  const handleClickTurma = async (turma) => {
    setTurmaSelecionada(turma);
    setLoadingAlunos(true);
    setAlunosTurma([]);
    setDeliberacoesPorAlunoId({});
    setAtaFechadaTurma(false);
    try {
      const escola_id = localStorage.getItem("escola_id") || 1;
      const { data } = await api.get(`/api/alunos`, {
        params: { turma_id: turma.id, ano_letivo: anoLetivo, contexto: "conselho" },
      });
      setAlunosTurma(data?.alunos || data || []);
      carregarDeliberacoesTurma(turma.id, anoLetivo);
    } catch (err) {
      console.error("Erro ao buscar alunos da turma:", err);
    } finally {
      setLoadingAlunos(false);
    }
  };

  // Fechou a ficha → força reload das fotos na lista
  const handleCloseFicha = () => {
    setModalFichaOpen(false);
    setFotoStamp(Date.now()); // muda a URL das imagens e força novo GET
  };

  return (
    <div className="p-6">
      <h1
        className="text-5xl font-bold text-center text-blue-900 mb-6"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        Conselho de Classe
      </h1>

      {/* Filtro de Ano Letivo */}
      <div className="flex justify-center mb-8">
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg shadow-sm border border-blue-200">
          <label htmlFor="filtro-ano" className="text-sm font-semibold text-gray-700">Ano Letivo:</label>
          <select
            id="filtro-ano"
            value={anoLetivo}
            onChange={(e) => {
              setAnoLetivo(Number(e.target.value));
              setTurnoSelecionado(null);
              setTurmaSelecionada(null);
              setAlunosTurma([]);
            }}
            className="border rounded px-2 py-1 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {anosLetivos.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Botões de Turnos */}
      <div className="flex justify-center gap-4 mb-10">
        {turnos.map((turno) => (
          <button
            key={turno}
            onClick={() => handleClickTurno(turno)}
            className={`px-8 py-4 text-xl font-semibold rounded-xl shadow-md transition transform hover:scale-105 ${
              turnoSelecionado === turno
                ? "bg-green-600 text-white"
                : "bg-white text-blue-800 border border-blue-400 hover:bg-blue-100"
            }`}
          >
            {turno}
          </button>
        ))}
      </div>

      {/* Cards de Turmas */}
      {turnoSelecionado && (
        <div className="flex flex-wrap justify-center gap-4 mb-8">
          {loadingTurmas ? (
            <p className="w-full text-center text-gray-500">
              Turmas sendo carregadas...
            </p>
          ) : turmasFiltradas.length > 0 ? (
            turmasFiltradas.map((turma) => (
              <div
                key={turma.id}
                onClick={() => handleClickTurma(turma)}
                className={`bg-gradient-to-b from-blue-200 to-blue-50 rounded-lg px-6 py-3 shadow-md cursor-pointer hover:shadow-xl transition-transform hover:scale-105 text-center font-bold text-blue-900 text-base flex items-center justify-center whitespace-nowrap min-w-[120px] ${
                  turmaSelecionada?.id === turma.id ? "ring-2 ring-green-600" : ""
                }`}
              >
                {turma.turma}
              </div>
            ))
          ) : (
            <p className="w-full text-center text-gray-500">
              Nenhuma turma encontrada para {turnoSelecionado} no ano {anoLetivo}.
            </p>
          )}
        </div>
      )}

      {/* Lista de Alunos */}
      {turmaSelecionada && (
        <div className="bg-white rounded-lg shadow-md p-4">
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
            <h2 className="text-2xl font-semibold text-blue-800" style={{ margin: 0 }}>
              Alunos da Turma {turmaSelecionada.turma}
            </h2>
            <button
              onClick={() => setModalMapaNotaOpen(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 14px",
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
                border: "2px solid #3b82f6",
                backgroundColor: "#eff6ff",
                color: "#1d4ed8",
                transition: "all 0.15s",
                boxShadow: "0 2px 6px rgba(59,130,246,0.15)",
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = "#3b82f6"; e.currentTarget.style.color = "#fff"; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = "#eff6ff"; e.currentTarget.style.color = "#1d4ed8"; }}
            >
              📊 MAPA DE NOTA
            </button>
            <button
              onClick={() => setModalMediaAnualOpen(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 14px",
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
                border: "2px solid #3b82f6",
                backgroundColor: "#eff6ff",
                color: "#1d4ed8",
                transition: "all 0.15s",
                boxShadow: "0 2px 6px rgba(59,130,246,0.15)",
              }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = "#3b82f6"; e.currentTarget.style.color = "#fff"; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = "#eff6ff"; e.currentTarget.style.color = "#1d4ed8"; }}
            >
              📈 MÉDIA ANUAL
            </button>
            <button
              onClick={() => {
                setAlunoDeliberacaoFocoId(null);
                setModalDeliberacaoOpen(true);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 14px",
                borderRadius: "8px",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
                border: ataFechadaTurma ? "2px solid #059669" : "2px solid #7c3aed",
                backgroundColor: ataFechadaTurma ? "#ecfdf5" : "#f5f3ff",
                color: ataFechadaTurma ? "#047857" : "#6d28d9",
                transition: "all 0.15s",
                boxShadow: "0 2px 6px rgba(124,58,237,0.15)",
              }}
            >
              {ataFechadaTurma ? "🔒 ATA ASSINADA" : "⚖️ DELIBERAÇÃO FINAL / ATA"}
            </button>
          </div>

          {loadingAlunos ? (
            <p className="text-center text-gray-500">Carregando alunos...</p>
          ) : alunosTurma.length > 0 ? (
            <table className="w-full">
              <tbody>
                {alunosTurma.map((aluno) => {
                  // Prioridade: foto_url canônica vinda do backend (Spaces)
                  // Fallback: lógica legada do getFotoURL(aluno)
                  const baseFoto = aluno?.foto_url || getFotoURL(aluno);

                  const fotoSrc =
                    baseFoto && fotoStamp
                      ? `${baseFoto}${baseFoto.includes("?") ? "&" : "?"}t=${fotoStamp}`
                      : baseFoto;

                  return (
                    <tr key={aluno.id} className="hover:bg-gray-50">
                      {/* Foto */}
                      <td className="py-2 px-2 text-center">
                        <img
                          key={`${aluno.codigo}-${fotoStamp}`}
                          src={fotoSrc}
                          alt={`Foto de ${aluno.estudante}`}
                          className="w-12 h-12 rounded-full object-cover mx-auto cursor-pointer"
                          onClick={() => {
                            setZoomSrc(fotoSrc);
                            setZoomAlt(`Foto de ${aluno.estudante}`);
                            setZoomOpen(true);
                          }}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src =
                              "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Crect width='100%25' height='100%25' rx='48' ry='48' fill='%23e5e7eb'/%3E%3Ctext x='50%25' y='54%25' dominant-baseline='middle' text-anchor='middle' font-family='Arial' font-size='12' fill='%236b7280'%3ESem%20foto%3C/text%3E%3C/svg%3E";
                          }}
                        />
                      </td>

                      {/* Nome + Badge de Deliberação Final */}
                      <td className="py-2 px-2 text-left font-medium">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{aluno.estudante}</span>
                          {deliberacoesPorAlunoId[aluno.id] && (() => {
                            const st = obterEstiloDeliberacao(
                              deliberacoesPorAlunoId[aluno.id].deliberacao_status
                            );
                            return (
                              <span
                                style={{
                                  backgroundColor: st.bg,
                                  color: st.text,
                                  border: `1px solid ${st.border}`,
                                  borderRadius: 999,
                                  padding: "1px 8px",
                                  fontSize: "0.7rem",
                                  fontWeight: 700,
                                }}
                              >
                                {st.label}
                              </span>
                            );
                          })()}
                        </div>
                      </td>

                      {/* Ações */}
                      <td className="py-2 px-2 text-center">
                        <div className="flex justify-center gap-3">
                          <button
                            onClick={() => abrirModalRegistro(aluno)}
                            title="Registro de Conselho de Classe"
                          >
                            <EyeIcon className="h-6 w-6 text-gray-600 hover:text-blue-600" />
                          </button>

                          <button
                            onClick={() => abrirModalBoletim(aluno.codigo)}
                            title="Visualizar boletim"
                          >
                            <DocumentTextIcon className="h-6 w-6 text-gray-600 hover:text-green-600" />
                          </button>

                          <button
                            onClick={() => abrirModalFicha(aluno.codigo)}
                            title="Ficha do estudante"
                          >
                            <IdentificationIcon className="h-6 w-6 text-gray-600 hover:text-purple-600" />
                          </button>

                          <button
                            onClick={() => {
                              setAlunoDeliberacaoFocoId(aluno.id);
                              setModalDeliberacaoOpen(true);
                            }}
                            title="Deliberação Final do Conselho de Classe"
                          >
                            <PencilIcon className="h-6 w-6 text-gray-600 hover:text-yellow-600" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="text-center text-gray-500">Nenhum aluno encontrado.</p>
          )}
        </div>
      )}

      {/* Modais */}
      {modalBoletimOpen && (
        <ModalBoletimAnual
          open={modalBoletimOpen}
          codigo={codigoAlunoBoletim}
          onClose={() => setModalBoletimOpen(false)}
        />
      )}

      {modalFichaOpen && (
        <ModalFichaAluno
          open={modalFichaOpen}
          codigo={codigoAlunoFicha}
          onClose={handleCloseFicha}
        />
      )}

      {zoomOpen && (
        <ModalZoomFoto
          open={zoomOpen}
          src={zoomSrc}
          alt={zoomAlt}
          onClose={() => setZoomOpen(false)}
        />
      )}

      {modalRegistroOpen && (
        <ModalRegistroConselhoPedagogico
          open={modalRegistroOpen}
          aluno={alunoRegistro}
          turmaId={turmaSelecionada?.id ?? null}
          anoLetivo={anoLetivo}
          onClose={() => setModalRegistroOpen(false)}
        />
      )}

      {modalDeliberacaoOpen && turmaSelecionada && (
        <ModalDeliberacaoConselho
          open={modalDeliberacaoOpen}
          turma={turmaSelecionada}
          anoLetivo={anoLetivo}
          alunoFocoId={alunoDeliberacaoFocoId}
          onClose={() => setModalDeliberacaoOpen(false)}
          onSaved={() => carregarDeliberacoesTurma(turmaSelecionada.id, anoLetivo)}
        />
      )}

      {modalMapaNotaOpen && turmaSelecionada && (
        <ModalMapaNotaPedagogico
          turma={turmaSelecionada}
          anoLetivo={anoLetivo}
          onClose={() => setModalMapaNotaOpen(false)}
        />
      )}

      {modalMediaAnualOpen && turmaSelecionada && (
        <ModalMediaAnualPedagogico
          turma={turmaSelecionada}
          anoLetivo={anoLetivo}
          onClose={() => setModalMediaAnualOpen(false)}
        />
      )}
    </div>
  );
}
