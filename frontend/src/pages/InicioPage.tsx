import { Link } from 'react-router-dom';
import { useSesion } from '../context/useSesion';
import { useRef, useState } from 'react';
import { useDrive } from '../hooks/useDrive';
import { api } from '../services/api';
import type { DriveNode } from '../types/drive';

export function InicioPage() {
  const { sesion, cerrarSesion } = useSesion();
  const drive = useDrive();
  const input = useRef<HTMLInputElement>(null);
  const [dragging,setDragging] = useState(false);
  const [dialog,setDialog] = useState<{type: 'folder' | 'rename' | 'share' | 'delete'; node?: DriveNode} | null>(null);
  const [name,setName] = useState('');
  const [role,setRole] = useState('read');
  const [shares,setShares] = useState<{username:string;role:string}[]>([]);
  const [busy,setBusy] = useState(false);
  const canWrite = drive.current?.role !== 'read' && (!drive.shared || !!drive.parentId);
  function open(type: 'folder' | 'rename' | 'share' | 'delete',node?: DriveNode) {
    setName(type === 'rename' ? node?.name || '' : ''); setRole('read'); setShares([]); setDialog({type,node});
    if (type === 'share' && node) void drive.action(async () => { const {data} = await api.get(`/drive/${node.id}/shares`); setShares(data.shares); });
  }
  async function submit() {
    if (!dialog) return;
    setBusy(true);
    await drive.action(async () => {
      if (dialog.type === 'folder') await api.post('/drive',{name,type:'folder',parentId:drive.parentId});
      if (dialog.type === 'rename') await api.patch(`/drive/${dialog.node!.id}`,{name});
      if (dialog.type === 'delete') await api.delete(`/drive/${dialog.node!.id}`);
      if (dialog.type === 'share') await api.put(`/drive/${dialog.node!.id}/shares`,{username:name,role});
      setDialog(null);
    });
    setBusy(false);
  }
  async function download(node: DriveNode) {
    await drive.action(async () => {
      const {data} = await api.get(`/drive/${node.id}/download`,{responseType:'blob'});
      const url = URL.createObjectURL(data); const link = document.createElement('a');
      link.href = url; link.download = node.name; link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
    });
  }

  return (
    <div className="pagina-inicio">
      <header className="barra-superior">
        <Link className="marca" to="/">NewDrive</Link>
        <div className="usuario-activo">
          <span>{sesion?.usuario.username}</span>
          <button className="boton-secundario" onClick={cerrarSesion} type="button">
            Cerrar sesión
          </button>
        </div>
      </header>
      <main className="drive-layout">
        <aside className="drive-sidebar">
          <p className="etiqueta">TU ESPACIO</p>
          <button className={!drive.shared ? 'nav-active' : ''} onClick={() => {drive.setShared(false);drive.setPath([]);}}>Mis archivos</button>
          <button className={drive.shared ? 'nav-active' : ''} onClick={() => {drive.setShared(true);drive.setPath([]);}}>Compartidos conmigo</button>
          <p className="sidebar-note">Organiza y comparte tus archivos en un solo lugar.</p>
        </aside>
        <section className={`drive-content ${dragging ? 'dragging' : ''}`}
          onDragOver={e => {e.preventDefault(); if (canWrite) setDragging(true);}}
          onDragLeave={e => {if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);}}
          onDrop={e => {e.preventDefault();setDragging(false);if (canWrite) void drive.upload(e.dataTransfer.files);}}>
          <div className="drive-heading"><div><p className="etiqueta">Hola, {sesion?.usuario.username}</p><h1>{drive.current?.name || (drive.shared ? 'Compartidos conmigo' : 'Mis archivos')}</h1></div>
            {canWrite && <div className="drive-actions"><button className="boton-secundario" onClick={() => open('folder')}>Nueva carpeta</button><button className="boton-principal" onClick={() => input.current?.click()}>Subir archivos</button></div>}
          </div>
          <input ref={input} type="file" multiple hidden onChange={e => {if(e.target.files) void drive.upload(e.target.files);e.target.value='';}} />
          <nav className="breadcrumbs" aria-label="Ubicación"><button onClick={() => drive.setPath([])}>{drive.shared ? 'Compartidos' : 'Mi unidad'}</button>{drive.path.map((node,i) => <span key={node.id}> / <button onClick={() => drive.setPath(drive.path.slice(0,i+1))}>{node.name}</button></span>)}</nav>
          {drive.error && <p role="alert" className="mensaje-error">{drive.error}</p>}
          {drive.current?.role === 'read' && <p className="read-note">Solo lectura: puedes explorar y descargar archivos.</p>}
          <div className="file-table"><table><thead><tr><th>Nombre</th><th>Tamaño</th><th>Estado / acceso</th><th>Acciones</th></tr></thead><tbody>
            {drive.nodes.map(node => <tr key={node.id}><td><button className="file-name" onClick={() => node.type === 'folder' ? drive.setPath([...drive.path,node]) : node.status === 'ready' && void download(node)}><span aria-hidden="true">{node.type === 'folder' ? '📁' : '📄'}</span> {node.name}</button></td><td>{node.type === 'folder' ? '—' : node.size < 1024 ? `${node.size} B` : `${(node.size / 1024 / 1024).toFixed(2)} MB`}</td><td><span className={`status status-${node.status}`}>{node.status === 'pending' ? 'Procesando' : node.status === 'error' ? 'Error' : node.role === 'owner' ? 'Propietario' : node.role === 'edit' ? 'Edición' : 'Solo lectura'}</span></td><td><div className="row-actions">
              {node.type === 'file' && node.status === 'ready' && <button onClick={() => void download(node)}>Descargar</button>}
              {node.role !== 'read' && <><button onClick={() => open('rename',node)}>Renombrar</button><button onClick={() => open('delete',node)}>{node.status === 'pending' ? 'Cancelar' : 'Eliminar'}</button></>}
              {node.role === 'owner' && <button onClick={() => open('share',node)}>Compartir</button>}
            </div></td></tr>)}
          </tbody></table></div>
          {!drive.nodes.length && <div className="drive-empty"><div aria-hidden="true">📂</div><h2>{drive.loading ? 'Cargando…' : 'Todavía no hay archivos'}</h2><p>{canWrite ? 'Arrastra archivos aquí o usa el botón Subir archivos.' : 'Los archivos compartidos aparecerán aquí.'}</p></div>}
          {drive.transfers.length > 0 && <section className="transfers" aria-label="Cargas"><h2>Cargas</h2>{drive.transfers.map(t => <div className="transfer" key={t.key}><div><strong>{t.name}</strong><p>{t.state === 'uploading' ? `Subiendo ${t.progress}%` : t.state === 'queued' ? 'Procesando en la nube…' : t.state === 'done' ? 'Completado' : t.state === 'cancelled' ? 'Cancelado' : t.error}</p><progress value={t.progress} max={100} /></div>{['uploading','queued'].includes(t.state) && <button className="boton-secundario" onClick={() => void drive.cancel(t)}>Cancelar</button>}</div>)}</section>}
        </section>
      </main>
      {dialog && <div className="modal-backdrop"><section className="drive-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">{dialog.type === 'folder' ? 'Nueva carpeta' : dialog.type === 'rename' ? 'Renombrar' : dialog.type === 'share' ? `Compartir ${dialog.node?.name}` : `Eliminar ${dialog.node?.name}`}</h2>
        <form onSubmit={e => {e.preventDefault();void submit();}}>
          {dialog.type === 'delete' ? <p>Se eliminará este elemento{dialog.node?.type === 'folder' ? ' y todo su contenido' : ''}.</p> : <><label htmlFor="node-name">{dialog.type === 'share' ? 'Nombre de usuario' : 'Nombre'}</label><input id="node-name" autoFocus required maxLength={255} value={name} onChange={e => setName(e.target.value)} />{dialog.type === 'share' && <><label htmlFor="share-role">Permiso</label><select id="share-role" value={role} onChange={e => setRole(e.target.value)}><option value="read">Solo lectura</option><option value="edit">Edición</option></select><p>El permiso se aplica también al contenido de la carpeta.</p>{shares.map(s => <div className="share-row" key={s.username}><span>{s.username} · {s.role === 'read' ? 'Solo lectura' : 'Edición'}</span><button type="button" onClick={() => void drive.action(async () => {await api.delete(`/drive/${dialog.node!.id}/shares/${encodeURIComponent(s.username)}`);setShares(old => old.filter(x => x.username !== s.username));})}>Quitar acceso</button></div>)}</>}</>}
          {drive.error && <p className="mensaje-error" role="alert">{drive.error}</p>}
          <div className="dialog-actions"><button type="button" className="boton-secundario" disabled={busy} onClick={() => setDialog(null)}>Cerrar</button><button className="boton-principal" disabled={busy} type="submit">{busy ? 'Guardando…' : dialog.type === 'delete' ? 'Eliminar' : 'Guardar'}</button></div>
        </form></section></div>}
    </div>
  );
}
