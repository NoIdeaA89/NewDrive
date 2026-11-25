import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { api } from '../services/api';
import type { DriveNode } from '../types/drive';

export interface Transfer {
  key: string; name: string; progress: number; id?: number;
  state: 'uploading' | 'queued' | 'done' | 'cancelled' | 'error';
  controller: AbortController; error?: string;
}
export function errorMessage(error: unknown) {
  return axios.isAxiosError(error) ? error.response?.data?.error || error.message : 'No se pudo completar la acción.';
}
export function useDrive() {
  const [nodes,setNodes] = useState<DriveNode[]>([]);
  const [navigation,setNavigation] = useState<{paths: DriveNode[][]; index: number}>({paths:[[]],index:0});
  const [shared,setShared] = useState(false);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(true);
  const [transfers,setTransfers] = useState<Transfer[]>([]);
  const path = navigation.paths[navigation.index] ?? [];
  const navigatePath = useCallback((nextPath: DriveNode[]) => {
    setNavigation(current => {
      const currentPath = current.paths[current.index] ?? [];
      if (currentPath.length === nextPath.length
        && currentPath.every((node,index) => node.id === nextPath[index]?.id)) return current;
      const paths = current.paths.slice(0,current.index + 1);
      paths.push(nextPath);
      return {paths,index:paths.length - 1};
    });
  },[]);
  const goBack = useCallback(() => {
    setNavigation(current => current.index > 0 ? {...current,index:current.index - 1} : current);
  },[]);
  const goForward = useCallback(() => {
    setNavigation(current => current.index < current.paths.length - 1
      ? {...current,index:current.index + 1}
      : current);
  },[]);
  const setSharedView = useCallback((value: boolean) => {
    setShared(value);
    setNavigation({paths:[[]],index:0});
  },[]);
  const current = path.at(-1);
  const parentId = current?.id ?? null;
  const requestVersion = useRef(0);
  const invalidateRequests = useCallback(() => { requestVersion.current++; },[]);
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const {data} = await api.get('/drive',{params:{parentId,shared:shared && !parentId}});
      if (version === requestVersion.current) setNodes(data.nodes);
    } catch (err) { if (version === requestVersion.current) setError(errorMessage(err)); }
    finally { if (version === requestVersion.current) setLoading(false); }
  },[parentId,shared]);
  useEffect(() => {
    const timer = window.setTimeout(() => { setLoading(true); setError(''); void refresh(); },0);
    const interval = window.setInterval(() => void refresh(),2500);
    return () => { clearTimeout(timer); clearInterval(interval); invalidateRequests(); };
  },[refresh,invalidateRequests]);
  const patchTransfer = (key: string,values: Partial<Transfer>) => setTransfers(old => old.map(t => t.key === key ? {...t,...values} : t));
  async function action(work: () => Promise<unknown>) {
    setError('');
    try { await work(); await refresh(); } catch (err) { setError(errorMessage(err)); }
  }
  async function upload(files: FileList | File[]) {
    if (current?.role === 'read' || (shared && !parentId)) return;
    await Promise.all(Array.from(files).map(async file => {
      const key = crypto.randomUUID();
      const controller = new AbortController();
      const transfer: Transfer = {key,name:file.name,progress:0,state:'uploading',controller};
      setTransfers(old => [...old,transfer]);
      let id: number | undefined;
      try {
        const {data} = await api.post('/drive',{name:file.name,parentId,type:'file'});
        id = data.node.id;
        patchTransfer(key,{id});
        if (controller.signal.aborted) {
          await api.delete(`/drive/${id}`); return;
        }
        const body = new FormData(); body.append('file',file);
        await api.put(`/drive/${id}/content`,body,{signal:controller.signal,onUploadProgress: e => {
          patchTransfer(key,{progress:Math.round((e.loaded / (e.total || file.size || 1)) * 100)});
        }});
        patchTransfer(key,{state:'queued',progress:100});
      } catch (err) {
        if (id) {
          try { await api.delete(`/drive/${id}`); }
          catch (cleanupError) {
            if (!axios.isAxiosError(cleanupError) || cleanupError.response?.status !== 404) setError(`No se pudo limpiar la carga de ${file.name}: ${errorMessage(cleanupError)}`);
          }
        }
        patchTransfer(key,{state:controller.signal.aborted ? 'cancelled' : 'error',error:errorMessage(err)});
      }
      void refresh();
    }));
  }
  async function cancel(t: Transfer) {
    t.controller.abort();
    if (t.id) await action(async () => { await api.delete(`/drive/${t.id}`); });
    patchTransfer(t.key,{state:'cancelled'});
  }
  // Consulta también cargas fuera de la carpeta visible.
  useEffect(() => {
    const timer = window.setInterval(() => {
      for (const t of transfers.filter(t => t.state === 'queued' && t.id)) {
        api.get(`/drive/${t.id}`).then(({data}) => {
          if (data.node.status === 'ready') patchTransfer(t.key,{state:'done'});
          if (data.node.status === 'error') patchTransfer(t.key,{state:'error',error:'No se pudo procesar el archivo.'});
        }).catch(err => {
          if (axios.isAxiosError(err) && err.response?.status === 404) patchTransfer(t.key,{state:'cancelled'});
        });
      }
    },2000);
    return () => clearInterval(timer);
  },[transfers]);
  return {
    nodes,path,navigatePath,goBack,goForward,
    canGoBack:navigation.index > 0,
    canGoForward:navigation.index < navigation.paths.length - 1,
    shared,setSharedView,error,setError,loading,transfers,upload,cancel,action,refresh,current,parentId,
  };
}
