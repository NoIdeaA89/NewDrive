import { Link } from "react-router-dom";
import { useSesion } from "../context/useSesion";
import { useRef, useState } from "react";
import { useDrive } from "../hooks/useDrive";
import { api } from "../services/api";
import type { DriveNode } from "../types/drive";
import { Brand, Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import "./DrivePage.css";

const DRIVE_FILE_DRAG_TYPE = "application/x-newdrive-file";

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
}

export function InicioPage() {
  const { sesion, cerrarSesion } = useSesion();
  const drive = useDrive();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [draggedFile, setDraggedFile] = useState<DriveNode | null>(null);
  const [dropTargetId, setDropTargetId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<{
    type: "folder" | "rename" | "share" | "delete";
    node?: DriveNode;
  } | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("read");
  const [shares, setShares] = useState<{ username: string; role: string }[]>(
    [],
  );
  const [inheritedShares, setInheritedShares] = useState<
    { username: string; role: "read" | "edit"; sourceName: string }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [sharesLoading, setSharesLoading] = useState(false);
  const [transfersOpen, setTransfersOpen] = useState(true);
  const canWrite =
    drive.current?.role !== "read" && (!drive.shared || !!drive.parentId);
  function canMoveFileTo(folder: DriveNode) {
    return draggedFile?.type === "file"
      && draggedFile.role !== "read"
      && folder.type === "folder"
      && folder.role !== "read"
      && draggedFile.ownerId === folder.ownerId
      && draggedFile.parentId !== folder.id;
  }
  function open(
    type: "folder" | "rename" | "share" | "delete",
    node?: DriveNode,
  ) {
    drive.setError("");
    setName(type === "rename" ? node?.name || "" : "");
    setRole("read");
    setShares([]);
    setInheritedShares([]);
    setDialog({ type, node });
    if (type === "share" && node) {
      setSharesLoading(true);
      void drive
        .action(async () => {
          const { data } = await api.get(`/drive/${node.id}/shares`);
          setShares(data.shares);
          setInheritedShares(data.inheritedShares ?? []);
        })
        .finally(() => setSharesLoading(false));
    }
  }
  async function submit() {
    if (!dialog) return;
    setBusy(true);
    await drive.action(async () => {
      if (dialog.type === "folder")
        await api.post("/drive", {
          name,
          type: "folder",
          parentId: drive.parentId,
        });
      if (dialog.type === "rename")
        await api.patch(`/drive/${dialog.node!.id}`, { name });
      if (dialog.type === "delete")
        await api.delete(`/drive/${dialog.node!.id}`);
      if (dialog.type === "share")
        await api.put(`/drive/${dialog.node!.id}/shares`, {
          username: name,
          role,
        });
      setDialog(null);
    });
    setBusy(false);
  }
  async function download(node: DriveNode) {
    await drive.action(async () => {
      const { data } = await api.get(`/drive/${node.id}/download`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = node.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  async function changeShare(username: string, nextRole: string) {
    if (!dialog?.node) return;
    const id = dialog.node.id;
    setBusy(true);
    await drive.action(async () => {
      await api.put(`/drive/${id}/shares`, { username, role: nextRole });
      setShares((old) =>
        old.map((share) =>
          share.username === username ? { ...share, role: nextRole } : share,
        ),
      );
    });
    setBusy(false);
  }

  return (
    <div className="pagina-inicio new-drive">
      <header className="barra-superior">
        <Link to="/" aria-label="NewDrive, inicio">
          <Brand />
        </Link>
        <div className="usuario-activo">
          <span className="user-chip">
            <span className="avatar" aria-hidden="true">
              {sesion?.usuario.username.slice(0, 1).toUpperCase()}
            </span>
            {sesion?.usuario.username}
          </span>
          <button
            className="logout-button"
            onClick={cerrarSesion}
            type="button"
          >
            <Icon name="logout" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </header>
      <div className="drive-layout">
        <aside className="drive-sidebar">
          <p className="sidebar-label">TU ESPACIO</p>
          <nav aria-label="Navegación principal">
            <button
              aria-current={!drive.shared ? "page" : undefined}
              className={!drive.shared ? "nav-active" : ""}
              onClick={() => {
                drive.setSharedView(false);
              }}
            >
              <Icon name="folder" />
              Mis archivos
            </button>
            <button
              aria-current={drive.shared ? "page" : undefined}
              className={drive.shared ? "nav-active" : ""}
              onClick={() => {
                drive.setSharedView(true);
              }}
            >
              <Icon name="users" />
              Compartidos conmigo
            </button>
          </nav>
          <p className="sidebar-note">
            Todo en su lugar.
            <br />
            Listo para compartir.
          </p>
        </aside>
        <main
          className={`drive-content ${drive.transfers.length ? "has-transfers" : ""} ${dragging ? "dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (canWrite && !Array.from(e.dataTransfer.types).includes(DRIVE_FILE_DRAG_TYPE)) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node))
              setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (Array.from(e.dataTransfer.types).includes(DRIVE_FILE_DRAG_TYPE)) return;
            if (canWrite) {
              setTransfersOpen(true);
              void drive.upload(e.dataTransfer.files);
            }
          }}
        >
          <div className="drive-heading">
            <div>
              <nav className="breadcrumbs" aria-label="Ubicación">
                <div className="breadcrumb-history" role="group" aria-label="Historial de carpetas">
                  <button
                    type="button"
                    aria-label="Carpeta anterior"
                    title="Carpeta anterior"
                    disabled={!drive.canGoBack}
                    onClick={drive.goBack}
                  >
                    <Icon name="chevron" className="history-back-icon" />
                  </button>
                  <button
                    type="button"
                    aria-label="Carpeta siguiente"
                    title="Carpeta siguiente"
                    disabled={!drive.canGoForward}
                    onClick={drive.goForward}
                  >
                    <Icon name="chevron" />
                  </button>
                </div>
                <Icon name={drive.shared ? "users" : "cloud"} />
                <button onClick={() => drive.navigatePath([])}>
                  {drive.shared ? "Compartidos" : "Mi unidad"}
                </button>
                {drive.path.map((node, i) => (
                  <span key={node.id}>
                    <Icon name="chevron" />
                    <button
                      aria-current={
                        i === drive.path.length - 1 ? "location" : undefined
                      }
                      onClick={() => drive.navigatePath(drive.path.slice(0, i + 1))}
                    >
                      {node.name}
                    </button>
                  </span>
                ))}
              </nav>
              <h1>
                {drive.current?.name ||
                  (drive.shared ? "Compartidos conmigo" : "Mis archivos")}
              </h1>
              <p>
                Hola, {sesion?.usuario.username}.{" "}
                {drive.shared
                  ? "Estos son los elementos que han compartido contigo."
                  : "Organiza y comparte tus archivos en un solo lugar."}
              </p>
            </div>
            {canWrite && (
              <div className="drive-actions">
                <button
                  className="boton-secundario"
                  onClick={() => open("folder")}
                >
                  <Icon name="plus" />
                  Nueva carpeta
                </button>
                <button
                  className="boton-principal"
                  onClick={() => input.current?.click()}
                >
                  <Icon name="upload" />
                  Subir archivos
                </button>
              </div>
            )}
          </div>
          <input
            aria-label="Seleccionar archivos para subir"
            ref={input}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) {
                setTransfersOpen(true);
                void drive.upload(e.target.files);
              }
              e.target.value = "";
            }}
          />
          {drive.error && !dialog && (
            <p role="alert" className="mensaje-error">
              <Icon name="info" />
              {drive.error}
            </p>
          )}
          {!canWrite && (
            <p className="read-note">
              <Icon name="info" />
              {drive.current?.role === "read"
                ? "Solo lectura: puedes explorar y descargar archivos."
                : "Abre una carpeta compartida para explorar su contenido. Las acciones disponibles dependen de tu permiso."}
            </p>
          )}
          {canWrite && (
            <button className="dropzone" onClick={() => input.current?.click()}>
              <span className="dropzone-icon">
                <Icon name="upload" width="26" height="26" />
              </span>
              <strong>
                {dragging
                  ? "Suelta los archivos para subirlos"
                  : "Arrastra y suelta tus archivos aquí"}
              </strong>
              <span>
                o haz clic para explorar tu equipo · Máx. 500 MiB por archivo
              </span>
            </button>
          )}
          <section className="files-panel" aria-busy={drive.loading}>
            <header className="files-heading">
              <h2>Archivos y carpetas</h2>
              <span>
                {drive.nodes.length}{" "}
                {drive.nodes.length === 1 ? "ELEMENTO" : "ELEMENTOS"}
              </span>
            </header>
            <div className="file-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Nombre</th>
                    <th scope="col">Tamaño</th>
                    <th scope="col">Estado / acceso</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {drive.nodes.map((node) => (
                    <tr
                      key={node.id}
                      className={dropTargetId === node.id ? "drop-target" : ""}
                      onDragOver={(e) => {
                        if (!canMoveFileTo(node)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setDropTargetId(node.id);
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDropTargetId(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!canMoveFileTo(node)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const fileId = Number(e.dataTransfer.getData(DRIVE_FILE_DRAG_TYPE));
                        if (draggedFile && fileId === draggedFile.id) {
                          void drive.action(() => api.patch(`/drive/${fileId}/move`, {parentId:node.id}));
                        }
                        setDropTargetId(null);
                      }}
                    >
                      <td>
                        <button
                          className="file-name"
                          draggable={canWrite && node.type === "file" && node.status === "ready" && node.role !== "read"}
                          onDragStart={(e) => {
                            if (node.type !== "file" || node.status !== "ready") return;
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData(DRIVE_FILE_DRAG_TYPE, String(node.id));
                            setDraggedFile(node);
                          }}
                          onDragEnd={() => {
                            setDraggedFile(null);
                            setDropTargetId(null);
                          }}
                          disabled={
                            node.type === "file" && node.status !== "ready"
                          }
                          onClick={() =>
                            node.type === "folder"
                              ? drive.navigatePath([...drive.path, node])
                              : void download(node)
                          }
                        >
                          <span className={`file-icon ${node.type}`}>
                            <Icon
                              name={node.type === "folder" ? "folder" : "file"}
                            />
                          </span>
                          <span className="file-details">
                            <strong>{node.name}</strong>
                            <small>
                              {node.type === "folder"
                                ? "Carpeta"
                                : node.status === "pending"
                                  ? "Procesando en la nube"
                                  : node.status === "error"
                                    ? "No se pudo procesar"
                                    : "Archivo"}
                            </small>
                          </span>
                        </button>
                      </td>
                      <td className="size-cell">
                        {node.type === "folder" ? "—" : fileSize(node.size)}
                      </td>
                      <td>
                        <span
                          className={`status status-${node.status} role-${node.role}`}
                        >
                          {node.status === "pending"
                            ? "Procesando"
                            : node.status === "error"
                              ? "Error"
                              : node.role === "owner"
                                ? "Propietario"
                                : node.role === "edit"
                                  ? "Edición"
                                  : "Solo lectura"}
                        </span>
                      </td>
                      <td>
                        <div
                          className="row-actions"
                          role="group"
                          aria-label={`Acciones de ${node.name}`}
                        >
                          {node.type === "file" && node.status === "ready" && (
                            <button
                              className="icon-button"
                              title="Descargar"
                              aria-label={`Descargar ${node.name}`}
                              onClick={() => void download(node)}
                            >
                              <Icon name="download" />
                            </button>
                          )}
                          {node.role !== "read" && (
                            <button
                              className="icon-button"
                              title="Renombrar"
                              aria-label={`Renombrar ${node.name}`}
                              onClick={() => open("rename", node)}
                            >
                              <Icon name="edit" />
                            </button>
                          )}
                          {node.role === "owner" && (
                            <button
                              className="icon-button"
                              title="Compartir"
                              aria-label={`Compartir ${node.name}`}
                              onClick={() => open("share", node)}
                            >
                              <Icon name="share" />
                            </button>
                          )}
                          {node.role !== "read" && (
                            <button
                              className="icon-button danger"
                              title={
                                node.status === "pending"
                                  ? "Cancelar carga"
                                  : "Eliminar"
                              }
                              aria-label={`${node.status === "pending" ? "Cancelar carga de" : "Eliminar"} ${node.name}`}
                              onClick={() => open("delete", node)}
                            >
                              <Icon
                                name={
                                  node.status === "pending" ? "close" : "trash"
                                }
                              />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!drive.nodes.length && (
              <div className="drive-empty">
                <span className="empty-icon">
                  <Icon
                    name={drive.shared ? "users" : "folder"}
                    width="30"
                    height="30"
                  />
                </span>
                <h3>
                  {drive.loading
                    ? "Cargando archivos…"
                    : drive.shared
                      ? "Todavía no hay archivos compartidos"
                      : "Tu carpeta está lista para empezar"}
                </h3>
                <p>
                  {canWrite
                    ? "Sube tu primer archivo o crea una carpeta para organizarte."
                    : "Los elementos compartidos con tu usuario aparecerán aquí."}
                </p>
              </div>
            )}
          </section>
          {drive.transfers.length > 0 && (
            <section className="transfers" aria-label="Cargas">
              <button
                className="transfers-toggle"
                aria-expanded={transfersOpen}
                onClick={() => setTransfersOpen(!transfersOpen)}
              >
                <Icon name="cloud" />
                <strong>Cargas ({drive.transfers.length})</strong>
                <Icon
                  name="chevron"
                  className={transfersOpen ? "rotate-chevron" : ""}
                />
              </button>
              {transfersOpen && (
                <div className="transfers-list">
                  {drive.transfers.map((t) => (
                    <div className="transfer" key={t.key}>
                      <span className="transfer-icon">
                        <Icon name={t.state === "done" ? "check" : "file"} />
                      </span>
                      <div>
                        <strong>{t.name}</strong>
                        <p role="status">
                          {t.state === "uploading"
                            ? `Subiendo ${t.progress}%`
                            : t.state === "queued"
                              ? "Procesando en la nube…"
                              : t.state === "done"
                                ? "Completado"
                                : t.state === "cancelled"
                                  ? "Cancelado"
                                  : t.error}
                        </p>
                        {t.state === "uploading" && (
                          <progress
                            aria-label={`Progreso de ${t.name}`}
                            value={t.progress}
                            max={100}
                          />
                        )}
                      </div>
                      {["uploading", "queued"].includes(t.state) && (
                        <button
                          className="icon-button danger"
                          aria-label={`Cancelar carga de ${t.name}`}
                          title="Cancelar carga"
                          onClick={() => void drive.cancel(t)}
                        >
                          <Icon name="close" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>
      {dialog && (
        <Modal
          busy={busy || sharesLoading}
          onClose={() => setDialog(null)}
          title={
            dialog.type === "folder"
              ? "Nueva carpeta"
              : dialog.type === "rename"
                ? "Renombrar"
                : dialog.type === "share"
                  ? `Compartir “${dialog.node?.name}”`
                  : `Eliminar “${dialog.node?.name}”`
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {dialog.type === "delete" ? (
              <div className="delete-notice">
                <span className="delete-icon">
                  <Icon name="trash" />
                </span>
                <p>
                  Se eliminará este elemento
                  {dialog.node?.type === "folder" ? " y todo su contenido" : ""}
                  . Esta acción no se puede deshacer.
                </p>
              </div>
            ) : (
              <>
                <p className="dialog-description">
                  {dialog.type === "share"
                    ? "Gestiona quién puede acceder a este elemento."
                    : dialog.type === "folder"
                      ? "Dale un nombre a tu nueva carpeta."
                      : "Elige un nuevo nombre para este elemento."}
                </p>
                <label htmlFor="node-name">
                  {dialog.type === "share"
                    ? "Nombre de usuario exacto"
                    : "Nombre"}
                </label>
                <input
                  id="node-name"
                  autoFocus
                  required
                  disabled={busy}
                  placeholder={
                    dialog.type === "share"
                      ? "Ej. demo-luis"
                      : "Escribe un nombre"
                  }
                  maxLength={255}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {dialog.type === "share" && (
                  <>
                    <label htmlFor="share-role">Permiso</label>
                    <select
                      id="share-role"
                      value={role}
                      disabled={busy}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="read">Solo lectura</option>
                      <option value="edit">Edición</option>
                    </select>
                    <div className="inherit-note">
                      <Icon name="info" />
                      <p>
                        {dialog.node?.type === "folder"
                          ? "El permiso se aplica también al contenido de la carpeta. Los archivos creados dentro pertenecen a su propietario."
                          : "Los permisos heredados se gestionan desde la carpeta que los concede."}
                      </p>
                    </div>
                    <div className="shares-heading">
                      Accesos directos <span>{shares.length}</span>
                    </div>
                    {sharesLoading ? (
                      <p role="status">Cargando accesos…</p>
                    ) : shares.length === 0 ? (
                      <p className="no-shares">
                        Aún no has compartido este elemento directamente.
                      </p>
                    ) : (
                      shares.map((s) => (
                        <div className="share-row" key={s.username}>
                          <span className="avatar" aria-hidden="true">
                            {s.username.slice(0, 1).toUpperCase()}
                          </span>
                          <strong>{s.username}</strong>
                          <select
                            aria-label={`Permiso de ${s.username}`}
                            value={s.role}
                            disabled={busy}
                            onChange={(e) =>
                              void changeShare(s.username, e.target.value)
                            }
                          >
                            <option value="read">Solo lectura</option>
                            <option value="edit">Edición</option>
                          </select>
                          <button
                            type="button"
                            className="icon-button danger"
                            disabled={busy}
                            aria-label={`Quitar acceso de ${s.username}`}
                            title="Quitar acceso"
                            onClick={() => {
                              setBusy(true);
                              void drive
                                .action(async () => {
                                  await api.delete(
                                    `/drive/${dialog.node!.id}/shares/${encodeURIComponent(s.username)}`,
                                  );
                                  setShares((old) =>
                                    old.filter(
                                      (x) => x.username !== s.username,
                                    ),
                                  );
                                })
                                .finally(() => setBusy(false));
                            }}
                          >
                            <Icon name="trash" />
                          </button>
                        </div>
                      ))
                    )}
                    {!sharesLoading && inheritedShares.length > 0 && (
                      <>
                        <div className="shares-heading">
                          Accesos heredados <span>{inheritedShares.length}</span>
                        </div>
                        <ul className="inherited-shares">
                          {inheritedShares.map((share) => (
                            <li key={share.username}>
                              <strong>{share.username}</strong>
                              <span>
                                {share.role === "edit" ? "Edición" : "Solo lectura"} · Desde «{share.sourceName}»
                              </span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                )}
              </>
            )}
            {drive.error && (
              <p className="mensaje-error" role="alert">
                {drive.error}
              </p>
            )}
            <div className="dialog-actions">
              <button
                type="button"
                className="boton-secundario"
                disabled={busy || sharesLoading}
                onClick={() => setDialog(null)}
              >
                Cancelar
              </button>
              <button
                className={`boton-principal ${dialog.type === "delete" ? "boton-peligro" : ""}`}
                disabled={busy || sharesLoading}
                type="submit"
              >
                {busy
                  ? "Guardando…"
                  : dialog.type === "delete"
                    ? "Eliminar"
                    : dialog.type === "share"
                      ? "Compartir"
                      : "Guardar"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
