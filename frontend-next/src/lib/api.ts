// API-клиент для PadelRussia
// Сервер (SSR): BACKEND_URL (runtime) — http://backend:3001 в Docker
// Клиент: NEXT_PUBLIC_API_URL (inlined при сборке) = '/api' → nginx проксирует /api/* на backend:3001
const isServer = typeof window === 'undefined';
const API_BASE_URL = isServer
  ? (process.env.BACKEND_URL || 'http://backend:3001')
  : (process.env.NEXT_PUBLIC_API_URL || '/api');

export interface Court {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  rating: number;
  reviewCount: number;
  likes: number;
  courtsCount: number;
  type: "indoor" | "outdoor" | "mixed";
  image?: string;
  amenities: string[] | null;
  phone?: string;
  workingHours?: string;
  description?: string;
  prices: { time: string; weekday: number; weekend: number }[] | null;
  reviews: Review[];
  coordinates: { lat: number; lng: number } | null;
  tags: string[] | null;
  /** Первоисточник данных о клубе — используется в sameAs разметки. */
  sourceUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { reviews: number };
}

export interface Review {
  id: string;
  courtId: string;
  userId?: string;
  authorName?: string;
  rating: number;
  text: string;
  date: string;
  likes: number;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    name: string;
    avatar: string;
  };
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  image?: string;
  category: string;
  readTime: number;
  author: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Статья без content — формат GET /articles?fields=list (листинги и карточки). */
export type ArticleListItem = Omit<Article, "content">;

/** Агрегат по городу из GET /cities (backend/src/modules/cities). */
export interface CitySummary {
  city: string;
  slug: string;
  count: number;
  minPrice: number | null;
  maxPrice: number | null;
  types: string[];
  updatedAt: string;
  /** false — в городе 1 клуб, страницу закрываем от индексации (тонкий контент). */
  indexable: boolean;
}

/** Статусы, при которых сбой временный и запрос имеет смысл повторить. */
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

/** Пауза перед повтором (мс): попытка №1 ждёт 200 мс, №2 — 400 мс. */
const RETRY_DELAY_MS = 200;

/** Всего попыток для серверных GET-запросов (1 запрос + 2 повтора). */
const SERVER_ATTEMPTS = 3;

/**
 * Ошибка HTTP-запроса к бэкенду. Статус нужен вызывающему коду, чтобы
 * отличить «такой страницы нет» (404 → notFound) от «сервис прилёг»
 * (429/5xx → 500: краулер вернётся позже, страница не выпадет из индекса).
 */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** true — бэкенд ответил 404 (ресурса действительно нет). */
