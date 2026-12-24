// src/features/pedagogico/conteudos/ConteudosAdmin.jsx
// ============================================================================
// EDUCA.MELHOR — Catálogo Curricular Oficial Congelado v3.0
// Substitui a tela legada de edição/criação de conteúdos pela Vitrine Curricular
// Oficial Congelada em modo consulta limpa (Direção, Coordenação e Pedagógico).
// ============================================================================

import React from "react";
import ConteudosProgramaticos from "./ConteudosProgramaticos";

export default function ConteudosAdmin() {
  return <ConteudosProgramaticos modoProfessor={false} />;
}
