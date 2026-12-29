<template>
  <section class="hire" aria-labelledby="hire-h">
    <!-- A flange with center lines and a diameter -->
    <svg class="hire-part" viewBox="0 0 140 170" aria-hidden="true">
      <g class="thin">
        <path class="center" d="M70 8V152M-2 80H142" />
        <circle class="center" cx="70" cy="80" r="40" />
        <path d="M56 94L118 32H140" />
      </g>
      <circle cx="70" cy="80" r="56" />
      <circle cx="70" cy="80" r="20" />
      <circle cx="70" cy="40" r="6" />
      <circle cx="70" cy="120" r="6" />
      <circle cx="30" cy="80" r="6" />
      <circle cx="110" cy="80" r="6" />
      <path class="arrow" d="M84.1 65.9l-9 5 4 4zM55.9 94.1l9 -5 -4 -4z" />
      <text x="128" y="28">⌀40</text>
    </svg>

    <div class="hire-text">
      <h2 id="hire-h">Need help with DXF in your product?</h2>
      <p>
        I'm Timur, the author of dxf-kit, and I'm available for contract work: building a viewer into
        your app, supporting drawings and entities that don't render correctly yet, or creating a
        custom CAD tool for the web. Write to me and attach a sample drawing if you can.
      </p>
      <a
        class="hire-link"
        href="https://arbaev.com/en#contacts"
        target="_blank"
        rel="noopener"
        @click="trackEvent('external-link', { target: 'contact' })"
        >Discuss a project</a
      >
    </div>

    <!-- A bracket with two dimensions -->
    <svg class="hire-part" viewBox="0 0 140 170" aria-hidden="true">
      <path d="M12 24H36V94A12 12 0 0 0 48 106H104V130H28A16 16 0 0 1 12 114Z" />
      <circle cx="84" cy="118" r="5" />
      <g class="thin">
        <path class="center" d="M84 98V138" />
        <path d="M12 134V160M104 134V160M12 154H104M40 24H132M108 130H132M126 24V130" />
      </g>
      <path
        class="arrow"
        d="M12 154l9 -2.5v5zM104 154l-9 -2.5v5zM126 24l-2.5 9h5zM126 130l-2.5 -9h5z"
      />
      <text x="58" y="149">92</text>
      <text transform="translate(121 77) rotate(-90)">106</text>
    </svg>
  </section>
</template>

<script setup lang="ts">
import { trackEvent } from "../analytics";
</script>

<style scoped>
/* Looks like a drawing sheet: a grid, an accent frame and two dimensioned parts */
.hire {
  --hire-grid: color-mix(in srgb, var(--primary-color) 9%, transparent);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-md);
  width: 100%;
  max-width: var(--content-max-width);
  /* The next section adds its own top margin, together they equal the space above */
  margin: calc(var(--spacing-lg) * 3) auto calc(var(--spacing-lg) * 2);
  padding: var(--spacing-lg);
  border: 2px solid var(--primary-color);
  border-radius: var(--border-radius);
  background:
    linear-gradient(var(--hire-grid) 1px, transparent 1px) center / 20px 20px,
    linear-gradient(90deg, var(--hire-grid) 1px, transparent 1px) center / 20px 20px,
    var(--accent-bg, #f0f4ff);
  box-shadow: 0 6px 24px color-mix(in srgb, var(--primary-color) 18%, transparent);
  text-align: center;
}

.hire-part {
  flex: 0 0 140px;
  fill: none;
  stroke: var(--primary-color);
  stroke-width: 2;
}

.hire-part .thin {
  stroke-width: 1;
}

.hire-part .center {
  stroke-dasharray: 12 3 2 3;
}

.hire-part .arrow,
.hire-part text {
  fill: var(--primary-color);
  stroke: none;
}

.hire-part text {
  /* Units of the drawing, not of the page */
  font-size: 12px;
  text-anchor: middle;
}

.hire-text {
  max-width: 580px;
}

.hire h2 {
  font-size: 1.625rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: var(--spacing-sm);
}

.hire p {
  margin: 0 0 var(--spacing-md);
  color: var(--text-color);
  line-height: 1.6;
}

.hire-link {
  display: inline-block;
  padding: 12px 32px;
  border-radius: var(--border-radius);
  background: var(--primary-color);
  color: white;
  font-size: 1rem;
  font-weight: 600;
  text-decoration: none;
  box-shadow: var(--button-shadow);
  transition: all 0.2s;
}

.hire-link:hover {
  background: var(--button-hover-bg);
  box-shadow: var(--button-shadow-hover);
}

.hire-link:active {
  transform: scale(0.98);
}

.hire-link:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

@media (max-width: 860px) {
  .hire-part {
    display: none;
  }
}
</style>
