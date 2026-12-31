import { describe, expect, it } from 'vitest';
import { arrivalText, classifyReferrer, firstRoute } from '../../src/lib/arrival';

const HOST = 'https://www.example.com';

describe('how people arrive at an offer page', () => {
  it('counts only the offerings page as the main page', () => {
    expect(classifyReferrer(`${HOST}/offerings`, HOST, null)).toBe('home_card');
    expect(classifyReferrer(`${HOST}/offerings/?tab=past`, HOST, null)).toBe('home_card');
    expect(classifyReferrer(`${HOST}/auth/confirm`, HOST, null)).toBe('internal');
    expect(classifyReferrer(`${HOST}/welcome?next=%2Fofferings%2Fx`, HOST, null)).toBe('internal');
    expect(classifyReferrer('https://mail.example.org/offerings', HOST, null)).toBe('external');
    expect(classifyReferrer('', HOST, null)).toBe('direct');
    expect(classifyReferrer('', HOST, 'email')).toBe('email');
  });

  it('words the routes, marking the first only when there were two', () => {
    const r = { source: 'members site', views: 4, fromMain: 3, fromDirect: 1, firstFrom: 'direct' };
    expect(arrivalText(r)).toBe('Main page 3 · Direct link 1 (first)');
    expect(arrivalText({ ...r, views: 5, fromDirect: 0, firstFrom: 'main' })).toBe('Main page 3 · Not recorded 2');
    expect(arrivalText({ ...r, source: 'share page' })).toBe('Share page');
    expect(firstRoute({ ...r, fromMain: 0, fromDirect: 0, firstFrom: '' })).toBe('Not recorded');
    expect(firstRoute(r)).toBe('Direct link');
  });
});
