const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function weekRange(now, timeZone) {
	const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
	const start = new Date(`${today}T00:00:00Z`);
	start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
	const end = new Date(start);
	end.setUTCDate(start.getUTCDate() + 6);
	return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

const dayName = (iso) => DAYS[new Date(`${iso}T12:00:00`).getDay()];

export function mealRows(entries) {
	return (entries ?? [])
		.map((e) => ({ date: e.date, name: (e.recipe?.name || e.title || '').trim() }))
		.filter((e) => e.name)
		.sort((a, b) => a.date.localeCompare(b.date))
		.map((e) => [dayName(e.date), e.name]);
}

// Mealie sets quantity 1 on an item that is only a note, so that 1 is not something the user typed.
const isDefaultOnNote = (i) => i.quantity === 1 && !i.food && !i.unit;

export function shoppingRows(list) {
	return (list?.listItems ?? [])
		.filter((i) => !i.checked)
		.map((i) => {
			const quantity =
				i.quantity && !isDefaultOnNote(i)
					? String(Number(i.quantity.toFixed(2)) || i.quantity)
					: '';
			const amount = [quantity, i.unit?.name ?? ''].filter(Boolean).join(' ');
			return [amount, i.food?.name || i.note || ''];
		})
		.filter(([, name]) => name);
}
