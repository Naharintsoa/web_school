export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type CacheEntry = { etag: string; data: unknown; bytes: number };
type PendingRead = { generation: number; promise: Promise<unknown> };

const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 8;
const CACHEABLE_PATH = /^\/(students|grades|subjects|archive|class-teachers|bulletin-remarks)(?:\/|\?|$)/;

export class ApiClient {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly pendingReads = new Map<string, PendingRead>();
  private readonly writes = new Set<Promise<void>>();
  private readonly baseUrl: string;
  private cacheBytes = 0;
  private generation = 0;

  invalidateCache(): void {
    this.invalidate();
  }

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private invalidate(): void {
    this.generation += 1;
    this.cache.clear();
    this.cacheBytes = 0;
  }

  private store(path: string, entry: CacheEntry): void {
    if (entry.bytes > MAX_CACHE_BYTES) return;
    const previous = this.cache.get(path);
    if (previous) {
      this.cacheBytes -= previous.bytes;
      this.cache.delete(path);
    }
    while (this.cache.size >= MAX_CACHE_ENTRIES || this.cacheBytes + entry.bytes > MAX_CACHE_BYTES) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      const removed = this.cache.get(oldest);
      if (removed) this.cacheBytes -= removed.bytes;
      this.cache.delete(oldest);
    }
    this.cache.set(path, entry);
    this.cacheBytes += entry.bytes;
  }

  private async send(path: string, options: RequestInit, etag?: string): Promise<Response> {
    const headers = new Headers(options.headers);
    if (typeof window !== 'undefined') {
      let clientId = window.sessionStorage.getItem('sully-client-id');
      if (!clientId) {
        clientId = window.crypto.randomUUID
          ? window.crypto.randomUUID()
          : Array.from(window.crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join('');
        window.sessionStorage.setItem('sully-client-id', clientId);
      }
      headers.set('X-Client-Id', clientId);
    }
    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    if (etag) {
      headers.set('If-None-Match', etag);
      headers.set('Cache-Control', 'max-age=0');
    }

    try {
      return await fetch(`${this.baseUrl}/api${path}`, {
        ...options,
        credentials: 'include',
        headers,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      console.error('Erreur réseau API:', error);
      throw new Error('Connexion au serveur impossible. Vérifiez votre connexion et réessayez.');
    }
  }

  private async parse(response: Response): Promise<unknown> {
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) this.invalidate();
      const err = await response.json().catch(() => ({ message: response.statusText }));
      throw new ApiError(err.message || 'Erreur serveur', response.status);
    }
    if (response.status === 204) return undefined;
    return response.json();
  }

  private async read(path: string, options: RequestInit, generation: number): Promise<unknown> {
    const cached = this.cache.get(path);
    const response = await this.send(path, options, cached?.etag);
    if (response.status === 304 && cached) {
      if (this.generation === generation && this.cache.get(path) === cached) {
        this.cache.delete(path);
        this.cache.set(path, cached);
      }
      return cached.data;
    }

    const data = await this.parse(response);
    const etag = response.headers.get('ETag');
    const contentLength = response.headers.get('Content-Length');
    const bytes = contentLength === null ? NaN : Number(contentLength);
    if (this.generation === generation && etag && Number.isSafeInteger(bytes) && bytes >= 0) {
      this.store(path, { etag, data, bytes });
    }
    return data;
  }

  async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const method = (options.method ?? 'GET').toUpperCase();
    const cacheable = method === 'GET'
      && CACHEABLE_PATH.test(path)
      && Object.keys(options).every(key => key === 'method');

    if (cacheable) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        while (this.writes.size > 0) await Promise.all(this.writes);
        const generation = this.generation;
        let pending = this.pendingReads.get(path);
        if (!pending || pending.generation !== generation) {
          const promise = this.read(path, options, generation);
          pending = { generation, promise };
          this.pendingReads.set(path, pending);
          const release = () => {
            if (this.pendingReads.get(path)?.promise === promise) this.pendingReads.delete(path);
          };
          void promise.then(release, release);
        }
        const data = await pending.promise;
        if (this.generation === generation) return structuredClone(data) as T;
      }
      throw new Error('Les données ont changé pendant leur chargement. Réessayez.');
    }

    if (method === 'GET' || method === 'HEAD') {
      return this.parse(await this.send(path, options)) as Promise<T>;
    }

    this.invalidate();
    let finishWrite: () => void = () => {};
    const write = new Promise<void>(resolve => { finishWrite = resolve; });
    this.writes.add(write);
    try {
      return await this.parse(await this.send(path, options)) as T;
    } finally {
      this.invalidate();
      this.writes.delete(write);
      finishWrite();
    }
  }
}
