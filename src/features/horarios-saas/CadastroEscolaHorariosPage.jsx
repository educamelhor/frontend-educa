// src/features/horarios-saas/CadastroEscolaHorariosPage.jsx
// ============================================================================
// EDUCA HORÁRIOS — Auto-Cadastro Self-Service de Escolas (Concorrência Direta Urânia)
// - Exibição transparente dos Planos Anuais por Faixa de Turmas
// - Criação de Conta com Verificação OTP de 6 dígitos (Sem precisar de pré-cadastro do CEO)
// - Autentica automaticamente no Setup Rápido BNCC (/horarios/setup)
// ============================================================================

import React, { useState, useEffect } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import api from "../../services/api";
import {
  gerarDeviceFingerprintBrowser,
  validarCpfOuCnpjClient,
} from "./horariosAntiAbuseGuard.js";
import { buildHorariosWhatsAppUrl } from "./HorariosLandingPage.jsx";

function formatBRL(v) {
  return Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

const UFS = [
  "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG",
  "PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO",
];

export default function CadastroEscolaHorariosPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const planoQuery = String(searchParams.get("plano") || "").toUpperCase();
  const turmasQuery = Number(searchParams.get("turmas") || 0);
  const origemQuery = searchParams.get("origem") === "publica" ? "publica" : "particular";

  const [etapa, setEtapa] = useState("formulario"); // "formulario" | "otp"
  const [precificacao, setPrecificacao] = useState(null);
  const [loading, setLoading] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [avisoOtp, setAvisoOtp] = useState("");
  const [erro, setErro] = useState("");
  const [codigoOtp, setCodigoOtp] = useState("");

  const [form, setForm] = useState({
    nome_escola: String(searchParams.get("escola") || "").trim(),
    apelido_escola: String(searchParams.get("escola") || "").trim(),
    origem: origemQuery,
    cpf_cnpj: "",
    cidade: "Brasília",
    estado: "DF",
    nome_diretor: String(searchParams.get("gestor") || "").trim(),
    email: "",
    telefone: "",
    senha: "",
    confirmar_senha: "",
  });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Criar Ambiente Grátis | Educa Horários";
    api
      .get("/api/horarios-public/planos")
      .then((res) => setPrecificacao(res.data?.precificacao || null))
      .catch(() => {});
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const handleSolicitarOtp = async (e) => {
    e.preventDefault();
    setErro("");
    if (!validarCpfOuCnpjClient(form.cpf_cnpj)) {
      setErro("Informe um CNPJ (14 dígitos) ou CPF (11 dígitos) válido.");
      return;
    }
    if (String(form.telefone || "").replace(/\D/g, "").length < 10) {
      setErro("Informe um WhatsApp ou telefone válido com DDD.");
      return;
    }
    if (form.senha !== form.confirmar_senha) {
      setErro("A confirmação de senha não confere.");
      return;
    }
    setLoading(true);
    try {
      const device_fp = await gerarDeviceFingerprintBrowser();
      await api.post("/api/horarios-public/solicitar-cadastro", {
        ...form,
        device_fp,
      });
      setAvisoOtp("");
      setEtapa("otp");
    } catch (err) {
      setErro(err?.response?.data?.message || "Erro ao iniciar cadastro da escola.");
    } finally {
      setLoading(false);
    }
  };

  const handleReenviarOtp = async () => {
    setErro("");
    setAvisoOtp("");
    setReenviando(true);
    try {
      const device_fp = await gerarDeviceFingerprintBrowser();
      await api.post("/api/horarios-public/solicitar-cadastro", {
        ...form,
        device_fp,
      });
      setAvisoOtp("✅ Novo código de 6 dígitos enviado! Confira sua caixa de entrada e a pasta Spam.");
    } catch (err) {
      setErro(err?.response?.data?.message || "Não foi possível reenviar o código agora.");
    } finally {
      setReenviando(false);
    }
  };

  const handleConfirmarOtp = async (e) => {
    e.preventDefault();
    setErro("");
    if (String(codigoOtp).trim().length !== 6) {
      setErro("Digite o código de 6 dígitos enviado para seu e-mail.");
      return;
    }
    setLoading(true);
    try {
      const device_fp = await gerarDeviceFingerprintBrowser();
      const { data } = await api.post("/api/horarios-public/confirmar-cadastro", {
        email: form.email,
        codigo: codigoOtp.trim(),
        device_fp,
      });

      localStorage.setItem("token", data.token);
      localStorage.setItem("userName", data.nome || "Gestor Escolar");
      localStorage.setItem("escola_id", String(data.escola_id));
      localStorage.setItem("nome_escola", data.nome_escola || form.nome_escola);
      localStorage.setItem("escola_origem", data.escola_origem || form.origem);
      localStorage.setItem("modo_contratacao", "HORARIOS_STANDALONE");
      localStorage.setItem("tipo_rede", data.tipo_rede || "");
      localStorage.setItem("perfil", "diretor");
      localStorage.setItem("scope", "escola");
      localStorage.setItem("perfis", JSON.stringify(data.perfis || ["diretor"]));
      localStorage.setItem("permissoes", JSON.stringify(data.permissoes || []));
      localStorage.setItem("modulos_ativos", JSON.stringify(data.modulos_ativos || []));
      sessionStorage.removeItem("modulos_last_refresh");

      navigate("/horarios/setup");
    } catch (err) {
      setErro(err?.response?.data?.message || "Código inválido ou expirado.");
    } finally {
      setLoading(false);
    }
  };

  const planos = precificacao?.planos || [
    { codigo: "FAIXA_P", nome_plano: "Até 12 Turmas", valor_ancora: 1190, valor_anual: 590 },
    { codigo: "FAIXA_M", nome_plano: "13 a 30 Turmas", valor_ancora: 1890, valor_anual: 990, destaque: true },
    { codigo: "FAIXA_G", nome_plano: "31 a 60 Turmas", valor_ancora: 2690, valor_anual: 1590 },
    { codigo: "FAIXA_REDE", nome_plano: "61 a 200 Turmas", valor_ancora: 3890, valor_anual: 2490 },
  ];

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 text-white py-6 sm:py-8 px-4">
      <div className="max-w-6xl mx-auto mb-5 sm:mb-6 flex flex-wrap items-center justify-between gap-2.5">
        <Link
          to="/horarios"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-200 hover:text-amber-300 transition"
        >
          ← Voltar para apresentação (/horarios)
        </Link>
        <a
          href={buildHorariosWhatsAppUrl(
            "Olá! Estou na tela de cadastro do Educa Horários e gostaria de tirar uma dúvida rápida."
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 hover:text-emerald-200 transition"
        >
          💬 Precisa de ajuda? Fale no WhatsApp
        </a>
      </div>
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
        {/* Coluna Esquerda: Proposta de Valor + Faixas de Preço (no mobile vai para baixo do formulário!) */}
        <div className="min-w-0 order-2 lg:order-1 lg:col-span-5 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-extrabold uppercase tracking-wider">
            🕒 {precificacao?.lote_fundador_badge || "SAFRA 2027 • GERADOR INTELIGENTE DE HORÁRIOS"}
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">
            Monte o horário completo da sua escola em{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-emerald-300">
              minutos, sem janelas e sem instalar nada.
            </span>
          </h1>

          <p className="text-blue-100/85 text-sm leading-relaxed">
            Comprove gratuitamente na tela com as turmas e professores da sua escola (inclusive usando vagas genéricas como <strong>Prof_1, Prof_5</strong> sem precisar de CPF). Quando aprovar a qualidade matemática da grade gerada, ative a Licença Anual para desbloquear todas as turmas e baixar os PDFs A4 e Excel.
          </p>

          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-widest text-indigo-300">
              Licença Anual por Faixa de Turmas (Escolas Particulares &amp; Públicas)
            </h3>
            <div className="grid gap-3">
              {planos.map((p) => {
                const selecionadoSimulador = planoQuery && p.codigo === planoQuery;
                const destacarCard = selecionadoSimulador || (!planoQuery && p.destaque);
                return (
                <div
                  key={p.codigo}
                  className={`p-4 rounded-2xl border flex items-center justify-between ${
                    destacarCard
                      ? "bg-indigo-600/25 border-amber-400/70 shadow-lg"
                      : "bg-white/5 border-white/15"
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-white">{p.nome_plano}</span>
                      {selecionadoSimulador ? (
                        <span className="text-[10px] font-extrabold bg-emerald-400 text-slate-950 px-2 py-0.5 rounded-full">
                          SEU PORTE{turmasQuery > 0 ? ` (${turmasQuery} TURMAS)` : ""}
                        </span>
                      ) : p.destaque ? (
                        <span className="text-[10px] font-extrabold bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full">
                          MAIS ESCOLHIDO
                        </span>
                      ) : null}
                    </div>
                    <span className="text-xs text-blue-200/75">
                      Gerações ilimitadas • Cenários A/B/C • PDFs Vetoriais & Excel
                    </span>
                  </div>
                  <div className="text-right">
                    {p.valor_ancora > p.valor_anual && (
                      <div className="text-xs text-slate-400 line-through">
                        {formatBRL(p.valor_ancora)}
                      </div>
                    )}
                    <div className="text-lg font-extrabold text-emerald-300">
                      {formatBRL(p.valor_anual)}
                      <span className="text-[11px] font-medium text-blue-200">/ano</span>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          <div className="text-xs text-blue-200/80 pt-2">
            Já possui conta no Educa.Melhor?{" "}
            <Link to="/login" className="text-emerald-300 font-bold underline">
              Entrar no Portal da Escola →
            </Link>
          </div>
        </div>

        {/* Coluna Direita: Formulário de Auto-Cadastro (no mobile aparece em 1º lugar!) */}
        <div className="min-w-0 order-1 lg:order-2 lg:col-span-7 bg-white text-slate-900 rounded-3xl shadow-2xl p-5 sm:p-8 border border-slate-100">
          {etapa === "formulario" ? (
            <form onSubmit={handleSolicitarOtp} className="space-y-4">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Criar Ambiente da Escola (Teste Grátis Imediato)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Nenhum cartão exigido agora. Monte toda a sua grade primeiro e comprove na prática.
                </p>
              </div>

              {erro && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {erro}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Natureza da Instituição *
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { v: "particular", l: "🏫 Escola Particular / Privada" },
                      { v: "publica", l: "🏛️ Escola Pública" },
                    ].map((op) => (
                      <button
                        key={op.v}
                        type="button"
                        onClick={() => setForm({ ...form, origem: op.v })}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          form.origem === op.v
                            ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {op.l}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Nome Oficial da Escola *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Colégio Horizonte / Centro de Ensino Médio 01"
                    value={form.nome_escola}
                    onChange={(e) => setForm({ ...form, nome_escola: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Sigla / Nome Curto
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Colégio Horizonte"
                    value={form.apelido_escola}
                    onChange={(e) => setForm({ ...form, apelido_escola: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    {form.origem === "publica" ? "CNPJ da Instituição ou CPF do Responsável *" : "CNPJ da Escola ou CPF *"}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Somente números (14 ou 11 dígitos)"
                    value={form.cpf_cnpj}
                    onChange={(e) => setForm({ ...form, cpf_cnpj: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Cidade *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Brasília, São Paulo..."
                    value={form.cidade}
                    onChange={(e) => setForm({ ...form, cidade: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    UF *
                  </label>
                  <select
                    value={form.estado}
                    onChange={(e) => setForm({ ...form, estado: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:border-indigo-600 outline-none"
                  >
                    {UFS.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Seu Nome (Diretor / Coordenador) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nome completo"
                    value={form.nome_diretor}
                    onChange={(e) => setForm({ ...form, nome_diretor: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    WhatsApp / Telefone com DDD *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="(61) 90000-0000"
                    value={form.telefone}
                    onChange={(e) => setForm({ ...form, telefone: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    E-mail de Acesso *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="direcao@suaescola.com.br"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Criar Senha *
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Mín. 6 caracteres (letras e números)"
                    value={form.senha}
                    onChange={(e) => setForm({ ...form, senha: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Confirmar Senha *
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Repita a senha"
                    value={form.confirmar_senha}
                    onChange={(e) => setForm({ ...form, confirmar_senha: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-extrabold text-sm shadow-lg transition cursor-pointer disabled:opacity-50"
              >
                {loading ? "Enviando código de verificação..." : "Criar Conta e Montar Meu Horário Grátis →"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmarOtp} className="space-y-5 py-4">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Confirme seu E-mail
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Digite o código de 6 dígitos enviado para <strong>{form.email}</strong>.
                </p>
              </div>

              {erro && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {erro}
                </div>
              )}

              {avisoOtp && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  {avisoOtp}
                </div>
              )}

              <input
                type="text"
                maxLength={6}
                autoFocus
                placeholder="000000"
                value={codigoOtp}
                onChange={(e) => setCodigoOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="w-full text-center text-3xl tracking-[0.5em] font-extrabold py-4 rounded-2xl border-2 border-indigo-300 focus:border-indigo-600 outline-none"
              />

              <div className="text-center">
                <button
                  type="button"
                  disabled={reenviando || loading}
                  onClick={handleReenviarOtp}
                  className="text-xs font-extrabold text-indigo-700 hover:text-indigo-900 underline cursor-pointer disabled:opacity-50"
                >
                  {reenviando ? "Reenviando código..." : "🔁 Não recebeu? Reenviar código para este e-mail"}
                </button>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setEtapa("formulario")}
                  className="px-5 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm"
                >
                  ← Voltar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg cursor-pointer disabled:opacity-50"
                >
                  {loading ? "Liberando ambiente..." : "Confirmar e Entrar no Setup Rápido →"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
