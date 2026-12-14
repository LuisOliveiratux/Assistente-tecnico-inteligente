import InfiniteCarousel from "../componentes/InfiniteCarousel";
import { useEffect, useState } from 'react';
import './Landingpage.css';
import { TiArrowRight } from "react-icons/ti";
import { Link } from 'react-router-dom';
import Logo from '../componentes/Logo';
import axios from "axios"
interface Pergunta {
    pergunta: string;
}

export default function Landingpage() {
    const [perguntas, setPerguntas] = useState<Pergunta | null>(null)
    const [resposta, setResposta] = useState<string | null>(null)

    const requisicaoAPI = async (pergunta: string) => {
        const respostaAPI = await axios.post('http://127.0.0.1:8000/api/assistente/perguntar', { pergunta: pergunta })
        setResposta(respostaAPI.data.resposta)
    }

    return (
        <main className="landingpage">
            <Logo size={75} />

            <div className="text-landingpage">
                <h3>Seu assistente técnico de redes FTTH</h3>
            </div>
            <h1>Conheça nossa comunidade</h1>
            <InfiniteCarousel />
            <div className="btn-landingpage">
                <Link
                    to="/home"
                    className="button-landingpage"
                    style={{
                        textDecoration: 'none',
                        display: 'flex',
                        justifyContent: 'space-evenly'
                    }}
                >
                    Começar <TiArrowRight style={{ fontSize: '30px' }} />
                </Link>
            </div>
        </main>
    );
}
