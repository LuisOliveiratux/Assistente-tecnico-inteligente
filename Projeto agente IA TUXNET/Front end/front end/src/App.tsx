import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Landingpage from './pages/Landingpage.tsx'
import Home from './pages/Home.tsx'
import Configuracoes from './pages/Configuracoes.tsx';
import Historico from './pages/Historico.tsx'
import Favoritos from './pages/Favoritos.tsx'
import Assistente from './pages/Assistente.tsx';
import Manuais from './pages/Manuais.tsx';
 
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landingpage />} />
        <Route path="/home" element={<Home />} />
        <Route path="/config" element={<Configuracoes />} />
        <Route path="/historico" element={<Historico/>}/>
        <Route path='/favoritos' element={<Favoritos/>}/>
        <Route path='/manuais' element={<Manuais/>}/>
        <Route path='/assistente-voz' element={<Assistente/>}/>
      </Routes>
    </BrowserRouter>
  )
}

export default App
