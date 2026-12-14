import Aside from "../componentes/Aside"
import BarraPesquisa from "../componentes/BarraPesquisa"
import Header from "../componentes/Header"

function Favoritos() {
    return (
        <main className="home">
            <Aside />
            <div className="content-home tux-home">
                <Header />

                <div className="content-home">
                    <h1>Favoritos</h1>
                    <p>Seus manuais e orientações essenciais, sempre à mão.</p>
                    <BarraPesquisa texto="Busque nos seus favoritos" />
                </div>
                <div className="favoritos-lista">
                    {/* Lista de favoritos */}
                </div>
            </div>
        </main>
    )
}
export default Favoritos