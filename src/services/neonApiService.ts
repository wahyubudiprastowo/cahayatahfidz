export interface NeonApiOptions {
  getToken: () => Promise<string | null>;
}

export class NeonApiService {
  constructor(private readonly options: NeonApiOptions) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.options.getToken();
    if (!token) throw new Error('Sesi Clerk tidak tersedia');
    const response = await fetch(path, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `API error ${response.status}`);
    return payload as T;
  }

  getChildren() {
    return this.request<{ children: unknown[] }>('/api/children');
  }

  createChild(input: { name: string; birthYear?: number; learningLevel?: string }) {
    return this.request<{ child: unknown }>('/api/children', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateChild(childId: string, input: Record<string, unknown>) {
    return this.request<{ child: unknown }>(`/api/children/${encodeURIComponent(childId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  }

  getProgress(childId: string) {
    return this.request<{ progress: unknown[] }>(`/api/progress?childId=${encodeURIComponent(childId)}`);
  }

  saveProgress(input: { childId: string; featureKey: string; resourceKey: string; progress: unknown }) {
    return this.request<{ progress: unknown }>('/api/progress', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }
}
