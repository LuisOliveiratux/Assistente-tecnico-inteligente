import Aside from "../componentes/Aside"
import "./Historico.css"
import BarraPesquisa from "../componentes/BarraPesquisa";
import Header from "../componentes/Header";
import { useMemo, useState } from "react";
import type { Conversa, Filtro } from "../hooks/types";
import {
  BookText,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Mic,
  Search,
  ShieldCheck,
  Star,
  WifiOff,
} from "lucide-react";

const ITENS_POR_PAGINA = 5;

function agruparPorDia(conversas: Conversa[]) {
    return conversas.reduce<Record<string, Conversa[]>>((grupos, conversa) => {
        const chave = conversa.data.slice(0, 10);
        (grupos[chave] ??= []).push(conversa);
        return grupos;
    }, {});
}

const conversasIniciais: Conversa[] = [
    {
        id: 1,
        pergunta: "Como resolver falha de sinal na CTO?",
        modalidade: "voz",
        data: "2026-10-31T09:42:00",
        resposta: "Comece verificando se a falha afeta apenas uma porta ou todos os clientes da CTO.",
        passos: ["Inspecione e limpe os conectores ópticos.", "Meça a potência na entrada e nas saídas do splitter.", "Compare os valores com o orçamento óptico da rede."],
        fonte: "Diagnóstico de rede FTTH · p. 12–15",
        favorito: false,
        duracaoLeitura: 2,
    },
    {
        id: 2,
        pergunta: "ONU não sincroniza, o que verificar?",
        modalidade: "voz",
        data: "2026-10-31T08:17:00",
        resposta: "Verifique o enlace óptico, os indicadores da ONU e a configuração de provisionamento.",
        passos: ["Confira os LEDs e a alimentação elétrica.", "Verifique conectores e potência óptica.", "Confirme o provisionamento com o NOC."],
        fonte: "Guia de atendimento FTTH",
        favorito: true,
        duracaoLeitura: 3,
    },
    {
        id: 3,
        pergunta: "Qual o procedimento para troca de splitter?",
        modalidade: "voz",
        data: "2026-10-30T16:30:00",
        resposta: "Antes da troca, registre a identificação dos cabos, das fibras e dos clientes impactados.",
        passos: ["Valide o procedimento com a equipe responsável.", "Registre os conectores e o splitter existente.", "Após o serviço, confira a potência e documente a OS."],
        fonte: "Manual de infraestrutura FTTH",
        favorito: false,
        duracaoLeitura: 2,
    },
    {
        id: 4,
        pergunta: "Configuração de VLAN na ONU Huawei",
        modalidade: "texto",
        data: "2026-10-30T14:05:00",
        resposta: "Confirme os parâmetros do serviço com o NOC e compare a VLAN configurada com o perfil da OLT.",
        passos: ["Identifique a VLAN esperada para o serviço.", "Verifique a compatibilidade do perfil.", "Registre o resultado no atendimento."],
        fonte: "Procedimentos de configuração de ONU",
        favorito: false,
        duracaoLeitura: 4,
    },
    {
        id: 5,
        pergunta: "Como medir a potência óptica no cliente?",
        modalidade: "texto",
        data: "2026-10-30T10:12:00",
        resposta: "Use um medidor de potência óptica adequado e compare a leitura com os limites do projeto.",
        passos: ["Confira a referência e o comprimento de onda da medição.", "Registre a potência obtida.", "Compare com o orçamento óptico e com o padrão interno."],
        fonte: "Manual de medições ópticas",
        favorito: true,
        duracaoLeitura: 2,
    },
];

function Historico() {
    const [pagina, setPagina] = useState("Histórico");
    const [conversas, setConversas] = useState<Conversa[]>(conversasIniciais);
    const [selecionadaId, setSelecionadaId] = useState<number | null>(1);
    const [pesquisa, setPesquisa] = useState("");
    const [filtro, setFiltro] = useState<Filtro>("todas");
    const [ultimosSeteDias, setUltimosSeteDias] = useState(false);
    const [indicePagina, setIndicePagina] = useState(1);
    const [mensagem, setMensagem] = useState("");

    const filtradas = useMemo(() => {
        const termo = pesquisa.trim().toLocaleLowerCase("pt-BR");
        const referencia = Math.max(...conversas.map(c => new Date(c.data).getTime()));
        return conversas
            .filter(c => (filtro === "todas" || c.modalidade === filtro)
                && (!termo || c.pergunta.toLocaleLowerCase("pt-BR").includes(termo))
                // Nos dados de demonstração, o período é relativo à consulta mais recente.
                && (!ultimosSeteDias || referencia - new Date(c.data).getTime() <= 7 * 24 * 60 * 60 * 1000))
            .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
    }, [conversas, filtro, pesquisa, ultimosSeteDias]);

    const totalPaginas = Math.max(1, Math.ceil(filtradas.length / ITENS_POR_PAGINA));
    const paginaAtual = Math.min(indicePagina, totalPaginas);
    const conversasPagina = filtradas.slice((paginaAtual - 1) * ITENS_POR_PAGINA, paginaAtual * ITENS_POR_PAGINA);
    const grupos = agruparPorDia(conversasPagina);
    const selecionada = conversas.find(c => c.id === selecionadaId);

    function atualizarFiltros(novoFiltro: Filtro) { setFiltro(novoFiltro); setIndicePagina(1); }
    function favoritar(id: number) { setConversas(atuais => atuais.map(c => c.id === id ? { ...c, favorito: !c.favorito } : c)); }
    function navegar(nome: string) {
        if (nome === "Histórico") { setPagina(nome); return; }
        if (nome === "Favoritos") { setPagina(nome); return; }
        setMensagem(`A seção “${nome}” não faz parte desta demonstração da tela de Histórico.`);
    }
    const exibidas = pagina === "Favoritos" ? conversasPagina.filter(c => c.favorito) : conversasPagina;
    const gruposExibidos = agruparPorDia(exibidas);
    const gruposRender = pagina === "Favoritos" ? gruposExibidos : grupos;


    return (
        <div className="home">
            <Aside />
            <div className="content-home tux-home">
                <Header />
                <div>
                    <h1>Histórico</h1>
                    <p>Retome suas consultas e acompanhe as orientações dos atendimentos</p>
                </div>
                <BarraPesquisa texto="Busque no histórico de consultas" />
                <div className="historico-lista">
                    {/* <HistoricoBatePapo />
                    <DetalhesBatePapo/> */}
                </div>
                {/* Aqui vai ter um componente que vai gerar a lista do histórico de conversas e do lado vai ter um preview da conversa */}
                <div className="paginacao-botoes">
                    <button
                        onClick={() => setIndicePagina((p) => Math.max(1, p - 1))}
                        disabled={paginaAtual === 1}
                    >
                        <ChevronLeft size={14} /> Anterior
                    </button>
                    {Array.from({ length: totalPaginas }, (_, i) => (
                        <button
                            key={i}
                            className={
                                paginaAtual === i + 1 ? "pagina-ativa" : "pagina-numero"
                            }
                            onClick={() => setIndicePagina(i + 1)}
                            aria-label={`Página ${i + 1}`}
                        >
                            {i + 1}
                        </button>
                    ))}
                    <button
                        onClick={() =>
                            setIndicePagina((p) => Math.min(totalPaginas, p + 1))
                        }
                        disabled={paginaAtual === totalPaginas}
                    >
                        Próxima <ChevronRight size={14} />
                    </button>
                </div>
            </div>
        </div>
    )
}
export default Historico