const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const isoDay = (d) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function weekRange(today) {
	const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
	const end = new Date(start);
	end.setDate(start.getDate() + 6);
	return { start: isoDay(start), end: isoDay(end) };
}

const dayName = (iso) => DAYS[new Date(`${iso}T12:00:00`).getDay()];

export function mealRows(entries) {
	return (entries ?? [])
		.map((e) => ({ date: e.date, name: (e.recipe?.name || e.title || '').trim() }))
		.filter((e) => e.name)
		.sort((a, b) => a.date.localeCompare(b.date))
		.map((e) => [dayName(e.date), e.name]);
}

export function shoppingRows(list) {
	return (list?.listItems ?? [])
		.filter((i) => !i.checked)
		.map((i) => {
			const amount = [i.quantity || '', i.unit?.name ?? ''].filter(Boolean).join(' ');
			return [String(amount), i.food?.name || i.note || ''];
		})
		.filter(([, name]) => name);
}
