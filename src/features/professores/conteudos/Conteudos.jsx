// src/features/professores/conteudos/Conteudos.jsx
// Vitrine do Catálogo Curricular Oficial Congelado v3.0 para Professores (somente leitura).
import React from "react";
import ConteudosProgramaticos from "../../pedagogico/conteudos/ConteudosProgramaticos";

export default function Conteudos() {
  return <ConteudosProgramaticos modoProfessor={true} />;
}
