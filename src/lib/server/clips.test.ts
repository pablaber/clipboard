import { afterEach, describe, expect, it, vi } from 'vitest';

// clips.ts imports the Supabase helper, which needs SvelteKit's virtual env module.
vi.mock('$env/dynamic/private', () => ({ env: {} }));

import {
	ANON_MAX_BYTES,
	ANON_TTL,
	TTL_CHOICES,
	USER_DEFAULT_TTL,
	USER_MAX_BYTES,
	USER_MAX_TTL,
	byteLength,
	generateCode,
	hashIp,
	resolveTtl,
	validateContent
} from './clips';

afterEach(() => vi.restoreAllMocks());

function mockRandom(...values: number[]) {
	const queue = [...values];
	return vi.spyOn(crypto, 'getRandomValues').mockImplementation(((arr: Uint32Array) => {
		arr[0] = queue.shift()!;
		return arr;
	}) as never);
}

describe('generateCode', () => {
	it('always returns 8 digits', () => {
		for (let i = 0; i < 500; i++) expect(generateCode()).toMatch(/^\d{8}$/);
	});

	it('keeps leading zeros', () => {
		mockRandom(0, 1234);
		expect(generateCode()).toBe('00000000');
		expect(generateCode()).toBe('00001234');
	});

	it('rejects values in the biased tail', () => {
		// 4_200_000_000 is the first rejected value (42 * 1e8); next draw is accepted.
		const spy = mockRandom(4_200_000_000, 4_294_967_295, 4_199_999_999);
		expect(generateCode()).toBe('99999999');
		expect(spy).toHaveBeenCalledTimes(3);
	});
});

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('TTL_CHOICES', () => {
	it('goes hour by hour from 1h to 1d, then day by day to 7d', () => {
		expect(TTL_CHOICES[0]).toBe(ANON_TTL);
		expect(TTL_CHOICES.slice(0, 24)).toEqual(Array.from({ length: 24 }, (_, i) => (i + 1) * HOUR));
		expect(TTL_CHOICES.slice(24)).toEqual([2, 3, 4, 5, 6, 7].map((d) => d * DAY));
		expect(TTL_CHOICES.at(-1)).toBe(USER_MAX_TTL);
		expect(USER_MAX_TTL).toBe(7 * DAY);
	});

	it('includes the 1d default', () => {
		expect(USER_DEFAULT_TTL).toBe(DAY);
		expect(TTL_CHOICES).toContain(USER_DEFAULT_TTL);
	});
});

describe('resolveTtl', () => {
	const user = { id: 'u1' };
	const last = TTL_CHOICES.length - 1;

	it('gives anonymous clips 1h whatever is requested', () => {
		expect(resolveTtl(null)).toBe(ANON_TTL);
		expect(resolveTtl(null, last)).toBe(ANON_TTL);
	});

	it('defaults logged-in users to 1d', () => {
		expect(resolveTtl(user)).toBe(USER_DEFAULT_TTL);
		expect(resolveTtl(user, NaN)).toBe(USER_DEFAULT_TTL);
	});

	it('maps a slider position to its lifetime', () => {
		expect(resolveTtl(user, 0)).toBe(HOUR);
		expect(resolveTtl(user, 5)).toBe(6 * HOUR);
		expect(resolveTtl(user, 23)).toBe(DAY);
		expect(resolveTtl(user, 24)).toBe(2 * DAY);
		expect(resolveTtl(user, last)).toBe(7 * DAY);
	});

	it('rounds fractional positions down', () => {
		expect(resolveTtl(user, 23.9)).toBe(DAY);
	});

	it('clamps positions outside the list', () => {
		expect(resolveTtl(user, -5)).toBe(HOUR);
		expect(resolveTtl(user, last + 1)).toBe(USER_MAX_TTL);
		expect(resolveTtl(user, DAY)).toBe(USER_MAX_TTL); // an old form posting milliseconds
	});
});

describe('content validation', () => {
	it('counts UTF-8 bytes, not characters', () => {
		expect(byteLength('abc')).toBe(3);
		expect(byteLength('é')).toBe(2);
		expect(byteLength('€')).toBe(3);
		expect(byteLength('😀')).toBe(4);
	});

	it('rejects empty content', () => {
		expect(validateContent('', false)).not.toBeNull();
		expect(validateContent('', true)).not.toBeNull();
	});

	it('anonymous: accepts exactly ANON_MAX_BYTES and rejects one more', () => {
		expect(validateContent('a'.repeat(ANON_MAX_BYTES), false)).toBeNull();
		expect(validateContent('a'.repeat(ANON_MAX_BYTES + 1), false)).not.toBeNull();
	});

	it('logged in: accepts exactly USER_MAX_BYTES and rejects one more', () => {
		expect(validateContent('a'.repeat(USER_MAX_BYTES), true)).toBeNull();
		expect(validateContent('a'.repeat(USER_MAX_BYTES + 1), true)).toBe(
			'Clip is too large (max 1 MB)'
		);
	});

	it('anonymous: tells the user to log in when logging in would allow the clip', () => {
		expect(validateContent('a'.repeat(ANON_MAX_BYTES + 1), false)).toBe(
			'Clip is too large (max 100 KB). Log in to save up to 1 MB.'
		);
		expect(validateContent('a'.repeat(USER_MAX_BYTES), false)).toMatch(/Log in/);
	});

	it('anonymous: over the logged-in limit too, states both limits', () => {
		expect(validateContent('a'.repeat(USER_MAX_BYTES + 1), false)).toBe(
			'Clip is too large (max 100 KB, or 1 MB when logged in)'
		);
	});

	it('rejects multi-byte text that is under the limit in characters but over in bytes', () => {
		const chars = ANON_MAX_BYTES / 2 + 1; // 2 bytes each => ANON_MAX_BYTES + 2 bytes
		expect(chars).toBeLessThan(ANON_MAX_BYTES);
		expect(validateContent('é'.repeat(chars), false)).not.toBeNull();
		expect(validateContent('é'.repeat(ANON_MAX_BYTES / 2), false)).toBeNull();
	});
});

describe('hashIp', () => {
	it('returns a stable hex SHA-256 that does not contain the IP', async () => {
		const hash = await hashIp('203.0.113.7');
		expect(hash).toMatch(/^[0-9a-f]{64}$/);
		expect(hash).toBe(await hashIp('203.0.113.7'));
		expect(hash).not.toBe(await hashIp('203.0.113.8'));
	});
});