export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ApiClient {
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  /**
   * Запрос с повтором временных ошибок.
   * Повторяем только безопасные GET и только на сервере: у клиента лишняя
   * задержка заметна пользователю, а SSR-запрос при 429/502 иначе превращается
   * в ложную 404 на странице.
   */
  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const method = (options.method ?? "GET").toUpperCase();
    const attempts = isServer && method === "GET" ? SERVER_ATTEMPTS : 1;

    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.requestOnce<T>(endpoint, options);
      } catch (error) {
        const retryable =
          error instanceof ApiError ? RETRYABLE_STATUSES.has(error.status) : isServer;

        if (!retryable || attempt >= attempts) throw error;
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  private async requestOnce<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseURL}${endpoint}`;
    const config: RequestInit = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    };

    // Add auth token if available (только на клиенте)
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('authToken');
      if (token) {
        config.headers = {
          ...config.headers,
          Authorization: `Bearer ${token}`,
        };
      }
    }

    const response = await fetch(url, { ...config, cache: 'no-store' });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Network error' }));
      throw new ApiError(response.status, error.message || `HTTP ${response.status}`);
    }

    // Handle empty responses (204 No Content)
    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      return undefined as T;
    }

    return response.json();
  }

  // Courts API
  async getCourts(params?: {
    city?: string;
    type?: string;
    sort?: string;
    search?: string;
  }): Promise<Court[]> {
    const searchParams = new URLSearchParams();
    if (params?.city) searchParams.set('city', params.city);
    if (params?.type) searchParams.set('type', params.type);
    if (params?.sort) searchParams.set('sort', params.sort);
    if (params?.search) searchParams.set('search', params.search);

    const query = searchParams.toString();
    return this.request<Court[]>(`/courts${query ? `?${query}` : ''}`);
  }

  async getCourt(slug: string): Promise<Court> {
    return this.request<Court>(`/courts/${slug}`);
  }

  /**
   * Актуальный слаг по устаревшей ссылке (при переезде БД слаги клубов стали
   * длиннее: buenos-padel → buenos-padel-тверь). null — совпадения нет или оно
   * неоднозначное: страница честно останется 404.
   */
  async findCourtSlugRedirect(slug: string): Promise<string | null> {
    try {
      const data = await this.request<{ slug: string }>(
        `/courts/${encodeURIComponent(slug)}/redirect`
      );
      return data?.slug ?? null;
    } catch {
      return null;
    }
  }

  /** Агрегаты по городам — для посадочных страниц /padel-korty и sitemap. */
  async getCities(): Promise<CitySummary[]> {
    return this.request<CitySummary[]>('/cities');
  }

  async createCourt(data: Omit<Court, "id" | "createdAt" | "updatedAt" | "reviews">): Promise<Court> {
    return this.request<Court>("/courts", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateCourt(id: string, data: Partial<Court>): Promise<Court> {
    return this.request<Court>(`/courts/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteCourt(id: string): Promise<void> {
    return this.request<void>(`/courts/${id}`, {
      method: "DELETE",
    });
  }

  async getCourtReviews(courtId: string): Promise<Review[]> {
    return this.request<Review[]>(`/courts/${courtId}/reviews`);
  }

  // Reviews API
  async createReview(data: {
    courtId: string;
    userId?: string;
    authorName?: string;
    rating: number;
    text: string;
  }): Promise<Review> {
    return this.request<Review>('/reviews', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Articles API
  async getArticles(params?: {
    category?: string;
    limit?: number;
    offset?: number;
  }): Promise<Article[]> {
    const searchParams = new URLSearchParams();
    if (params?.category) searchParams.set('category', params.category);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    if (params?.offset) searchParams.set('offset', params.offset.toString());

    const query = searchParams.toString();
    return this.request<Article[]>(`/articles${query ? `?${query}` : ''}`);
  }

  /** Список статей без content — для листингов и карточек. */
  async getArticleList(params?: {
    category?: string;
    limit?: number;
    offset?: number;
  }): Promise<ArticleListItem[]> {
    const searchParams = new URLSearchParams({ fields: 'list' });
    if (params?.category) searchParams.set('category', params.category);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    if (params?.offset) searchParams.set('offset', params.offset.toString());

    return this.request<ArticleListItem[]>(`/articles?${searchParams.toString()}`);
  }

  async getArticle(slug: string): Promise<Article> {
    return this.request<Article>(`/articles/${slug}`);
  }

  async createArticle(data: Omit<Article, "id" | "createdAt" | "updatedAt">): Promise<Article> {
    return this.request<Article>("/articles", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateArticle(id: string, data: Partial<Article>): Promise<Article> {
    return this.request<Article>(`/articles/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteArticle(id: string): Promise<void> {
    return this.request<void>(`/articles/${id}`, {
      method: "DELETE",
    });
  }

  // Upload API
  async uploadImage(file: File): Promise<{ imageUrl: string }> {
    const formData = new FormData();
    formData.append('image', file);

    const response = await fetch(`${this.baseURL}/upload/image`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Upload failed' }));
      throw new ApiError(response.status, error.message || `HTTP ${response.status}`);
    }

    return response.json();
  }

  // Health check
  async healthCheck(): Promise<{ status: string }> {
    return this.request('/health');
  }
}

export const api = new ApiClient(API_BASE_URL);
