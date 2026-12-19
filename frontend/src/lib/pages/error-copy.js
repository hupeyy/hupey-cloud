const COPY = {
	404: {
		title: 'Nothing here',
		body: 'That page does not exist, or it moved. Check the link or go back home.',
		shadow: 'bad'
	},
	403: {
		title: 'Admins only',
		body: 'This page is for hupey.cloud admins. Ask Alex if you need access.',
		shadow: 'warn'
	}
};

const BROKE = {
	title: 'Something broke',
	body: 'The page hit an error on our side. Try again in a minute, or go back home.',
	shadow: 'violet'
};

export function errorCopy(status = 500) {
	return { code: String(status), ...(COPY[status] ?? BROKE) };
}
