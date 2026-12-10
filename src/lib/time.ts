/** Short "time left" text: "59 min", "23 h", "6 d 23 h", "7 d", "expired". */
export function timeLeft(expiresAt: string | number | Date, now: number = Date.now()): string {
	const ms = new Date(expiresAt).getTime() - now;
	if (!(ms > 0)) return 'expired';
	const minutes = Math.ceil(ms / 60_000);
	if (minutes < 60) return `${minutes} min`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours} h`;
	const days = Math.floor(hours / 24);
	return hours % 24 === 0 ? `${days} d` : `${days} d ${hours % 24} h`;
}

/** "Expires in 59 min" or "Expired". */
export function expiresText(expiresAt: string | number | Date, now: number = Date.now()): string {
	const left = timeLeft(expiresAt, now);
	return left === 'expired' ? 'Expired' : `Expires in ${left}`;
}

/** A lifetime in whole hours or days: "1 hour", "6 hours", "1 day", "7 days". */
export function durationText(ms: number): string {
	const hours = Math.round(ms / 3_600_000);
	if (hours >= 24 && hours % 24 === 0) {
		const days = hours / 24;
		return days === 1 ? '1 day' : `${days} days`;
	}
	return hours === 1 ? '1 hour' : `${hours} hours`;
}

/**
 * "until 3:44 PM", "until tomorrow 3:44 PM", or "until Wed, Dec 17, 3:44 PM" further out (with the
 * date, since 7 days from now is the same weekday). Local time.
 */
export function untilText(
	at: number | Date,
	now: number | Date = Date.now(),
	locale?: string
): string {
	const end = new Date(at);
	const days = calendarDaysBetween(new Date(now), end);
	if (days > 1) {
		const when = end.toLocaleString(locale, {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
		return `until ${when}`;
	}
	const time = end.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
	return days === 0 ? `until ${time}` : `until tomorrow ${time}`;
}

/** Local calendar days from a to b; rounded so a daylight saving change doesn't shift the count. */
function calendarDaysBetween(a: Date, b: Date): number {
	const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	return Math.round((midnight(b) - midnight(a)) / 86_400_000);
}
