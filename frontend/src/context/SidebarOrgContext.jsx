import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../utils/api';

const SidebarOrgContext = createContext();

export const useSidebarOrg = () => {
  const ctx = useContext(SidebarOrgContext);
  if (!ctx) throw new Error('useSidebarOrg must be used within SidebarOrgProvider');
  return ctx;
};

export const SidebarOrgProvider = ({ children }) => {
  const [folders, setFolders] = useState([]);
  const [folderItems, setFolderItems] = useState([]);
  const [pinned, setPinned] = useState([]);
  const [recents, setRecents] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const refetch = useCallback(async () => {
    try {
      const res = await api.get('/sidebar/state');
      const { folders, folderItems, pinned, recents } = res.data.data;
      setFolders(folders || []);
      setFolderItems(folderItems || []);
      setPinned(pinned || []);
      setRecents(recents || []);
    } catch (e) { console.error(e); }
    finally { setLoaded(true); }
  }, []);

  useEffect(() => { refetch(); }, [refetch]);

  // ─── Folders ────────────────────────────────────────────────────────────
  const createFolder = useCallback(async (name, parentFolderId = null, icon = '📁', kind = 'custom') => {
    const res = await api.post('/sidebar/folders', { name, parent_folder_id: parentFolderId, icon, kind });
    const folder = res.data.data;
    setFolders(prev => [...prev, folder]);
    return folder;
  }, []);

  const renameFolder = useCallback(async (id, name) => {
    await api.patch(`/sidebar/folders/${id}`, { name });
    setFolders(prev => prev.map(f => f.id === id ? { ...f, name } : f));
  }, []);

  const setFolderIcon = useCallback(async (id, icon) => {
    await api.patch(`/sidebar/folders/${id}`, { icon });
    setFolders(prev => prev.map(f => f.id === id ? { ...f, icon } : f));
  }, []);

  const moveFolder = useCallback(async (id, newParentFolderId) => {
    await api.patch(`/sidebar/folders/${id}`, { parent_folder_id: newParentFolderId });
    setFolders(prev => prev.map(f => f.id === id ? { ...f, parent_folder_id: newParentFolderId } : f));
  }, []);

  const deleteFolder = useCallback(async (id) => {
    await api.delete(`/sidebar/folders/${id}`);
    // Remove this folder and anything nested under it (cascade happens server-side too)
    setFolders(prev => {
      const toRemove = new Set([id]);
      let changed = true;
      while (changed) {
        changed = false;
        prev.forEach(f => {
          if (f.parent_folder_id && toRemove.has(f.parent_folder_id) && !toRemove.has(f.id)) {
            toRemove.add(f.id);
            changed = true;
          }
        });
      }
      return prev.filter(f => !toRemove.has(f.id));
    });
    setFolderItems(prev => prev.filter(fi => fi.folder_id !== id));
  }, []);

  // ─── Folder item assignment ────────────────────────────────────────────
  const addToFolder = useCallback(async (folderId, pageId, pageMeta) => {
    await api.post(`/sidebar/folders/${folderId}/items`, { page_id: pageId });
    setFolderItems(prev => {
      if (prev.some(fi => fi.folder_id === folderId && fi.page_id === pageId)) return prev;
      return [...prev, {
        id: crypto.randomUUID(), folder_id: folderId, page_id: pageId,
        title: pageMeta?.title, page_icon: pageMeta?.icon, type: pageMeta?.type, position: prev.length,
      }];
    });
  }, []);

  const removeFromFolder = useCallback(async (folderId, pageId) => {
    await api.delete(`/sidebar/folders/${folderId}/items/${pageId}`);
    setFolderItems(prev => prev.filter(fi => !(fi.folder_id === folderId && fi.page_id === pageId)));
  }, []);

  // ─── Pinning ────────────────────────────────────────────────────────────
  const togglePin = useCallback(async (pageId, pageMeta, shouldPin) => {
    await api.put(`/sidebar/pinned/${pageId}`, { pinned: shouldPin });
    if (shouldPin) {
      setPinned(prev => {
        if (prev.some(p => p.page_id === pageId)) return prev;
        return [...prev, { page_id: pageId, title: pageMeta?.title, icon: pageMeta?.icon, type: pageMeta?.type, pinned_position: prev.length }];
      });
    } else {
      setPinned(prev => prev.filter(p => p.page_id !== pageId));
    }
  }, []);

  const isPinned = useCallback((pageId) => pinned.some(p => p.page_id === pageId), [pinned]);

  // ─── Recents ────────────────────────────────────────────────────────────
  const recordVisit = useCallback(async (pageId, pageMeta) => {
    try {
      await api.post(`/sidebar/visit/${pageId}`);
      setRecents(prev => {
        const filtered = prev.filter(r => r.page_id !== pageId);
        return [{ page_id: pageId, title: pageMeta?.title, icon: pageMeta?.icon, type: pageMeta?.type, last_visited_at: new Date().toISOString() }, ...filtered].slice(0, 15);
      });
    } catch (e) { /* non-critical, ignore */ }
  }, []);

  // Sync a page's title/icon across pinned/recents/folderItems when it changes elsewhere
  const syncPageMeta = useCallback((pageId, updates) => {
    setPinned(prev => prev.map(p => p.page_id === pageId ? { ...p, ...updates } : p));
    setRecents(prev => prev.map(r => r.page_id === pageId ? { ...r, ...updates } : r));
    setFolderItems(prev => prev.map(fi => fi.page_id === pageId ? { ...fi, title: updates.title ?? fi.title, page_icon: updates.icon ?? fi.page_icon } : fi));
  }, []);

  return (
    <SidebarOrgContext.Provider value={{
      folders, folderItems, pinned, recents, loaded,
      refetch, createFolder, renameFolder, setFolderIcon, moveFolder, deleteFolder,
      addToFolder, removeFromFolder, togglePin, isPinned, recordVisit, syncPageMeta,
    }}>
      {children}
    </SidebarOrgContext.Provider>
  );
};
