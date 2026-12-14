import { ApiClient } from './clientCore';

export { ApiError } from './clientCore';

const client = new ApiClient(import.meta.env.VITE_API_URL ?? '');

export function invalidateApiCache(): void {
  client.invalidateCache();
}

export function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  return client.request<T>(path, options);
}
