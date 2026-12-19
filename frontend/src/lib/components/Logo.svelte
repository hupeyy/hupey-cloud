<script>
	let { width = 30, class: className = '' } = $props();
</script>

<svg class="logo {className}" aria-hidden="true" {width} height={(width * 2) / 3} viewBox="0 0 3 2">
	<rect x="0" y="1" width="1" height="1" fill="#22c55e" stroke="#000" stroke-width="0.1" />
	<rect x="1" y="1" width="1" height="1" fill="#ff2d2d" stroke="#000" stroke-width="0.1" />
	<rect x="2" y="1" width="1" height="1" fill="#ffd60a" stroke="#000" stroke-width="0.1" />
	<rect x="1" y="0" width="1" height="1" fill="#a855f7" stroke="#000" stroke-width="0.1" />
</svg>
