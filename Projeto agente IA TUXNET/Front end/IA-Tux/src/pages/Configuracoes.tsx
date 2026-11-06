import Aside from "../componetes/Aside";
import "./Home.css";
import { RiWifiOffLine } from "react-icons/ri";
import { GoPerson } from "react-icons/go";
import { IoIosArrowForward } from "react-icons/io";
import { RxPerson } from "react-icons/rx";
import "./Configuracoes.css"

function Configuracoes() {
    return (
        <main className="home">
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

                        <GoPerson style={{ fontSize: "20px" }} />
                        <p>Tec Infra</p>
                        <IoIosArrowForward />
                    </button>
                </header>
                <div >
                    <div className="config-text">
                        <h2>Configurações</h2>
                        <p>Deixe o Tuxnet pronto para sua rotina em campo.</p>
                    </div>
                    <div className="Home-config">
                        <button>Geral</button>
                        <button>Voz e acessibilidade</button>
                        <button>Privacidade</button>
                    </div>
                    <div style={{
                        display: "flex",
                        gap: "20px",
                        marginTop: "20px",
                        marginRight: "20px",
                        flexWrap: "wrap"
                    }}>
                        <div style={{
                            border: "1px solid #ccc",
                            borderRadius: "10px",
                            padding: "20px",
                            width: "55%",
                            height: "auto",
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                        }}>
                            <h3>Perfil do técnico</h3>
                            <p>Técnico de redes FTTH</p>
                            <RxPerson style={{
                                fontSize: "20px",
                                color: "#4E1192",
                                backgroundColor: "#EEE7FE",
                                padding: "10px",
                                borderRadius: "50%",
                            }} />

                            <div>
                                <form action="" method="get" className="form-config">
                                    <label htmlFor=""> Nome completo</label>
                                    <input type="text" />
                                    <label> E-mail</label>
                                    <input type="email" />
                                    <label> Equipe</label>
                                    <input type="text" />
                                    <label>Região</label>
                                    <input type="text" />
                                </form>
                            </div>
                        </div>
                        <div style={{
                            border: "1px solid #ccc",
                            borderRadius: "10px",
                            padding: "20px",
                            width: "30%",
                            height: "auto",
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px"
                        }}>
                            <h3>Conteúdo offline</h3>
                            <p style={{ fontSize: "10px", background: "#EAF6F0", width: "130px", padding: "7px", borderRadius: "20px", color: "#258269" }}>Pronto para usar em campo</p>
                            <p style={{ color: "#180D50", fontSize: "14px" }}>Seus manuais baixados continuam disponíveis mesmo sem internet.</p>
                        </div>
                        <div style={{
                            border: "1px solid #ccc",
                            borderRadius: "10px",
                            padding: "20px",
                            width: "55%",
                            height: "auto",
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px"
                        }}>
                            <h3>Preferência do aplicativo</h3>
                            <div className="form-config">
                                <label htmlFor="">Idioma</label>
                                <input type="text" />
                            </div>
                            <div>
                                
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}
export default Configuracoes;