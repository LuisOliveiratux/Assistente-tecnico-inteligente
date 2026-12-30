import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import Home from './pages/Home.tsx'
import Configuracoes from './pages/Configuracoes.tsx';
import Historico from './pages/Historico.tsx'
import Favoritos from './pages/Favoritos.tsx'
import Assistente from './pages/Assistente.tsx';
import Manuais from './pages/Manuais.tsx';
import Rede from './pages/Rede.tsx';
import Login from './pages/Login.tsx';
import Administracao from './pages/Administracao.tsx';
import AdminUsuarioAtividade from './pages/AdminUsuarioAtividade.tsx';
import AdminUsuarioConversas from './pages/AdminUsuarioConversas.tsx';
import { useAuth } from './auth/AuthContext';

function Protegida({ admin = false }: { admin?: boolean }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="tux-loading">Carregando seu espaço…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/home" replace />;
  return <Outlet />;
}
 
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/login" element={<Login />} />
        <Route element={<Protegida />}>
          <Route path="/home" element={<Home />} />
          <Route path="/config" element={<Configuracoes />} />
          <Route path="/historico" element={<Historico/>}/>
          <Route path='/favoritos' element={<Favoritos/>}/>
          <Route path='/manuais' element={<Manuais/>}/>
          <Route path='/rede' element={<Rede/>}/>
          <Route path='/assistente-voz' element={<Assistente/>}/>
        </Route>
        <Route element={<Protegida admin />}>
          <Route path="/admin" element={<Administracao />} />
          <Route path="/administracao/usuarios/:id/atividade" element={<AdminUsuarioAtividade />} />
          <Route path="/administracao/usuarios/:id/conversas" element={<AdminUsuarioConversas />} />
        </Route>
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
