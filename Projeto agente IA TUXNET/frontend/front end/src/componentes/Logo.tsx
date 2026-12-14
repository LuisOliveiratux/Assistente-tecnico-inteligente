import { CgMenuLeft } from "react-icons/cg";
import './Logo.css'

interface LogoProps {
  size: number;
}

function Logo({size}:LogoProps){
    return(
        <h1 style={{fontSize:size}} className="tux">Tux<span className= "net">net</span> <CgMenuLeft /> </h1>
    )
}export default Logo;