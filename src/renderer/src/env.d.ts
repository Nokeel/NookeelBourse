/// <reference types="vite/client" />
import type { BelgeFolioApi } from '../../preload/index';

declare global {
  interface Window {
    api: BelgeFolioApi;
  }
}
