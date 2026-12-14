
import "./InfiniteCarousel.css";
// import Mascote from "../assets/MascoteHome.jpg"
const imagens = [
  "/images/Tuxnet — Assistente de Voz desktop.png",
  "/images/Tuxnet — Configurações desktop.png",
  // "/images/Configurações desktop.png",
  // "/images/conversa técnica.png",
  // "/images/escuta de voz.png",
  // "/images/Favoritos desktop.png",
  // "/images/Histórico desktop.png",
  // "/images/início móvel.png",
  // "/images/Manuais desktop.png",
  // "/images/manuais e documentos.png",
  // "/images/site desktop.png",
  // "/images/Assistente de Voz desktop.png"
];

export default function InfiniteCarousel() {
  return (
    <section className="carousel-container">
      <div className="carousel-track">
        {[...imagens, ...imagens].map((imagem, index) => (
          <img
            key={index}
            src={imagem}
            alt={`Imagem ${index % imagens.length + 1}`}
            className="carousel-image"
          />
        ))}
      </div>
    </section>
  );
}
