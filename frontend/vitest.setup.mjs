import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Older component suites use the Jest spelling for mock and timer helpers.
globalThis.jest = vi;
