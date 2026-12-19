<script>
	import ModelViewer from '$lib/components/ModelViewer.svelte';

	let { data } = $props();

	const links = [
		{ label: 'GitHub', href: 'https://github.com/hupeyy' },
		{ label: 'LinkedIn', href: 'https://linkedin.com/in/alex-huper' },
		{ label: 'Email', href: 'mailto:alexanderhuper@gmail.com' }
	];

	// Copied from the LinkedIn profile (linkedin.com/in/alex-huper), in its order
	const experience = [
		{
			role: 'Software Engineer',
			org: 'RipplePoint',
			place: 'Orlando, FL',
			dates: 'Oct 2026 – Present',
			points: []
		},
		{
			role: 'Software Engineer Intern',
			org: 'RipplePoint',
			place: 'Orlando, FL',
			dates: 'Jul 2026 – Oct 2026',
			points: []
		},
		{
			role: 'AI Data Annotator',
			org: 'Handshake',
			dates: 'Dec 2025 – Present',
			points: []
		},
		{
			role: 'Software Engineer',
			org: 'Every Flavor Robotics',
			dates: 'Apr 2025 – Sep 2025',
			points: [
				'Contributed to CaterLynx v1.1 development, building customer-facing features for a catering management platform.',
				'Reduced manual drafting effort by 80% by creating an email template rich text editor for customer communications.',
				'Implemented dynamic templating with database integration, enabling personalized variables for customer content.',
				'Engineered a Driver Management Suite with an availability calendar, boosting scheduling efficiency by 60%.'
			]
		},
		{
			role: 'Academic Programs Coordinator',
			org: 'ColorStack UFlorida',
			place: 'Gainesville, FL',
			dates: 'Mar 2024 – Apr 2025',
			points: []
		},
		{
			role: 'Software Engineer Intern',
			org: 'Every Flavor Robotics',
			place: 'Denver, CO',
			dates: 'May 2024 – Aug 2024',
			points: [
				'Built Dalia, an AI cooking assistant (Python, TogetherAI, Edamam) for personalized recipes and meal planning.',
				'Trained Dalia using few-shot learning and context pruning, achieving 36% memory reduction and 1.8s queries.',
				'Modernized Gourmet For Good’s CaterMatrix to Astro and HTMX, introducing custom dashboards and staff updates.',
				'Conducted customer interviews to optimize user experience and streamlined internal workflows by 40%.'
			]
		}
	];

	const education = [
		{
			degree: 'B.S. Computer Science',
			school: 'University of Florida',
			dates: 'Aug 2021 – Dec 2024'
		}
	];

	const skills = [
		{
			group: 'Languages',
			items: [
				'JavaScript',
				'TypeScript',
				'Python',
				'C++',
				'C#',
				'Go',
				'Java',
				'MATLAB',
				'SQL',
				'HTML/CSS'
			]
		},
		{
			group: 'Frameworks',
			items: [
				'Svelte',
				'React',
				'Astro',
				'Next.js',
				'Three.js',
				'Node.js',
				'Tailwind CSS',
				'shadcn/ui',
				'Alpine.js',
				'htmx'
			]
		},
		{
			group: 'Tools',
			items: [
				'Docker',
				'PostgreSQL',
				'MySQL',
				'MariaDB',
				'MongoDB',
				'Firebase',
				'AWS',
				'Selenium',
				'Git',
				'Linux',
				'Figma'
			]
		}
	];

	// ---- Contribution calendar ----
	const weeks = $derived(data.calendar?.weeks ?? []);
	// The first week usually starts mid-week, so its Sunday slot is empty
	const firstDays = $derived(weeks.map((week) => new Date(week.find(Boolean).date + 'T00:00')));
	const months = $derived(
		firstDays.map((day, i) =>
			(!i || day.getMonth() !== firstDays[i - 1].getMonth()) && i < weeks.length - 2
				? day.toLocaleString('en', { month: 'short' })
				: ''
		)
	);
	const busiest = $derived(
		weeks
			.flat()
			.filter(Boolean)
			.reduce((a, d) => (d.count > a.count ? d : a), { count: 0 })
	);

	// Hovering a day lights up its neighbours, fading with distance like spreading ink
	let hovered = $state(null); // { day, w, d }
	const ink = (w, d) => {
		if (!hovered) return { amount: 0, delay: 0 };
		const dist = Math.hypot(w - hovered.w, d - hovered.d);
		return { amount: Math.max(0, 1 - dist / 3.5), delay: dist * 45 };
	};
	const longDate = (d) =>
		new Date(d + 'T00:00').toLocaleDateString('en', {
			month: 'long',
			day: 'numeric',
			year: 'numeric'
		});
	const dayLabel = (d) =>
		`${d.count || 'No'} contribution${d.count === 1 ? '' : 's'} on ${longDate(d.date)}`;
	const busiestLabel = $derived(busiest.date ? dayLabel(busiest) : 'none yet');

	// Start the calendar scrolled to the most recent weeks on narrow screens
	let scroller = $state();
	$effect(() => {
		if (scroller) scroller.scrollLeft = scroller.scrollWidth;
	});

	const updated = (iso) =>
		new Date(iso).toLocaleDateString('en', { month: 'short', year: 'numeric' });
