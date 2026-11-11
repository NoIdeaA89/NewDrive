import { useEffect, useState } from 'react';

type Estado = 'cargando' | 'ok' | 'error';

function App() {
  const [estado, setEstado] = useState<Estado>('cargando');
  const [detalle, setDetalle] = useState('');

  useEffect(() => {
    fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setDetalle(JSON.stringify(await res.json()));
        setEstado('ok');
      })
      .catch((e: Error) => {
        setDetalle(e.message);
        setEstado('error');
      });
  }, []);

  return (
    <div style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <h1>New Drive</h1>
      <p>
        Conexión con la API:{' '}
        <strong>
          {estado === 'cargando' && 'comprobando...'}
          {estado === 'ok' && '✅ conectada'}
          {estado === 'error' && '❌ sin conexión'}
        </strong>
      </p>
      {detalle && <pre>{detalle}</pre>}
    </div>
  );
}

export default App
