export type Modalidade = "voz" | "texto";
export type Filtro = "todas" | Modalidade;

export type Conversa = {
  id: number;
  pergunta: string;
  modalidade: Modalidade;
  data: string; // ISO 8601
  resposta: string;
  passos?: string[];
  fonte: string;
  favorito: boolean;
  duracaoLeitura: number;
};
