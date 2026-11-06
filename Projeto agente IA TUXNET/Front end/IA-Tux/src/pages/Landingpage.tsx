import './Landingpage.css'
import { TiArrowRight } from "react-icons/ti";
import { Link } from 'react-router-dom';
import Logo from '../componetes/Logo';
import MascoteHome from "../assets/MascoteHome.jpg";
export default function Landingpage() {
    return (
        <main className="landingpage">
            <Logo size={75}/>
            <div className="text-landingpage">
                <h3> Seu assistente técnico de redes FTTH</h3>
            </div>
            <div className="btn-landingpage">
                <Link to="/home" className="button-landingpage" style={{ textDecoration: 'none', display: 'flex', justifyContent: 'space-evenly' }} >
                    Começar <TiArrowRight style={{ fontSize: '30px' }} />
                </Link>
            </div>
            <div className="text-landingpage">
                <h4> Conectando você ao melhor suporte.</h4>
            </div>
            {/* <img src={MascoteHome} alt="Mascote" className="mascote-home" /> */}
        </main>
    )
}
 