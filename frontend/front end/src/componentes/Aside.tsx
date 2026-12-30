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
import { useEffect, useState } from "react";
import { MoreHorizontal, X } from "lucide-react";

const itemsAside = [
  { icon: <LuHouse />, label: "Início", link: "/home" },
  {
    icon: <GrMicrophone />,
    label: "Assistente de Voz",
    link: "/assistente-voz",
  },
  { icon: <PiBookOpen />, label: "Manuais", link: "/manuais" },
  { icon: <LuNetwork />, label: "Rede FTTH", link: "/rede" },
  { icon: <FaRegStar />, label: "Favoritos", link: "/favoritos" },
  { icon: <IoTimeOutline />, label: "Histórico", link: "/historico" },
  { icon: <GoGear />, label: "Configurações", link: "/config" },
];
function Aside() {
  const { user } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const toggle = () => setDrawerOpen((value) => !value);
    const close = () => setDrawerOpen(false);
    window.addEventListener("tux:toggle-drawer", toggle);
    window.addEventListener("tux:close-drawer", close);
    return () => {
      window.removeEventListener("tux:toggle-drawer", toggle);
      window.removeEventListener("tux:close-drawer", close);
    };
  }, []);

  const items =
    user?.role === "admin"
      ? [
          ...itemsAside,
          { icon: <LuShieldCheck />, label: "Administração", link: "/admin" },
        ]
      : itemsAside;
  return (
    <>
      {drawerOpen && (
        <div
          className="tux-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}
      <aside
        className={`aside tux-aside${drawerOpen ? " is-drawer-open" : ""}`}
      >
        <div className="tux-aside-top">
          <Logo size={40} />
          <button
            type="button"
            className="tux-drawer-close"
            aria-label="Fechar menu"
            onClick={() => setDrawerOpen(false)}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Navegação principal">
          {items.map((item) => (
            <NavLink
              key={item.link}
              to={item.link}
              data-label={item.label}
              onClick={() => setDrawerOpen(false)}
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
    </>
  );
}
export default Aside;
