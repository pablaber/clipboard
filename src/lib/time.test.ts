import { describe, expect, it } from 'vitest';
import { durationText, expiresText, timeLeft, untilText } from './time';

const now = Date.UTC(2026, 0, 1, 12, 0, 0);
const MIN = 60_000;
const HOUR = 60 * MIN;
const at = (ms: number) => new Date(now + ms).toISOString();

describe('timeLeft', () => {
	it('shows minutes under an hour, rounding up', () => {
		expect(timeLeft(at(59 * MIN), now)).toBe('59 min');
		expect(timeLeft(at(59 * MIN - 1000), now)).toBe('59 min');
		expect(timeLeft(at(1000), now)).toBe('1 min');
	});

	it('shows whole hours from one hour up to a day', () => {
		expect(timeLeft(at(HOUR), now)).toBe('1 h');
		expect(timeLeft(at(23 * HOUR + 30 * MIN), now)).toBe('23 h');
		expect(timeLeft(at(24 * HOUR - MIN), now)).toBe('23 h');
	});

	it('shows days and leftover hours from one day up', () => {
		expect(timeLeft(at(24 * HOUR), now)).toBe('1 d');
		expect(timeLeft(at(25 * HOUR + 30 * MIN), now)).toBe('1 d 1 h');
		expect(timeLeft(at(7 * 24 * HOUR - MIN), now)).toBe('6 d 23 h');
		expect(timeLeft(at(7 * 24 * HOUR), now)).toBe('7 d');
	});

	it('says expired at or past the deadline', () => {
		expect(timeLeft(at(0), now)).toBe('expired');
		expect(timeLeft(at(-MIN), now)).toBe('expired');
	});

	it('treats invalid dates as expired', () => {
		expect(timeLeft('nope', now)).toBe('expired');
	});

	it('accepts numbers and Dates', () => {
		expect(timeLeft(now + 5 * MIN, now)).toBe('5 min');
		expect(timeLeft(new Date(now + 5 * MIN), now)).toBe('5 min');
	});
});

describe('expiresText', () => {
	it('phrases the result', () => {
		expect(expiresText(at(10 * MIN), now)).toBe('Expires in 10 min');
		expect(expiresText(at(-1), now)).toBe('Expired');
	});
});

describe('durationText', () => {
	it('names whole hours, with 24 as one day', () => {
		expect(durationText(HOUR)).toBe('1 hour');
		expect(durationText(6 * HOUR)).toBe('6 hours');
		expect(durationText(23 * HOUR)).toBe('23 hours');
		expect(durationText(24 * HOUR)).toBe('1 day');
	});

	it('names whole days past one day', () => {
		expect(durationText(2 * 24 * HOUR)).toBe('2 days');
		expect(durationText(7 * 24 * HOUR)).toBe('7 days');
	});
});

describe('untilText', () => {
	// Local-time dates, so the calendar-day check does not depend on the machine's time zone.
	const morning = new Date(2026, 9, 22, 9, 44);
	const time = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

	it('gives the time alone when it is later today', () => {
		const end = new Date(2026, 9, 22, 15, 44);
		expect(untilText(end, morning, 'en-US')).toBe(`until ${time(end)}`);
	});

	it('says tomorrow once it passes midnight', () => {
		const end = new Date(2026, 9, 23, 0, 44);
		expect(untilText(end, morning, 'en-US')).toBe(`until tomorrow ${time(end)}`);
		expect(untilText(morning.getTime() + 24 * HOUR, morning, 'en-US')).toBe(
			`until tomorrow ${time(morning)}`
		);
	});

	it('gives the weekday and date from two days out', () => {
		const when = (d: Date) =>
			d.toLocaleString('en-US', {
				weekday: 'short',
				month: 'short',
				day: 'numeric',
				hour: 'numeric',
				minute: '2-digit'
			});
		const in2 = new Date(2026, 9, 24, 9, 44);
		const in7 = new Date(2026, 9, 29, 9, 44);
		expect(untilText(in2, morning, 'en-US')).toBe(`until ${when(in2)}`);
		expect(untilText(in7, morning, 'en-US')).toBe(`until ${when(in7)}`);
		expect(when(in7)).toMatch(/Oct 29/);
	});

	it('counts calendar days, not 24 h spans, across a daylight saving change', () => {
		// Nov 1 2026 is the US fall-back date; one calendar day later is still "tomorrow" in any zone.
		const before = new Date(2026, 9, 31, 23, 30);
		const after = new Date(2026, 10, 1, 23, 30);
		expect(untilText(after, before, 'en-US')).toBe(`until tomorrow ${time(after)}`);
	});
});
