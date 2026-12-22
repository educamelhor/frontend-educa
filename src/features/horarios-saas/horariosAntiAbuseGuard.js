// src/features/horarios-saas/horariosAntiAbuseGuard.js
// ============================================================================
// EDUCA HORÁRIOS — Blindagem Client-Side Zero-Trust (Fail-Closed)
// 1. Device Fingerprinting Web (Canvas + WebGL + Hardware + Timezone + Seed Persistente)
// 2. Validação Algorítmica Real Módulo-11 (CPF / CNPJ)
// 3. Guarda Fail-Closed de Degustação (Trial): impede vazamento por impressão
//    individual, Ctrl+P (@media print) ou captura integral de tela sem licença
// ============================================================================

const FP_STORAGE_KEY = "eh_device_anchor_v1";

async function sha256Browser(texto) {
  try {
    if (typeof window !== "undefined" && window.crypto?.subtle) {
      const buf = new TextEncoder().encode(String(texto || ""));
      const hashBuf = await window.crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // fallback determinístico leve
  }
  let h1 = 0xdeadbeef ^ texto.length;
  let h2 = 0x41c6ce57 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

function getCanvasSignature() {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 44;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no_canvas";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f60";
    ctx.fillRect(10, 4, 80, 24);
    ctx.fillStyle = "#069";
    ctx.font = "14px Arial";
    ctx.fillText("EducaHorarios#2027!DF", 6, 22);
    ctx.strokeStyle = "rgba(120, 180, 40, 0.75)";
    ctx.arc(160, 22, 14, 0, Math.PI * 1.6);
    ctx.stroke();
    return canvas.toDataURL().slice(-120);
  } catch {
    return "canvas_err";
  }
}

function getWebGlSignature() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return "no_webgl";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return `${vendor || ""}|${renderer || ""}`;
  } catch {
    return "webgl_err";
  }
}

function getOrCreatePersistentAnchor() {
  if (typeof window === "undefined") return "ssr";
  try {
    let existing = localStorage.getItem(FP_STORAGE_KEY);
    if (!existing) {
      const m = document.cookie.match(/(?:^|;\s*)eh_device_anchor_v1=([^;]+)/);
      if (m && m[1]) existing = decodeURIComponent(m[1]);
    }
    if (existing && existing.length >= 16) {
      try {
        localStorage.setItem(FP_STORAGE_KEY, existing);
      } catch {}
      return existing;
    }
  } catch {}
  return "";
}

/**
 * Gera assinatura determinística do hardware/navegador (substituto Web legítimo ao MAC Address).
 * Nota: usa sinais estáveis de hardware (GPU WebGL, Canvas, CPU cores, RAM, resolução, fuso)
 * para permanecer idêntica mesmo em aba anônima no mesmo computador!
 */
export async function gerarDeviceFingerprintBrowser() {
  if (typeof window === "undefined") return "";
  try {
    const nav = window.navigator || {};
    const scr = window.screen || {};
    const tz = Intl?.DateTimeFormat?.()?.resolvedOptions?.()?.timeZone || "";
    const hardwareSignals = [
      nav.platform || "",
      nav.hardwareConcurrency || 0,
      nav.deviceMemory || 0,
      nav.maxTouchPoints || 0,
      `${scr.width || 0}x${scr.height || 0}x${scr.colorDepth || 0}`,
      tz,
      getWebGlSignature(),
      getCanvasSignature(),
    ].join("||");

    const hwHash = await sha256Browser(hardwareSignals);
    const anchor = getOrCreatePersistentAnchor() || hwHash.slice(0, 32);
    try {
      localStorage.setItem(FP_STORAGE_KEY, anchor);
      document.cookie = `${FP_STORAGE_KEY}=${encodeURIComponent(anchor)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {}
    return `ehfp_${hwHash.slice(0, 40)}`;
  } catch {
    return "";
  }
}

export function validarCpfOuCnpjClient(rawDoc) {
  const doc = String(rawDoc || "").replace(/\D/g, "");
  if (doc.length === 11) {
    if (/^(\d)\1{10}$/.test(doc)) return false;
    let s = 0;
    for (let i = 0; i < 9; i++) s += Number(doc[i]) * (10 - i);
    let r = (s * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    if (r !== Number(doc[9])) return false;
    s = 0;
    for (let i = 0; i < 10; i++) s += Number(doc[i]) * (11 - i);
    r = (s * 10) % 11;
    if (r === 10 || r === 11) r = 0;
    return r === Number(doc[10]);
  }
  if (doc.length === 14) {
    if (/^(\d)\1{13}$/.test(doc)) return false;
    const calc = (b, p) => {
      let s = 0;
      for (let i = 0; i < p.length; i++) s += Number(b[i]) * p[i];
      const rem = s % 11;
      return rem < 2 ? 0 : 11 - rem;
    };
    if (calc(doc, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) !== Number(doc[12])) return false;
    return calc(doc, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(doc[13]);
  }
  return false;
}

/**
 * Avalia em modo Fail-Closed se a escola atual está em Degustação / Trial Restrito
 * (HORARIOS_STANDALONE sem Licença Anual ativa e sem cortesia CEO).
 * Escolas ERP_COMPLETO retornam SEMPRE false (zero impacto).
 */
export function isTrialStandaloneRestrito(config = null, liberadoOverride = null) {
  const gov = config?.governanca_assinatura || null;
  if (gov && typeof gov === "object") {
    if (!gov.is_horarios_standalone && gov.modo_contratacao !== "HORARIOS_STANDALONE") {
      return false;
    }
    if (liberadoOverride !== null) return !liberadoOverride;
    return !gov.liberado_publicar_exportar;
  }

  if (typeof window !== "undefined") {
    const modoLocal = localStorage.getItem("modo_contratacao");
    if (modoLocal === "HORARIOS_STANDALONE") {
      if (liberadoOverride !== null) return !liberadoOverride;
      // Fail-Closed: se é HORARIOS_STANDALONE e a confirmação de pagamento não veio, mantém restrito
      return true;
    }
  }
  return false;
}

/**
 * Degustação Blindada na Tela:
 * - Mantém as 2 primeiras turmas/professores (itemIndex < 2) 100% visíveis para prova real de qualidade
 *   (permitindo ao diretor auditar geminações, recreio e zero janelas em cima dos próprios dados).
 * - Nas demais turmas/professores (itemIndex >= 2), oculta deterministicamente ~50% dos horários alocados,
 *   impedindo cópia manual / print screen da escola inteira sem ativar a Licença Anual.
 */
export function deveMascararSlotDegustacao({ isTrialRestrito, itemIndex = 0, dia = 1, ordem = 1 }) {
  if (!isTrialRestrito) return false;
  if (Number(itemIndex) < 2) return false;
  return (Number(dia) + Number(ordem)) % 2 === 1;
}
