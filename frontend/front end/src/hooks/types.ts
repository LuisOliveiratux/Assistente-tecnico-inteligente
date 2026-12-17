export type Modalidade = "voz" | "texto";
export type Filtro = "todas" | Modalidade;

export type Fonte = { conteudo: string; metadados: { source?: string; page?: number } };
export type Consulta = {
  id: string;
  pergunta: string;
  resposta: string;
  fontes: Fonte[];
  data: string;
  origem: Modalidade;
  favorita: boolean;
};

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
