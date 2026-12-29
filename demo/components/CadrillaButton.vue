<template>
  <a
    class="cadrilla-button"
    :href="href"
    target="_blank"
    rel="noopener"
    @click="trackEvent('external-link', { target: 'chrome-web-store' })"
  >
    <span class="cadrilla-tile">
      <svg class="cadrilla-icon" viewBox="17 11 94 106" aria-hidden="true">
        <path
          d="M64 13C79 13 89 24 93 45C103 43 109 49 108 57C107 65 102 68 98 68C104 78 104 88 99 97C93 110 79 115 64 115C49 115 35 110 29 97C24 88 24 78 30 68C26 68 21 65 20 57C19 49 25 43 35 45C39 24 49 13 64 13Z"
          fill="#0b2a5b"
        />
        <path
          d="M64 75C82 73 93 80 93 91C93 103 80 107 64 107C48 107 35 103 35 91C35 80 46 73 64 75Z"
          fill="#ffc021"
        />
        <path
          d="M53 86L59 91M75 86L69 91"
          stroke="#0b2a5b"
          stroke-width="7"
          stroke-linecap="round"
        />
        <clipPath id="cadrilla-button-brow"><path d="M28 42L64 54L100 42V80H28Z" /></clipPath>
        <g clip-path="url(#cadrilla-button-brow)">
          <circle cx="46" cy="58" r="14" fill="#fff" />
          <circle cx="82" cy="58" r="14" fill="#fff" />
          <path d="M46 44V72M32 58H60M82 44V72M68 58H96" stroke="#e2492b" stroke-width="4" />
          <circle cx="46" cy="58" r="6" fill="#0b2a5b" />
          <circle cx="82" cy="58" r="6" fill="#0b2a5b" />
        </g>
      </svg>
    </span>
    <span class="cadrilla-text">
      <strong>Open DWG in CADrilla</strong>
      <span>Free Chrome extension ↗</span>
    </span>
  </a>
</template>

<script setup lang="ts">
import { trackEvent } from "../analytics";

defineProps<{ href: string }>();
</script>

<style scoped>
.cadrilla-button {
  display: inline-flex;
  align-items: stretch;
  height: 48px;
  overflow: hidden;
  border: 1px solid var(--border-color);
  border-radius: var(--border-radius);
  background: var(--card-bg, #fff);
  color: var(--text-color);
  box-shadow: var(--button-shadow-light);
  text-align: left;
  text-decoration: none;
  transition: all 0.2s;
}

.cadrilla-button:hover {
  border-color: var(--primary-color);
  box-shadow: var(--button-shadow-light-hover);
}

.cadrilla-button:active {
  transform: scale(0.98);
}

.cadrilla-button:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

/* CADrilla brand yellow, the same in both themes */
.cadrilla-tile {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  background: #ffc021;
}

.cadrilla-icon {
  width: 32px;
}

.cadrilla-text {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 0 16px 0 12px;
  font-size: 0.75rem;
  line-height: 1.3;
  color: var(--text-secondary);
}

.cadrilla-text strong {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-color);
}

/* Chrome extensions cannot be installed on phones */
@media (max-width: 640px) {
  .cadrilla-button {
    display: none;
  }
}
</style>
