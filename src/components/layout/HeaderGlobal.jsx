import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRightOnRectangleIcon,
  CameraIcon,
  PencilSquareIcon,
  TrashIcon,
  XMarkIcon,
  Bars3Icon,
} from "@heroicons/react/24/outline";

import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/700.css";

export default function HeaderGlobal({ onToggleSidebar, sidebarOpen }) {
  // ─── Dados do usuário ───
  const [nomeEscola, setNomeEscola] = useState("");
  const [userName, setUserName] = useState("");
  const [perfil, setPerfil] = useState("");
  const [cargoLabel, setCargoLabel] = useState("");
  const [cpf, setCpf] = useState("");

  // ─── Foto: URL estável + flag de falha permanente ───
  // imgFailed = true → mostra iniciais para sempre (sem re-fetch, sem loop)
  const [fotoUrl, setFotoUrl] = useState("");
  const [imgFailed, setImgFailed] = useState(false);
  // Ref para controlar versão de cache-bust APENAS quando a URL muda intencionalmente
  const fotoVersionRef = React.useRef(Date.now());
  // Ref para garantir apenas UMA tentativa de busca à API por sessão
  const fetchedFromApi = React.useRef(false);

  // ✅ Snapshot do modal (NÃO altera a bolinha até salvar)
  const [modalFotoUrl, setModalFotoUrl] = useState("");
  const [modalFotoVersion, setModalFotoVersion] = useState(0);

  const navigate = useNavigate();

  // Modal de logout
  const [showModal, setShowModal] = useState(false);

  // Modal do avatar (editar foto)
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState("");
  const [dragOver, setDragOver] = useState(false);

  // Editor (arrastar + zoom)
  const [cropScale, setCropScale] = useState(1);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [cropStart, setCropStart] = useState({ x: 0, y: 0 });

  const PREVIEW_SIZE = 128;
  const [cropImgSize, setCropImgSize] = useState({ w: 0, h: 0 });

  // ─── Inicialização: lê localStorage UMA VEZ e, se não tiver foto, busca uma vez na API ───
  useEffect(() => {
    const hydrate = () => {
      const savedName    = localStorage.getItem("userName") || "Usuário";
      const savedPerfil  = (localStorage.getItem("perfil") || "aluno").toLowerCase().trim();
      const savedScope   = (localStorage.getItem("scope") || "escola").toLowerCase().trim();
      const savedCargoLabel = localStorage.getItem("cargo_label") || "";
      const savedEscola  = savedScope === "plataforma"
        ? "Plataforma (CEO)"
        : localStorage.getItem("nome_escola") || (savedScope === "cre" ? "Coordenação Regional" : "Escola não definida");
      const savedCpf     = localStorage.getItem("cpf") || "";
      const savedFoto    = localStorage.getItem("foto_url") || "";

      setUserName(savedName);
      setPerfil(savedPerfil);
      setCargoLabel(savedCargoLabel);
      setNomeEscola(savedEscola);
      setCpf(savedCpf);

      if (savedFoto) {
        // Já tem foto no localStorage → usa diretamente, sem buscar à API
        fotoVersionRef.current = Date.now();
        setFotoUrl(savedFoto);
        setImgFailed(false);
      } else {
        // Sem foto no cache → tenta buscar UMA VEZ na API
        fetchFotoFromApi();
      }
    };

    const fetchFotoFromApi = async () => {
      // Garante execução única por sessão
      if (fetchedFromApi.current) return;
      fetchedFromApi.current = true;

      try {
        const token      = localStorage.getItem("token");
        const savedScope = (localStorage.getItem("scope") || "escola").toLowerCase().trim();
        if (!token || savedScope === "plataforma") return;

        let resp;
        if (savedScope === "cre") {
          resp = await fetch(`${API_BASE}/cre/me/foto`, {
            headers: { Authorization: `Bearer ${token}` },
          });
        } else if (savedScope === "contabilidade") {
          resp = await fetch(`${API_BASE}/contabilidade/me/foto`, {
            headers: { Authorization: `Bearer ${token}` },
          });
        } else {
          const escolaId = localStorage.getItem("escola_id");
          if (!escolaId) return;
          resp = await fetch(`${API_BASE}/usuarios/me/foto`, {
            headers: {
              Authorization: `Bearer ${token}`,
              "x-escola-id": escolaId,
            },
          });
        }
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) return;

        const foto = data?.foto_url || "";
        if (foto) {
          localStorage.setItem("foto_url", foto);
          fotoVersionRef.current = Date.now();
          setFotoUrl(foto);
          setImgFailed(false);
        }
      } catch {
        // silencioso
      }
    };

    hydrate();

    // Ouve mudanças de localStorage de outras abas / após salvar nova foto
    const onStorage = (e) => {
      if (e.key === "foto_url" || e.key === null) {
        const novaFoto = localStorage.getItem("foto_url") || "";
        fotoVersionRef.current = Date.now();
        setFotoUrl(novaFoto);
        setImgFailed(false);
        fetchedFromApi.current = false; // permite nova busca se a foto for removida
      }
      if (e.key === "userName" || e.key === null)
        setUserName(localStorage.getItem("userName") || "Usuário");
      if (e.key === "perfil" || e.key === null)
        setPerfil((localStorage.getItem("perfil") || "aluno").toLowerCase().trim());
      if (e.key === "cargo_label" || e.key === null)
        setCargoLabel(localStorage.getItem("cargo_label") || "");
      if (e.key === "nome_escola" || e.key === null) {
        const scope = (localStorage.getItem("scope") || "escola").toLowerCase().trim();
        setNomeEscola(scope === "plataforma" ? "Plataforma (CEO)" : localStorage.getItem("nome_escola") || "Escola não definida");
      }
    };

    const onUnidadeContabilChange = () => {
      const scope = (localStorage.getItem("scope") || "escola").toLowerCase().trim();
      if (scope === "contabilidade") {
        setNomeEscola(
          localStorage.getItem("nome_escola") ||
            localStorage.getItem("nome_escritorio") ||
            "Escritório Contábil"
        );
      }
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("contabilidade_unidade_changed", onUnidadeContabilChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("contabilidade_unidade_changed", onUnidadeContabilChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  /**
   * Confirmação de logout:
   * Remove dados do localStorage e redireciona para login.
   */
  const handleLogoutConfirm = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userName");
    localStorage.removeItem("perfil");
    localStorage.removeItem("nome_escola");
    localStorage.removeItem("escola_id");
    localStorage.removeItem("regional_id");
    localStorage.removeItem("cargo_regional");
    localStorage.removeItem("cargo_label");
    localStorage.removeItem("codigo_cre");
    localStorage.removeItem("modulos_ativos");
    localStorage.removeItem("scope");
    localStorage.removeItem("perfis");
    localStorage.removeItem("permissoes");
    localStorage.removeItem("last_escola_id");
    localStorage.removeItem("disciplinas_professor_ctx");
    localStorage.removeItem("disciplinas_professor");

    // ✅ novos campos do cabeçalho e contexto Dual-Mode Horários
    localStorage.removeItem("cpf");
    localStorage.removeItem("foto_url");
    localStorage.removeItem("modo_contratacao");
    localStorage.removeItem("escola_origem");
    localStorage.removeItem("tipo_rede");

    navigate("/login");
  };


// Backend (API) — sempre normalizado para terminar com /api
const API_BASE = (() => {
  const envUrl =
    import.meta?.env?.VITE_API_BASE_URL ||
    import.meta?.env?.VITE_API_URL;

  const normalize = (url) => {
    let u = String(url || "").trim().replace(/\/+$/, "");
    if (!u) return "";
    if (!u.endsWith("/api")) u = `${u}/api`;
    return u;
  };

  const normalizedEnv = normalize(envUrl);
  if (normalizedEnv) return normalizedEnv;

  // fallback seguro: nunca usar localhost em produção
  const host = window.location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1";
  if (isLocal) return "http://localhost:3000/api";

  return "https://educa-backend-docker-659zo.ondigitalocean.app/api";
})();




  const toPublicUrl = (path) => {
    if (!path) return "";

    // já é URL absoluta
    if (path.startsWith("http://") || path.startsWith("https://")) return path;

    // ✅ /uploads/...:
    if (path.startsWith("/uploads/")) {
      const rawCdn = import.meta?.env?.VITE_UPLOADS_BASE_URL;
      
      if (rawCdn) {
        // Se houver CDN explícito no .env ativo, usa ele
        const cdnUrl = String(rawCdn).trim().replace(/\/+$/, "").replace(/\/uploads$/, "");
        return `${cdnUrl}${path}`;
      }

      // 🔄 Fallback (PRODUÇÃO / DEV): Sem CDN explícito, serve as fotos diretamente do backend.
      // O backend monta app.use("/uploads", express.static(...)).
      return `${API_BASE.replace(/\/api$/, "")}${path}`;
    }

    // demais rotas relativas continuam apontando para o backend
    if (path.startsWith("/")) return `${API_BASE}${path}`;

    return `${API_BASE}/${path}`;
  };


  const resetEditor = () => {
    setCropScale(1);
    setCropOffset({ x: 0, y: 0 });
    setIsPanning(false);
  };

  // ✅ Fecha o modal SEM alterar a bolinha, mas limpando todo o estado do modal/editor
  const closeAvatarModal = () => {
    // revoga preview (quando gerado via URL.createObjectURL)
    if (avatarPreview) {
      try { URL.revokeObjectURL(avatarPreview); } catch {}
    }

    setAvatarFile(null);
    setAvatarPreview("");
    setAvatarMsg("");
    setDragOver(false);

    resetEditor();
    setShowAvatarModal(false);
  };


  // Impede que a imagem "vaze" do círculo: limita offset com base no cover + scale
  const clampCropOffset = (offset) => {
    const w = cropImgSize?.w || 0;
    const h = cropImgSize?.h || 0;
    if (!w || !h) return offset;

    const box = PREVIEW_SIZE;
    const s = cropScale || 1;

    const imgAR = w / h;
    const boxAR = 1;

    // Base "cover" dentro do box (antes do scale)
    let baseW, baseH;
    if (imgAR > boxAR) {
      baseH = box;
      baseW = box * imgAR;
    } else {
      baseW = box;
      baseH = box / imgAR;
    }

    const scaledW = baseW * s;
    const scaledH = baseH * s;

    // quanto sobra para mover sem mostrar "vazio"
    const maxX = Math.max(0, (scaledW - box) / 2);
    const maxY = Math.max(0, (scaledH - box) / 2);

    const x = Math.min(maxX, Math.max(-maxX, offset.x));
    const y = Math.min(maxY, Math.max(-maxY, offset.y));

    return { x, y };
  };

  // Reclamp ao mudar zoom ou ao carregar uma nova imagem
  useEffect(() => {
    setCropOffset((prev) => clampCropOffset(prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropScale, cropImgSize.w, cropImgSize.h]);


  // Gera um arquivo 512x512 (quadrado) a partir do editor (pan/zoom)
  const buildCroppedFile = async ({
    imageSrc,
    outSize = 512,
    containerSize = 224, // tamanho do "viewport" no modal
    offset,
    scale,
    mime = "image/jpeg",
    quality = 0.9,
  }) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = outSize;
          canvas.height = outSize;
          const ctx = canvas.getContext("2d");

          // Preenche fundo (branco) para evitar transparência no JPG
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, outSize, outSize);

          // Mapeamento: container (viewport) -> canvas
          // No container, a imagem é desenhada centralizada e transformada por:
          // translate(offset) + scale(scale). Vamos reproduzir isso no canvas.
          const s = scale || 1;

          // imagem base ajustada para cobrir o container (object-cover)
          const imgAR = img.width / img.height;
          const boxAR = 1; // container quadrado

          let baseW, baseH;
          if (imgAR > boxAR) {
            // imagem mais "larga": altura cobre o box
            baseH = containerSize;
            baseW = containerSize * imgAR;
          } else {
            // imagem mais "alta": largura cobre o box
            baseW = containerSize;
            baseH = containerSize / imgAR;
          }

          // Centro do container
          const cx = containerSize / 2;
          const cy = containerSize / 2;

          // No container: (0,0) é topo-esquerda. A imagem fica centrada:
          const imgLeft = cx - baseW / 2;
          const imgTop = cy - baseH / 2;

          // Após scale e offset:
          // - scale escala a imagem a partir do centro do container (como transform-origin center)
          // - offset move a imagem em px
          //
          // Implementação: desenhar no canvas usando a mesma lógica
          // Convertendo coordenadas do container para canvas:
          const k = outSize / containerSize;

          // Primeiro, transformamos o contexto para o sistema do container escalado para o canvas
          ctx.save();
          ctx.scale(k, k);

          // Aplicar transformação no centro do container
          ctx.translate(cx + offset.x, cy + offset.y);
          ctx.scale(s, s);
          ctx.translate(-cx, -cy);

          // Desenhar imagem na posição base (centrada/cover)
          ctx.drawImage(img, imgLeft, imgTop, baseW, baseH);

          ctx.restore();

          canvas.toBlob(
            (blob) => {
              if (!blob) return reject(new Error("Falha ao gerar imagem final."));
              const file = new File([blob], `perfil_${Date.now()}.jpg`, { type: mime });
              resolve(file);
            },
            mime,
            quality
          );
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = () => reject(new Error("Falha ao carregar a imagem para edição."));
      img.src = imageSrc;
    });
  };


  /**
   * Gera as iniciais do nome para o avatar
   */
  const getInitials = (name) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // ────────────────────────────────────────────────
  // Upload real para o backend (multi-escola)
  // Endpoint: POST /api/professores/me/foto
  // Body: form-data (key: "foto")
  // Retorno esperado: { foto_url: "/uploads/<apelido>/professores/<id>.jpg" }
  // ────────────────────────────────────────────────
  const uploadFotoPerfil = async (file) => {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Sessão expirada. Faça login novamente.");

    const savedScope = (localStorage.getItem("scope") || "escola").toLowerCase().trim();
    const form = new FormData();
    form.append("foto", file);

    let resp;
    if (savedScope === "cre") {
      resp = await fetch(`${API_BASE}/cre/me/foto`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
    } else {
      const escolaId = localStorage.getItem("escola_id");
      if (!escolaId) throw new Error("Escola não definida. Faça login novamente.");
      resp = await fetch(`${API_BASE}/usuarios/me/foto`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "x-escola-id": escolaId,
        },
        body: form,
      });
    }


    const data = await resp.json().catch(() => ({}));

    if (!resp.ok) {
      const msg = data?.message || "Falha ao enviar a foto.";
      throw new Error(msg);
    }

    if (!data?.foto_url) {
      throw new Error("Backend não retornou foto_url.");
    }

    return data.foto_url;
  };


  return (
    <div className="header-global">
      {/* Hamburger mobile */}
      <div className="header-hamburger">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="h-10 w-10 rounded-lg bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 transition shadow"
          title="Abrir menu"
        >
          <Bars3Icon className="h-6 w-6" />
        </button>
      </div>

      {/* Nome da Escola (dinâmico) */}
      <h1
        className="header-escola-nome"
        style={{
          fontFamily: "'Montserrat', sans-serif",
          fontWeight: 700,
        }}
      >
        {nomeEscola}
      </h1>

      {/* Área do usuário */}
      <div className="flex items-center gap-4">
        {/* Avatar (foto real + fallback) */}
        <button
          type="button"
          onClick={() => {
            setAvatarMsg("");
            setAvatarFile(null);
            setAvatarPreview("");

            // ✅ modal abre com a MESMA imagem efetiva da bolinha (mesma URL completa)
            // Evita alternância por reload em servidores/cache diferentes
            setModalFotoUrl(fotoUrl || "");
            setModalFotoVersion(fotoVersionRef.current);

            // ✅ não mexe na bolinha ao abrir/fechar
            resetEditor();
            setShowAvatarModal(true);
          }}
          className="group relative h-11 w-11 rounded-full p-[2px] bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-400 shadow-md hover:shadow-lg transition"
          title="Editar foto do perfil"
        >
          <div className="h-full w-full rounded-full bg-white flex items-center justify-center overflow-hidden">
            {fotoUrl && !imgFailed ? (
              <img
                key={fotoUrl}
                src={`${toPublicUrl(fotoUrl)}?v=${fotoVersionRef.current}`}
                alt="Foto do usuário"
                className="h-full w-full object-cover"
                onError={() => {
                  // Falhou: mostra iniciais permanentemente — sem remount, sem loop
                  setImgFailed(true);
                }}
              />
            ) : (
              <div className="h-full w-full bg-blue-600 text-white flex items-center justify-center font-semibold text-base">
                {getInitials(userName)}
              </div>
            )}
          </div>

          {/* Badge (toque moderno) */}
          <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-white flex items-center justify-center shadow">
            <span className="h-2.5 w-2.5 rounded-full bg-green-500"></span>
          </span>

          {/* Ícone no hover */}
          <span className="pointer-events-none absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/10 transition"></span>
          <span className="pointer-events-none absolute bottom-0.5 right-0.5 hidden group-hover:flex items-center justify-center h-6 w-6 rounded-full bg-white/95 shadow">
            <PencilSquareIcon className="h-4 w-4 text-gray-700" />
          </span>
        </button>


        {/* Nome e perfil */}
        <span className="header-user-info">
          {userName} <span className="text-sm text-gray-600">({
            perfil === "chefe_regional" || perfil === "coordenador_regional"
              ? (cargoLabel || "Gestor Regional")
              : ({
                  militar: "Comandante",
                  disciplinar: "Disciplinar",
                  diretor_disciplinar: "Diretor Disciplinar",
                  professor: "Professor",
                  diretor: "Diretor",
                  coordenador: "Coordenador",
                  admin: "Administrador",
                }[perfil] || perfil)
          })</span>
        </span>

        {/* Botão de sair */}
        <button
          onClick={() => setShowModal(true)}
          className="header-logout-btn"
        >
          <ArrowRightOnRectangleIcon className="h-5 w-5" />
          <span className="header-logout-text">Sair</span>
        </button>
      </div>

      {/* Modal de confirmação - Premium */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300">
          <div className="bg-white rounded-[24px] shadow-2xl p-8 w-[22rem] transform transition-all duration-300 scale-100 flex flex-col items-center animate-fadeInUp">
            
            <div className="h-16 w-16 bg-red-50 rounded-full flex items-center justify-center mb-5 shadow-inner">
              <ArrowRightOnRectangleIcon className="h-8 w-8 text-red-500" />
            </div>

            <h2 className="text-2xl font-bold text-slate-800 mb-2 font-montserrat text-center">
              Deseja Sair?
            </h2>
            <p className="text-sm text-slate-500 text-center mb-8 px-2 leading-relaxed">
              Sua sessão atual será encerrada. Você precisará fazer login novamente para voltar ao painel.
            </p>

            <div className="flex flex-col gap-3 w-full">
              <button
                onClick={handleLogoutConfirm}
                className="w-full py-3 px-4 bg-red-500 hover:bg-red-600 active:bg-red-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-red-500/30 flex items-center justify-center gap-2"
              >
                Sair da Conta
              </button>
              <button
                onClick={() => setShowModal(false)}
                className="w-full py-3 px-4 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-bold rounded-xl transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal do Avatar (editar/trocar foto) */}
      {showAvatarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={closeAvatarModal}
          />

          <div className="relative z-10 w-[520px] max-w-[92vw] rounded-2xl bg-white shadow-2xl overflow-hidden">
            {/* Header do modal */}
            <div className="px-6 py-5 bg-gradient-to-r from-blue-50 to-white border-b flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow">
                  <CameraIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Foto do perfil</h3>
                  <p className="text-sm text-gray-600">
                    {userName} {cpf ? <span className="text-gray-400">• CPF {String(cpf).replace(/\D/g, "").replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")}</span> : null}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="h-9 w-9 rounded-xl hover:bg-gray-100 flex items-center justify-center transition"
                onClick={closeAvatarModal}
                title="Fechar"
              >
                <XMarkIcon className="h-5 w-5 text-gray-700" />
              </button>
            </div>

            {/* Corpo */}
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Preview */}
              <div className="flex flex-col items-center justify-center">
                <div className="h-32 w-32 rounded-full p-[3px] bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-400 shadow-lg">
                  <div className="h-full w-full rounded-full bg-white overflow-hidden flex items-center justify-center">
                    {avatarPreview || modalFotoUrl ? (
                      <div className="h-full w-full relative overflow-hidden select-none touch-none">





                        <img
                          src={
                            avatarPreview
                              ? avatarPreview
                              : `${toPublicUrl(modalFotoUrl)}?v=${modalFotoVersion}`
                          }
                          alt="Preview"
                          className={`absolute left-1/2 top-1/2 will-change-transform ${isPanning ? "cursor-grabbing" : "cursor-grab"}`}
                          style={{
                            transform: `translate(calc(-50% + ${cropOffset.x}px), calc(-50% + ${cropOffset.y}px)) scale(${cropScale})`,
                            transformOrigin: "center",
                            minWidth: "100%",
                            minHeight: "100%",
                          }}
                          draggable={false}
                          onLoad={(e) => {
                            const nw = e.currentTarget.naturalWidth || 0;
                            const nh = e.currentTarget.naturalHeight || 0;
                            setCropImgSize({ w: nw, h: nh });
                          }}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.currentTarget.setPointerCapture?.(e.pointerId);
                            setIsPanning(true);
                            setPanStart({ x: e.clientX, y: e.clientY });
                            setCropStart({ x: cropOffset.x, y: cropOffset.y });
                          }}
                          onPointerMove={(e) => {
                            if (!isPanning) return;
                            const dx = e.clientX - panStart.x;
                            const dy = e.clientY - panStart.y;

                            const next = { x: cropStart.x + dx, y: cropStart.y + dy };
                            setCropOffset(clampCropOffset(next));
                          }}
                          onPointerUp={(e) => {
                            e.currentTarget.releasePointerCapture?.(e.pointerId);
                            setIsPanning(false);
                          }}
                          onPointerCancel={(e) => {
                            e.currentTarget.releasePointerCapture?.(e.pointerId);
                            setIsPanning(false);
                          }}
                        />
                      </div>
                    ) : (

                      <div className="h-full w-full bg-blue-600 text-white flex items-center justify-center font-bold text-2xl">
                        {getInitials(userName)}
                      </div>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-xs text-gray-500 text-center">
                  Dica: escolha uma foto bem iluminada e centralizada.
                </p>
              </div>
              {/* Dropzone / ações */}
              <div className="flex flex-col gap-3">
                <div
                  className={[
                    "rounded-2xl border-2 border-dashed p-4 transition",
                    dragOver ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-gray-50",
                  ].join(" ")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const f = e.dataTransfer?.files?.[0];
                    if (!f) return;
                    setAvatarMsg("");
                    setAvatarFile(f);
                    setAvatarPreview(URL.createObjectURL(f));
                    resetEditor();
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-white shadow flex items-center justify-center">
                      <PencilSquareIcon className="h-5 w-5 text-gray-700" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-gray-900">
                        Arraste e solte uma imagem aqui
                      </p>
                      <p className="text-xs text-gray-500">PNG, JPG. Recomendado: 512x512.</p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition cursor-pointer">
                      <CameraIcon className="h-5 w-5" />
                      Escolher arquivo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setAvatarMsg("");
                          setAvatarFile(f);
                          setAvatarPreview(URL.createObjectURL(f));
                          resetEditor();
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Controles do editor */}
                <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-800">Ajustar</span>
                    <button
                      type="button"
                      className="text-sm font-semibold text-blue-700 hover:text-blue-800"
                      onClick={resetEditor}
                    >
                      Centralizar
                    </button>
                  </div>

                  <div className="mt-3">
                    <label className="text-xs text-gray-500">Zoom</label>
                    <input
                      type="range"
                      min="1"
                      max="2.5"
                      step="0.01"
                      value={cropScale}
                      onChange={(e) => setCropScale(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  <p className="mt-2 text-xs text-gray-500">
                    Dica: arraste a imagem para posicionar.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 transition font-semibold text-gray-800"
                    onClick={() => {
                      setAvatarFile(null);
                      setAvatarPreview("");
                      setAvatarMsg("");
                      resetEditor();
                    }}
                  >
                    <TrashIcon className="h-5 w-5 text-gray-600" />
                    Limpar
                  </button>

                  <button
                    type="button"
                    disabled={
                      avatarSaving ||
                      !(avatarPreview || fotoUrl) ||
                      !(avatarFile || cropScale !== 1 || cropOffset.x !== 0 || cropOffset.y !== 0)
                    }
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-green-600 text-white hover:bg-green-700 transition font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                    onClick={async () => {
                      setAvatarSaving(true);
                      setAvatarMsg("");

                      try {
                        const imageSrc = avatarPreview
                          ? avatarPreview
                          : `${toPublicUrl(modalFotoUrl)}?v=${modalFotoVersion}`;


                        // Sempre gera o arquivo final (512x512) respeitando pan/zoom
                        const fileFinal = await buildCroppedFile({
                          imageSrc,
                          outSize: 512,
                          containerSize: 128, // o círculo do preview tem 128x128
                          offset: cropOffset,
                          scale: cropScale,
                          mime: "image/jpeg",
                          quality: 0.9,
                        });

                        const fotoUrlReal = await uploadFotoPerfil(fileFinal);

                        // ✅ Persistência correta + refresh imediato (sem depender de F5)
                        localStorage.setItem("foto_url", fotoUrlReal);

                        // ✅ atualiza o snapshot do modal (para refletir a foto salva)
                        setModalFotoUrl(fotoUrlReal);
                        setModalFotoVersion(Date.now());

                        // ✅ só aqui atualiza a bolinha (regra: somente ao salvar)
                        fotoVersionRef.current = Date.now();
                        setImgFailed(false);

                        // Atualiza URL da foto com nova versão (força re-render sem loop)
                        localStorage.setItem("foto_url", fotoUrlReal);
                        setFotoUrl(fotoUrlReal);

                        // limpa estado do modal
                        setAvatarFile(null);
                        setAvatarPreview("");
                        resetEditor();

                        setAvatarMsg("Foto atualizada com sucesso.");
                        setTimeout(() => closeAvatarModal(), 500);
                      } catch (e) {
                        setAvatarMsg(e?.message || "Falha ao enviar a foto.");
                      } finally {
                        setAvatarSaving(false);
                      }
                    }}
                  >
                    {avatarSaving ? "Enviando..." : "Salvar"}
                  </button>
                </div>

                {avatarMsg && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                    {avatarMsg}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t bg-white flex items-center justify-end">
              <button
                type="button"
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 transition font-semibold text-gray-800"
                onClick={closeAvatarModal}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
