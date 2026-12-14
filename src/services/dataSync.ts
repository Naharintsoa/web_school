import { io, type Socket } from 'socket.io-client';
import { useSyncExternalStore } from 'react';
import { invalidateApiCache } from './api/client';

export type SyncStatus = 'connecting' | 'connected' | 'disconnected';

interface DataSyncSnapshot {
  status: SyncStatus;
  refreshRequired: boolean;
}

interface DataChange {
  resource: string;
  changedAt: string;
}

const listeners = new Set<() => void>();
let socket: Socket | null = null;
let connectedBefore = false;
let snapshot: DataSyncSnapshot = { status: 'connecting', refreshRequired: false };

function publish(next: DataSyncSnapshot): void {
  snapshot = next;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDataSyncStatus(): DataSyncSnapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

export function connectDataSync(): void {
  if (socket?.connected || socket?.active) return;

  const clientId = window.sessionStorage.getItem('sully-client-id');
  const apiUrl = import.meta.env.VITE_API_URL;
  const endpoint = apiUrl ? new URL('/sync', apiUrl).toString() : '/sync';
  socket = io(endpoint, {
    path: '/socket.io',
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: clientId ? { clientId } : {},
  });

  socket.on('connect', () => {
    publish({
      status: 'connected',
      refreshRequired: snapshot.refreshRequired || connectedBefore,
    });
    if (connectedBefore) invalidateApiCache();
    connectedBefore = true;
  });
  socket.on('disconnect', () => {
    publish({ ...snapshot, status: 'disconnected' });
  });
  socket.on('connect_error', error => {
    console.error('Connexion de synchronisation impossible:', error.message);
    publish({ ...snapshot, status: 'disconnected' });
  });
  socket.on('data:changed', (change: DataChange) => {
    invalidateApiCache();
    publish({ ...snapshot, refreshRequired: true });
    window.dispatchEvent(new CustomEvent('app:data-changed', { detail: change }));
  });
}

export function disconnectDataSync(): void {
  socket?.disconnect();
  socket = null;
  connectedBefore = false;
  publish({ status: 'connecting', refreshRequired: false });
}

export function clearDataSyncNotice(): void {
  publish({ ...snapshot, refreshRequired: false });
}
