import { LuHouse,  } from "react-icons/lu";

import './Aside.css'
import Logo from'./Logo.tsx'
import { GoGear } from "react-icons/go";
import { IoArrowBackOutline, IoTimeOutline } from "react-icons/io5";
import { FaRegStar } from "react-icons/fa6";
import { PiBookOpen } from "react-icons/pi";
import { GrMicrophone } from "react-icons/gr";

const itemsAside = [
    {icon: <LuHouse/>, label: 'Início', link: '/home'},
    {icon: <GrMicrophone/>, label: 'Assistente de Voz', link: '/assistente-voz'},
    {icon: <PiBookOpen />, label: 'Manuais', link: '/manuais'},
    {icon: <FaRegStar />, label: 'Favoritos', link: '/favoritos'},
    {icon: <IoTimeOutline />, label: 'Histórico', link: '/historico'},
    {icon: <GoGear />, label: 'Configurações', link: '/config'},
    {icon: <IoArrowBackOutline />, label: 'Sair', link: '/'}
]
function Aside() {
    return(
        <aside className="aside">
            <Logo size = {40}/>
            {itemsAside.map((item, index) => (
                <a key={index} href={item.link}>
                    {item.icon}
                    {item.label}
                </a>
            ))}            
        </aside>
    )
} 
export default Aside
