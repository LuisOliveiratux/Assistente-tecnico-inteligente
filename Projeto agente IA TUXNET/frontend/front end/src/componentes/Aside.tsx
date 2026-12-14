import { LuHouse, LuNetwork, LuShieldCheck } from "react-icons/lu";

import "./Aside.css";
import Logo from "./Logo.tsx";
import { GoGear } from "react-icons/go";
import { IoTimeOutline } from "react-icons/io5";
import { FaRegStar } from "react-icons/fa6";
import { PiBookOpen } from "react-icons/pi";
import { GrMicrophone } from "react-icons/gr";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useState } from "react";
import { MoreHorizontal } from "lucide-react";

const itemsAside = [
  { icon: <LuHouse />, label: "Início", link: "/home" },
  { icon: <GrMicrophone />,label: "Assistente de Voz",link: "/assistente-voz"},
  { icon: <PiBookOpen />, label: "Manuais", link: "/manuais" },
  { icon: <LuNetwork />, label: "Rede FTTH", link: "/rede" },
  { icon: <FaRegStar />, label: "Favoritos", link: "/favoritos" },
  { icon: <IoTimeOutline />, label: "Histórico", link: "/historico" },
  { icon: <GoGear />, label: "Configurações", link: "/config" },
];
function Aside() {
  const { user } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const items =
    user?.role === "admin"
      ? [
          ...itemsAside,
          { icon: <LuShieldCheck />, label: "Administração", link: "/admin" },
        ]
      : itemsAside;
  return (
    <aside className="aside tux-aside">
      <Logo size={40} />
      <nav aria-label="Navegação principal">
        {items.map((item) => (
          <NavLink
            key={item.link}
            to={item.link}
            data-label={item.label}
            className={({ isActive }) => (isActive ? "tux-nav-active" : "")}
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>
      <button
        className="tux-mobile-more"
        onClick={() => setMoreOpen((value) => !value)}
        aria-expanded={moreOpen}
      >
        <MoreHorizontal /> Mais
      </button>
      {moreOpen && (
        <div className="tux-mobile-more-menu">
          {items
            .filter((item) =>
              [
                "Assistente de Voz",
                "Rede FTTH",
                "Histórico",
                "Configurações",
                "Administração",
              ].includes(item.label),
            )
            .map((item) => (
              <NavLink
                key={item.link}
                to={item.link}
                onClick={() => setMoreOpen(false)}
              >
                {item.icon}
                {item.label}
              </NavLink>
            ))}
        </div>
      )}
    </aside>
  );
}
export default Aside;
