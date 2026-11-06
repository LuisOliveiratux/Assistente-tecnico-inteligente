import { FaSearch } from "react-icons/fa";

interface PesquisaProps {
    texto: string;
}
function BarraPesquisa({texto}:PesquisaProps) {
    return (
        <div >
            <FaSearch style={{ position: 'absolute', marginLeft: '10px', marginTop: '30px', color: '#4E1192' }} />
            <input style={{width: '90%', height: '40px', paddingLeft: '40px', borderRadius: '10px', border: '1px solid #ccc', marginTop: '20px'}} placeholder={texto}></input>
        </div>
    )
}
export default BarraPesquisa