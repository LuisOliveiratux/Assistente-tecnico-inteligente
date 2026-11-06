import Aside from "../componetes/Aside";
import "./Home.css";
import { RiWifiOffLine } from "react-icons/ri";
import { GoPerson } from "react-icons/go";
import { IoIosArrowForward } from "react-icons/io";
import Logo from'../componetes/Logo'
import MascoteHome from "../assets/MascoteHome.jpg";
import imageoffline from "../assets/imageoffline.jpg";
import { LuNotebookTabs, LuNotebookText } from "react-icons/lu";
import { GrMicrophone } from "react-icons/gr";
import { PiBookOpen } from "react-icons/pi";
import { FaRegStar } from "react-icons/fa6";
import { AiOutlineCluster } from "react-icons/ai";
import { FiDownload } from "react-icons/fi";

function Home() {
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

                        <GoPerson style={{ fontSize: "20px" }} /> Técnico FTTH
                        <IoIosArrowForward />
                    </button>
                </header>
                <div className="painel-home">
                    <div className="painel-home-textos">
                        <section>
                            <Logo size={70}/>
                        </section>
                        <section>
                            <h2
                                style={{
                                    fontSize: "30px",
                                    display: "flex",
                                    alignItems: "left",
                                    fontFamily: "Arial",
                                    
                                }}
                            >

                                Internet <br></br>sem dor de
                            </h2>
                            <b style={{ fontSize: "30px", fontFamily: "Arial" , fontWeight: "bold"}}>cabeça</b>
                        </section>
                        <section>
                            <p style={{ fontSize: "15px" }}>
                                Tire suas dúvidas, resolva problemas e <br></br> tenha acesso
                                aos principais manuais <br></br> técnicos, tudo em um só lugar.
                            </p>
                        </section>
                    </div>
                    <div className="img-home">
                        <img
                            className="img-landingpage"
                            src={MascoteHome}
                            alt="Logo do Tuxnet"
                            style={{ width: "100%", height: "100%", objectFit: "cover", backgroundImage: `url(${MascoteHome})`, backgroundSize: "cover", backgroundPosition: "center" }}
                        />
                    </div>
                </div>
                <div
                    className="section-home"
                    style={{
                        marginTop: "20px",
                        display: "flex",
                        gap: "20px",
                        flexWrap: "wrap",
                        marginBottom: "20px",
                    }}
                >
                    <div
                        style={{
                            border: "1px solid #ccc",
                            borderRadius: "10px",
                            padding: "20px",
                            width: "42%",
                            height: "350px",
                            display: "flex",
                            flexDirection: "column",
                        }}
                    >
                        <h3> Assistente de voz</h3>
                        <p>
                            <br></br>Como posso ajudar você hoje?
                        </p>
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "center",
                                alignItems: "center",
                                marginTop: "20px",
                                width: "100%",
                                height: "100%",
                            }}
                        >
                            <GrMicrophone
                                style={{
                                    fontSize: "40px",
                                    color: "#fff",
                                    backgroundColor: "#481186",
                                    padding: "30px",
                                    borderRadius: "50%",
                                    border: "2px solid #fff",
                                }}
                            />
                        </div>
                        <div
                            className="Home-features"
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                gap: "10px",
                                backgroundColor: "#F4F2FF",
                                margin: "16px, 4px, 16px,10px",
                                borderRadius: "10px",
                                padding: "10px",
                            }}
                        >
                            <p>
                                <GrMicrophone style={{ fontSize: "20px", color: "#4E1192" }} />
                                Reconhecimento de voz offline
                            </p>
                            <p>
                                <LuNotebookText
                                    style={{ fontSize: "20px", color: "#4E1192" }}
                                />
                                Respostas baseadas em manuais técnicos
                            </p>
                            <p>
                                <RiWifiOffLine style={{ fontSize: "20px", color: "#4E1192" }} />
                                Funciona sem internet
                            </p>
                        </div>
                    </div>
                    <div
                        className="acesso-rapido-home"
                        style={{
                            border: "1px solid #ccc",
                            borderRadius: "10px",
                            padding: "20px",
                            width: "45%",
                            height: "350px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "10px",
                        }}
                    >
                        <h3>Acesso rápido</h3>
                        <div>

                            <PiBookOpen
                                style={{
                                    fontSize: "24px",
                                    color: "#4E1192",
                                    backgroundColor: "#F4F2FF",
                                    padding: "10px",
                                    borderRadius: "10px",
                                }}
                            />
                            <section>
                                <h5>Manuais Técnicos</h5>
                                <p>Principais documentos de rede FTTH</p>
                            </section>
                        </div>
                        <div>
                            <LuNotebookTabs style={{ fontSize: "24px", color: "#4E1192", backgroundColor: "#F4F2FF", padding: "10px", borderRadius: "10px" }} />
                            <section>
                                <h5>Procedimentos</h5>
                                <p>Passo a passo para as principais ocorrências</p>
                            </section>
                        </div>
                        <div>

                            <AiOutlineCluster
                                style={{
                                    fontSize: "24px",
                                    color: "#4E1192",
                                    backgroundColor: "#F4F2FF",
                                    padding: "10px",
                                    borderRadius: "10px",
                                }}
                            />
                            <section>
                                <h5>Equipamentos</h5>
                                <p>Informações sobre equipamentos</p>
                            </section>
                        </div>
                        <div>

                            <FaRegStar
                                style={{
                                    fontSize: "24px",
                                    color: "#4E1192",
                                    backgroundColor: "#F4F2FF",
                                    padding: "10px",
                                    borderRadius: "10px",
                                }}
                            />
                            <section>
                                <h5>Favoritos</h5>
                                <p>Salve seus conteúdos favoritos</p>
                            </section>
                        </div>
                    </div>
                    <div
                        style={{
                            border: "1px solid #ccc",
                            borderRadius: "10px",
                            padding: "20px",
                            width: "40%",
                            height: "350px",
                            display: "flex",
                            flexDirection: "column",
                        }}
                    >
                        <h2>Últimas consultas</h2>
                        <div></div>
                    </div>
                    <div className="download-home">
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px", color:"#fff"}}>
                            <h2>Contéudo sempre <br></br>com você</h2>
                            <p>Baixe os manuais e deixe tudo <br></br> disponível offline</p>
                            <button className="button-landingpage"> <FiDownload /> Baixar Conteúdo</button>
                        </div>
                        <div>
                            <img
                                className="img-landingpage"
                                src={imageoffline}
                                alt="offline"
                            />
                        </div>

                    </div>
                </div>
            </div>
        </main>
    );
}
export default Home;
