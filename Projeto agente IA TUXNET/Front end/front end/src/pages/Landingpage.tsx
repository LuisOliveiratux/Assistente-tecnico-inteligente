
import { useEffect, useState } from 'react';
import './Landingpage.css';
import { TiArrowRight } from "react-icons/ti";
import { Link } from 'react-router-dom';
import Logo from '../componetes/Logo';
import axios from "axios"
interface Pergunta {
    pergunta: string;
}

export default function Landingpage() {
    const [perguntas, setPerguntas] = useState<Pergunta | null>(null)
    const [resposta, setResposta] = useState<string | null>(null)

    const requisicaoAPI = async (pergunta:string) => {
        const respostaAPI = await axios.post('http://127.0.0.1:8000/api/assistente/perguntar', {pergunta: pergunta})
        setResposta(respostaAPI.data.resposta)
    }

    return (
        <main className="landingpage">
            <Logo size={75} />

            <div className="text-landingpage">
                <h3>Seu assistente técnico de redes FTTH</h3>
            </div>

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
            <div>
                <input type="text" placeholder= "Digite sua pergunta..." value={perguntas?.pergunta || ''} onChange={(e) => setPerguntas({ pergunta: e.target.value })} />
                <button onClick={() => requisicaoAPI(perguntas?.pergunta || '')}>Enviar</button>
            </div>
            <div>
                <p>Resposta: {resposta}</p>
            </div>
        </main>
    );
}
