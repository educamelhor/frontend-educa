// src/features/horarios-saas/ModalProtecaoLicencaHorarios.jsx
// ============================================================================
// EDUCA HORÁRIOS — Modal Institucional de Segurança & Proteção de Licença
// 1. Validação OTP de Novo Computador (3º Dispositivo ou Substituição Mensal)
// 2. Solicitação em 1 Clique de Reestruturação Excepcional (DNA Estrutural)
// Auto-montado em portal global para funcionar em qualquer tela do módulo
// ============================================================================

import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import api from "../../services/api";
import { gerarDeviceFingerprintBrowser } from "./horariosAntiAbuseGuard";

export default function ModalProtecaoLicencaHorarios() {
  const [bloqueio, setBloqueio] = useState(null);
  const [replaceDeviceId, setReplaceDeviceId] = useState("");
  const [otpEnviado, setOtpEnviado] = useState(false);
  const [codigoOtp, setCodigoOtp] = useState("");
  const [motivoReestruturacao, setMotivoReestruturacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    const onEventoBloqueio = (ev) => {
      const detail = ev?.detail;
      if (!detail || !detail.code) return;
      setBloqueio(detail);
      setOtpEnviado(false);
      setCodigoOtp("");
      setMotivoReestruturacao("");
      setFeedback(null);
      const lista = Array.isArray(detail.dispositivos_ativos) ? detail.dispositivos_ativos : [];
      setReplaceDeviceId(lista[0]?.id ? String(lista[0].id) : "");
    };

    window.addEventListener("horarios:bloqueio-anti-rateio", onEventoBloqueio);
    return () => window.removeEventListener("horarios:bloqueio-anti-rateio", onEventoBloqueio);
  }, []);

  if (!bloqueio) return null;

  const isDispositivo =
    bloqueio.code === "DESAFIO_OTP_DISPOSITIVO_3" ||
    bloqueio.code === "LIMITE_DISPOSITIVOS_LICENCA_ATINGIDO";
  const isDna = bloqueio.code === "PROTECAO_DNA_ESCOLAR";

  const fechar = () => {
    setBloqueio(null);
    setFeedback(null);
  };

  const handleSolicitarOtp = async () => {
    setEnviando(true);
    setFeedback(null);
    try {
      const fp = await gerarDeviceFingerprintBrowser();
      const { data } = await api.post("/api/horarios-assinatura/dispositivos/solicitar-otp", {
        device_fp: fp,
        replace_device_id: bloqueio.exige_substituicao ? Number(replaceDeviceId) || null : null,
      });
      setOtpEnviado(true);
      setFeedback({
        tipo: "ok",
        texto: data?.message || "Código de 6 dígitos enviado para o e-mail oficial da direção.",
      });
    } catch (err) {
      setFeedback({
        tipo: "erro",
        texto:
          err?.response?.data?.message ||
          "Não foi possível enviar o código de autorização. Tente novamente.",
      });
    } finally {
      setEnviando(false);
    }
  };

  const handleConfirmarOtp = async (e) => {
    e.preventDefault();
    if (String(codigoOtp || "").replace(/\D/g, "").length !== 6) {
      setFeedback({ tipo: "erro", texto: "Digite os 6 números do código enviado por e-mail." });
      return;
    }
    setEnviando(true);
    setFeedback(null);
    try {
      const fp = await gerarDeviceFingerprintBrowser();
      const { data } = await api.post("/api/horarios-assinatura/dispositivos/confirmar-otp", {
        device_fp: fp,
        codigo: String(codigoOtp).replace(/\D/g, ""),
      });
      setFeedback({
        tipo: "ok",
        texto: data?.message || "Computador autorizado com sucesso! Você já pode repetir a operação.",
      });
      setTimeout(() => {
        setBloqueio(null);
        setFeedback(null);
      }, 1400);
    } catch (err) {
      setFeedback({
        tipo: "erro",
        texto: err?.response?.data?.message || "Código inválido ou expirado.",
      });
    } finally {
      setEnviando(false);
    }
  };

  const handleSolicitarReestruturacao = async (e) => {
    e.preventDefault();
    if (String(motivoReestruturacao || "").trim().length < 8) {
      setFeedback({
        tipo: "erro",
        texto: "Descreva brevemente o motivo pedagógico da reestruturação (mínimo 8 caracteres).",
      });
      return;
    }
    setEnviando(true);
    setFeedback(null);
    try {
      const { data } = await api.post("/api/horarios-assinatura/solicitar-reestruturacao", {
        ano_letivo: bloqueio.ano_letivo || null,
        turno: bloqueio.turno || null,
        motivo: motivoReestruturacao.trim(),
      });
      setFeedback({
        tipo: "ok",
        texto:
          data?.message ||
          "Solicitação registrada com sucesso! Nossa equipe institucional fará a liberação em instantes.",
      });
    } catch (err) {
      setFeedback({
        tipo: "erro",
        texto:
          err?.response?.data?.message ||
          "Não foi possível enviar a solicitação no momento. Tente novamente.",
      });
    } finally {
      setEnviando(false);
    }
  };

  const dispositivosAtivos = Array.isArray(bloqueio.dispositivos_ativos)
    ? bloqueio.dispositivos_ativos
    : [];

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "rgba(15, 23, 42, 0.72)",
        backdropFilter: "blur(5px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        fontFamily: "'Montserrat', 'Inter', sans-serif",
      }}
      onClick={fechar}
    >
      <div
        style={{
          background: "#ffffff",
          width: "100%",
          maxWidth: 560,
          borderRadius: 20,
          overflow: "hidden",
          boxShadow: "0 25px 60px -15px rgba(15, 23, 42, 0.45)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: "18px 22px",
            background: isDispositivo
              ? "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)"
              : "linear-gradient(135deg, #1e293b 0%, #312e81 100%)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: 0.8,
                color: "#fbbf24",
              }}
            >
              {isDispositivo
                ? "🔒 Segurança Institucional • Computadores Autorizados"
                : "🛡️ Proteção de Licença Institucional • Matriz Consolidada"}
            </div>
            <h3 style={{ margin: "4px 0 0 0", fontSize: 16.5, fontWeight: 800 }}>
              {isDispositivo
                ? bloqueio.exige_substituicao
                  ? "Limite de 3 Computadores Atingido"
                  : "Confirmação de Novo Computador (3/3)"
                : "Reestruturação Protegida Pós-Exportação"}
            </h3>
          </div>
          <button
            type="button"
            onClick={fechar}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "none",
              background: "rgba(255,255,255,0.16)",
              color: "#fff",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        <div style={{ padding: "20px 22px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              padding: "12px 14px",
              borderRadius: 12,
              background: "#f8fafc",
              border: "1px solid #cbd5e1",
              fontSize: 13,
              lineHeight: 1.5,
              color: "#1e293b",
              fontWeight: 500,
            }}
          >
            {bloqueio.message}
          </div>

          {feedback && (
            <div
              style={{
                padding: "11px 14px",
                borderRadius: 12,
                background: feedback.tipo === "ok" ? "#ecfdf5" : "#fef2f2",
                border: `1px solid ${feedback.tipo === "ok" ? "#6ee7b7" : "#fecaca"}`,
                color: feedback.tipo === "ok" ? "#065f46" : "#b91c1c",
                fontSize: 12.5,
                fontWeight: 700,
              }}
            >
              {feedback.texto}
            </div>
          )}

          {isDispositivo && dispositivosAtivos.length > 0 && (
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: "#475569",
                  textTransform: "uppercase",
                  marginBottom: 6,
                }}
              >
                Computadores vinculados atualmente ({dispositivosAtivos.length}/3):
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {dispositivosAtivos.map((d) => {
                  const selecionado = String(replaceDeviceId) === String(d.id);
                  return (
                    <label
                      key={d.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "9px 12px",
                        borderRadius: 10,
                        border:
                          bloqueio.exige_substituicao && selecionado
                            ? "2px solid #2563eb"
                            : "1px solid #e2e8f0",
                        background:
                          bloqueio.exige_substituicao && selecionado ? "#eff6ff" : "#ffffff",
                        fontSize: 12,
                        cursor: bloqueio.exige_substituicao ? "pointer" : "default",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {bloqueio.exige_substituicao && bloqueio.pode_autorizar_via_otp && (
                          <input
                            type="radio"
                            name="replaceDevice"
                            checked={selecionado}
                            onChange={() => setReplaceDeviceId(String(d.id))}
                          />
                        )}
                        <div>
                          <div style={{ fontWeight: 700, color: "#0f172a" }}>
                            #{d.ordem} • {d.apelido}
                          </div>
                          <div style={{ fontSize: 11, color: "#64748b" }}>
                            Rede: {d.ip_mascarado || "—"} • Último uso: {d.ultimo_acesso || "—"}
                          </div>
                        </div>
                      </div>
                      {bloqueio.exige_substituicao && selecionado && bloqueio.pode_autorizar_via_otp && (
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: "#1d4ed8",
                            background: "#dbeafe",
                            padding: "2px 8px",
                            borderRadius: 99,
                          }}
                        >
                          Substituir este
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {isDispositivo && bloqueio.pode_autorizar_via_otp && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {!otpEnviado ? (
                <button
                  type="button"
                  onClick={handleSolicitarOtp}
                  disabled={enviando}
                  style={{
                    padding: "12px 18px",
                    borderRadius: 12,
                    border: "none",
                    background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
                    color: "#fff",
                    fontWeight: 800,
                    fontSize: 13,
                    cursor: enviando ? "wait" : "pointer",
                  }}
                >
                  {enviando
                    ? "Enviando código de segurança..."
                    : `📧 Enviar Código de 6 Dígitos para ${bloqueio.email_mascarado || "o e-mail da direção"}`}
                </button>
              ) : (
                <form onSubmit={handleConfirmarOtp} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Código de 6 dígitos"
                    value={codigoOtp}
                    onChange={(e) => setCodigoOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    style={{
                      flex: 1,
                      minWidth: 160,
                      padding: "10px 14px",
                      borderRadius: 10,
                      border: "1.5px solid #2563eb",
                      fontSize: 15,
                      fontWeight: 800,
                      letterSpacing: 4,
                      textAlign: "center",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={enviando}
                    style={{
                      padding: "10px 18px",
                      borderRadius: 10,
                      border: "none",
                      background: "#059669",
                      color: "#fff",
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: enviando ? "wait" : "pointer",
                    }}
                  >
                    {enviando ? "Validando..." : "✅ Autorizar Computador"}
                  </button>
                </form>
              )}
            </div>
          )}

          {isDna && (
            <form onSubmit={handleSolicitarReestruturacao} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: "#334155" }}>
                Precisa fazer uma reestruturação legítima na sua escola? Solicite liberação abaixo:
              </label>
              <textarea
                rows={2}
                placeholder="Ex.: Abertura de 4 novas turmas no turno Matutino após matrícula suplementar..."
                value={motivoReestruturacao}
                onChange={(e) => setMotivoReestruturacao(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  fontSize: 12.5,
                  resize: "vertical",
                }}
              />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  onClick={fechar}
                  style={{
                    padding: "9px 14px",
                    borderRadius: 10,
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#475569",
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={enviando}
                  style={{
                    padding: "9px 16px",
                    borderRadius: 10,
                    border: "none",
                    background: "linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)",
                    color: "#fff",
                    fontWeight: 800,
                    fontSize: 12.5,
                    cursor: enviando ? "wait" : "pointer",
                  }}
                >
                  {enviando ? "Enviando..." : "🛡️ Solicitar Liberação de Reestruturação"}
                </button>
              </div>
            </form>
          )}

          {(!isDna && (!isDispositivo || !bloqueio.pode_autorizar_via_otp)) && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <a
                href="https://wa.me/5561999351166?text=Ol%C3%A1!%20Preciso%20de%20apoio%20t%C3%A9cnico%20nos%20computadores%20autorizados%20da%20nossa%20licen%C3%A7a%20do%20Educa%20Hor%C3%A1rios."
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  padding: "9px 14px",
                  borderRadius: 10,
                  background: "#ecfdf5",
                  border: "1px solid #6ee7b7",
                  color: "#065f46",
                  fontWeight: 800,
                  fontSize: 12,
                  textDecoration: "none",
                }}
              >
                💬 Falar com Suporte Educa
              </a>
              <button
                type="button"
                onClick={fechar}
                style={{
                  padding: "9px 16px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#334155",
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: "pointer",
                }}
              >
                Fechar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

let _portalProtecaoRoot = null;

export function garantirPortalModalProtecaoHorarios() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (_portalProtecaoRoot) return;
  let host = document.getElementById("educa-horarios-protecao-portal");
  if (!host) {
    host = document.createElement("div");
    host.id = "educa-horarios-protecao-portal";
    document.body.appendChild(host);
  }
  _portalProtecaoRoot = createRoot(host);
  _portalProtecaoRoot.render(<ModalProtecaoLicencaHorarios />);
}
