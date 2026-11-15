import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './App.css';
import { RutaProtegida } from './components/RutaProtegida';
import { ProveedorSesion } from './context/SesionContext';
import { InicioPage } from './pages/InicioPage';
import { LoginPage } from './pages/LoginPage';

function App() {
  return (
    <ProveedorSesion>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RutaProtegida />}>
            <Route path="/" element={<InicioPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ProveedorSesion>
  );
}

export default App;
