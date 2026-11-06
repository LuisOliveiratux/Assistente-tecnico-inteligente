import Aside from "../componetes/Aside"
import "./Historico.css"
import { RiWifiOffLine } from "react-icons/ri";
import { GoPerson } from "react-icons/go";
import { IoIosArrowForward } from "react-icons/io";
import BarraPesquisa from "../componetes/BarraPesquisa";
import HistoricoBatePapo from "../componetes/HistoricoBatePapo";

function Historico() {
    return (
        <div className="home">
            <Aside />
            <div className="content-home">
                <header className="header-home">
                    <button
                        style={{
                            backgroundColor: "#EEE7FE",
                            gap: "10px",
                            width: "20%",
                            height: "35px",
                            borderRadius: "20px",
                            border: "none",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-evenly",
                            fontFamily: "sans-serif",
                            fontSize: "16px",
                        }}
                    >

                        <RiWifiOffLine style={{ color: "red" }} /> Modo offline
                    </button>
                    <button
                        style={{
                            backgroundColor: "#fff",
                            gap: "10px",
                            width: "20%",
                            height: "35px",
                            borderRadius: "20px",
                            border: "1px solid #ccc",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-evenly",
                            fontFamily: "sans-serif",
                            fontSize: "16px",
                            margin: "6px",
                        }}
                    >

                        <GoPerson style={{ fontSize: "20px" }} /> Técnico FTTH
                        <IoIosArrowForward />
                    </button>
                </header>
                <div>
                    <h1>Histórico</h1>
                    <p>Retome suas consultas e acompanhe as orientações dos atendimentos</p>
                </div>
                <BarraPesquisa texto="Busque no histórico de consultas"/>
                <div className="historico-lista">
                    {/* <HistoricoBatePapo />
                    <DetalhesBatePapo/> */}
                </div>
                {/* Aqui vai ter um componente que vai gerar a lista do histórico de conversas e do lado vai ter um preview da conversa */}
            </div>
        </div>
    )
}
export default Historico