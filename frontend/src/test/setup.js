import '@testing-library/jest-dom/vitest';
import {cleanup} from '@testing-library/react';
import {afterEach, beforeEach, vi} from 'vitest';
import {resetMockMatching} from '../data/mockMatching';

class TestStorage {
  #items = new Map();

  get length() {
    return this.#items.size;
  }

  clear() {
    this.#items.clear();
  }

  getItem(key) {
    return this.#items.get(String(key)) ?? null;
  }

  key(index) {
    return [...this.#items.keys()][index] ?? null;
  }

  removeItem(key) {
    this.#items.delete(String(key));
  }

  setItem(key, value) {
    this.#items.set(String(key), String(value));
  }
}

const testStorage = new TestStorage();
Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: testStorage});
Object.defineProperty(window, 'localStorage', {configurable: true, value: testStorage});

vi.mock('../services/api', () => ({
  USE_MOCK: true,
  API_BASE_URL: '/api',
  studyApi: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    sessions: vi.fn(),
    createSession: vi.fn(),
    applicants: vi.fn()
  },
  matchingApi: {
    run: vi.fn(),
    results: vi.fn(),
    compare: vi.fn(),
    history: vi.fn(),
    allocations: vi.fn(),
    confirm: vi.fn(),
    reject: vi.fn(),
    withdraw: vi.fn()
  }
}));

beforeEach(() => {
  localStorage.clear();
  resetMockMatching();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.className = '';
  document.documentElement.style.fontSize = '';
});
