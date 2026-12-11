import type { Payload } from '../api';

export function mountWall(root: HTMLElement, payload: Payload): { update: (payload: Payload) => void };