</script>

<svelte:head>
	<title>Alex Huper</title>
</svelte:head>

<section class="band">
	<div class="hero-in">
		<div class="intro">
			<p class="eyebrow ok">Software engineer · Orlando, FL</p>
			<h1 class="name">Alex Huper</h1>
			<p class="pitch">
				Builds full-stack products at RipplePoint. Runs this cloud on a Raspberry Pi for fun.
			</p>
			<nav class="links" aria-label="Profiles">
				{#each links as l}
					<a
						class="lk"
						href={l.href}
						target={l.href.startsWith('http') ? '_blank' : undefined}
						rel="noopener"
					>
						{l.label}
					</a>
				{/each}
			</nav>
		</div>
		<div class="avatar">
			<ModelViewer
				modelURL="/models/hupey-avatar.gltf"
				previewImage="/images/previews/hupey-avatar.png"
				scale={2}
				position={[0, -2, 0]}
				rotator
				alt="Alex's 3D avatar"
			/>
		</div>
	</div>
</section>

<div class="wrap page">
	<section aria-labelledby="contrib-heading">
		<h2 id="contrib-heading" class="h2 marked">GitHub activity</h2>
		<div class="box">
			{#if weeks.length}
				<div class="calendar-scroll" bind:this={scroller}>
					<div
						class="calendar"
						style="--weeks: {weeks.length}"
						role="img"
						aria-label="GitHub contribution calendar. Busiest day: {busiestLabel}."
						onpointerleave={() => (hovered = null)}
					>
						{#each months as m, i}
							<span class="month" style="grid-column: {i + 2}">{m}</span>
						{/each}
						<span class="weekday" style="grid-row: 3">Mon</span>
						<span class="weekday" style="grid-row: 5">Wed</span>
						<span class="weekday" style="grid-row: 7">Fri</span>
						{#each weeks as week, w}
							{#each week as day, d}
								{#if day}
									{@const spread = ink(w, d)}
									<span
										class="cell"
										data-level={day.level}
										style="grid-column: {w + 2}; grid-row: {d +
											2}; --ink: {spread.amount}; --ink-delay: {spread.delay}ms"
										title={dayLabel(day)}
										onpointerenter={() => (hovered = { day, w, d })}
									></span>
								{/if}
							{/each}
						{/each}
					</div>
				</div>
				{#if data.calendar?.total != null}
					<p class="cal-note">
						{data.calendar.total.toLocaleString()} contributions in the last year
					</p>
				{/if}
				<p class="cal-note" aria-live="polite">
					{hovered ? dayLabel(hovered.day) : `Busiest day: ${busiestLabel}`}
				</p>
			{:else}
				<p class="cal-note">
					GitHub didn't send the calendar just now. It's on
					<a href="https://github.com/hupeyy">github.com/hupeyy</a>.
				</p>
			{/if}
		</div>
	</section>

	<section aria-labelledby="repos-heading">
		<h2 id="repos-heading" class="h2 marked">Pinned repositories</h2>
		{#if data.repos?.length}
			<ul class="repos">
				{#each data.repos as r}
					<li>
						<a href={r.url} target="_blank" rel="noopener" class="repo">
							<span class="repo-name">{r.name}</span>
							{#if r.description}<span class="repo-desc">{r.description}</span>{/if}
							<span class="repo-meta">
								{#if r.language}<span>{r.language}</span>{/if}
								{#if r.stars}<span>{r.stars} star{r.stars === 1 ? '' : 's'}</span>{/if}
								<span>Updated {updated(r.pushedAt)}</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted">
				Couldn't load repositories from GitHub. See them on
				<a href="https://github.com/hupeyy?tab=repositories">github.com/hupeyy</a>.
			</p>
		{/if}
	</section>

	<section aria-labelledby="exp-heading">
		<h2 id="exp-heading" class="h2 marked">Experience</h2>
		<ol class="jobs">
			{#each experience as job}
				<li class="job">
					<span class="chip warn when">{job.dates}</span>
					<div>
						<h3>{job.role}</h3>
						<p class="org">{job.place ? `${job.org}, ${job.place}` : job.org}</p>
						{#if job.points.length}
							<ul class="points">
								{#each job.points as p}<li>{p}</li>{/each}
							</ul>
						{/if}
					</div>
				</li>
			{/each}
		</ol>
	</section>

	<div class="pair">
		<section class="edu" aria-labelledby="edu-heading">
			<h2 id="edu-heading" class="h2 marked">Education</h2>
			{#each education as e}
				<div class="box">
					<h3>{e.degree}</h3>
					<p class="org">{e.school}</p>
					<span class="chip warn when">{e.dates}</span>
				</div>
			{/each}
		</section>

		<section class="skills-col" aria-labelledby="skills-heading">
			<h2 id="skills-heading" class="h2 marked">Skills</h2>
			<dl class="skills">
				{#each skills as s}
					<dt>{s.group}</dt>
					<dd>
						<ul class="tags">
							{#each s.items as item}<li>{item}</li>{/each}
						</ul>
					</dd>
				{/each}
			</dl>
		</section>
	</div>
</div>

<style>
	/* ---------- Hero ---------- */

	.hero-in {
		max-width: 1240px;
		margin: 0 auto;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 40px;
	}

	.intro {
		flex: 1 1 520px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 18px;
	}

	.intro .eyebrow {
		margin: 0;
	}

	.name {
		margin: 0;
		font-size: clamp(48px, 9vw, 88px);
		font-weight: 700;
		line-height: 0.95;
		letter-spacing: -0.04em;
	}

	.pitch {
		margin: 0;
		max-width: 48ch;
		font-size: 18px;
		color: var(--hdr-dim);
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		padding-top: 6px;
	}

	.lk {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 16px;
		border: 3px solid var(--bg);
		box-shadow: 4px 4px 0 var(--bg);
		background: var(--fg);
		color: var(--bg);
		font: 700 14px var(--mono);
		text-decoration: none;
	}

	.lk:hover {
		background: var(--hdr-hover);
	}

	.avatar {
		flex: 0 1 380px;
		min-width: 0;
		aspect-ratio: 1;
		border: 3px solid var(--bg);
		box-shadow: 10px 10px 0 var(--bg);
		background: repeating-linear-gradient(45deg, #111 0 12px, var(--fg) 12px 24px);
	}

	/* ---------- Sections ---------- */

	.wrap.page {
		gap: 64px;
		margin-top: 56px;
	}

	.h2.marked {
		margin: 0 0 20px;
		display: flex;
		align-items: center;
		gap: 14px;
		font-size: clamp(28px, 5vw, 36px);
		line-height: 1.1;
		letter-spacing: -0.03em;
	}

	.h2.marked::before {
		content: '';
		flex: none;
		width: 18px;
		height: 18px;
		background: var(--violet);
	}

	.box {
		padding: 20px;
		border: 3px solid var(--fg);
		box-shadow: 8px 8px 0 var(--fg);
	}

	.cal-note {
		margin: 14px 0 0;
		color: var(--muted);
		font: 13px var(--mono);
	}

	.cal-note + .cal-note {
		margin-top: 4px;
	}

	h3 {
		margin: 0;
		font-size: 19px;
		font-weight: 700;
	}

	.org {
		margin: 0;
		color: var(--muted);
		font-size: 14px;
	}

	.chip.when {
		align-self: start;
		justify-self: start;
		font-size: 13px;
		text-transform: none;
	}

	/* ---------- Contribution calendar ---------- */

	.calendar-scroll {
		overflow-x: auto;
		padding-bottom: 4px;
	}

	/* Cells share the full width; below 13 px each, the strip scrolls instead */
	.calendar {
		display: grid;
		grid-template-columns: 36px repeat(var(--weeks), minmax(0, 1fr));
		grid-template-rows: 18px;
		grid-auto-rows: auto;
		gap: 3px;
		width: 100%;
		min-width: calc(36px + var(--weeks) * 16px);
	}

	.month,
	.weekday {
		color: var(--muted);
		font: 11px var(--mono);
		white-space: nowrap;
	}

	.month {
		grid-row: 1;
	}

	.weekday {
		grid-column: 1;
		align-self: center;
	}

	.cell {
		box-sizing: border-box;
		aspect-ratio: 1;
		border: 1px solid var(--fg);
		background: var(--bg);
		box-shadow: inset 0 0 0 2rem rgb(0 0 0 / calc(var(--ink, 0) * 0.35));
		transition: box-shadow 0.35s ease-out var(--ink-delay, 0ms);
	}

	@media (prefers-reduced-motion: reduce) {
		.cell {
			transition: none;
		}
	}

	.cell:hover {
		outline: 2px solid var(--fg);
		outline-offset: 1px;
	}

	.cell[data-level='1'] {
		background: #bbf7d0;
	}
	.cell[data-level='2'] {
		background: #4ade80;
	}
	.cell[data-level='3'] {
		background: var(--ok);
	}
	.cell[data-level='4'] {
		background: #15803d;
	}

	/* ---------- Repositories ---------- */

	.repos {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
		gap: 28px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.repos li {
		display: flex;
	}

	.repo {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 18px;
		border: 3px solid var(--fg);
		box-shadow: 6px 6px 0 var(--fg);
		background: var(--bg);
		text-decoration: none;
	}

	.repo:hover {
		background: var(--ok);
	}

	.repo-name {
		font: 700 16px var(--mono);
		overflow-wrap: anywhere;
	}

	.repo-desc {
		color: var(--muted);
		font-size: 14px;
	}

	.repo:hover .repo-desc {
		color: var(--ink);
	}

	.repo-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		margin-top: auto;
		font: 12px var(--mono);
	}

	/* ---------- Experience ---------- */

	.jobs {
		margin: 0;
		padding: 0;
		list-style: none;
		border-bottom: 3px solid var(--fg);
	}

	.job {
		display: grid;
		grid-template-columns: minmax(0, 200px) minmax(0, 1fr);
		gap: 8px 28px;
		padding: 20px 0;
		border-top: 3px solid var(--fg);
	}

	@media (max-width: 600px) {
		.job {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.points {
		margin: 10px 0 0;
		list-style: disc;
		padding-left: 1.2em;
		max-width: 75ch;
	}

	.points li + li {
		margin-top: 4px;
	}

	/* ---------- Education and skills ---------- */

	.pair {
		display: flex;
		flex-wrap: wrap;
		gap: 64px 40px;
	}

	.edu {
		flex: 1 1 360px;
		min-width: 0;
	}

	.edu .box {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.edu .chip.when {
		align-self: flex-start;
		margin-top: 6px;
	}

	.skills-col {
		flex: 2 1 520px;
		min-width: 0;
	}

	.skills {
		margin: 0;
	}

	.skills dt {
		margin: 12px 0 8px;
		font: 700 12px var(--mono);
		text-transform: uppercase;
	}

	.skills dt:first-child {
		margin-top: 0;
	}

	.skills dd {
		margin: 0;
	}

	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tags li {
		padding: 2px 8px;
		border: 2px solid var(--fg);
		font: 700 12px var(--mono);
	}
</style>
