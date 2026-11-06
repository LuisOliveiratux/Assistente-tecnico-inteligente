import { FaSearch } from "react-icons/fa";

interface PesquisaProps {
    texto: string;
}
function BarraPesquisa({texto}:PesquisaProps) {
    return (
        <div >
            <input placeholder={texto}></input>
        </div>
    )
}
export default BarraPesquisa