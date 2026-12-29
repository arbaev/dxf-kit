<template>
  <section class="features">
    <div v-for="feature in features" :key="feature.title" class="feature-card">
      <div class="feature-icon" v-html="feature.icon" />
      <h3>{{ feature.title }}</h3>
      <p>{{ feature.body }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
const features = [
  {
    title: "Built-in Parser",
    icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    body: "No external dependencies. Async parsing in a Web Worker keeps the UI responsive, and the parser also works on its own in Node.js.",
  },
  {
    title: "True to the File",
    icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
    body: "Vector text stays crisp at any zoom, with MTEXT formatting and stacked fractions. Linetypes, block attributes, leaders and variable-width polylines are drawn too.",
  },
  {
    title: "Fast WebGL Rendering",
    icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    body: "Merged geometry cuts draw calls by 78%, and large files load with a progress bar. Layer visibility, instant dark theme and PNG export.",
  },
  {
    title: "Sheets & Overview Map",
    icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="14"/><rect x="6" y="6" width="7" height="8"/><path d="M16 14h5M16 11h5"/><path d="M3 17v4h6v-4M9 21h6v-4"/></svg>',
    body: "Paper space sheets open as tabs under the drawing, like in AutoCAD: the House Plan sample has 12 of them. Zoom in, and a small map shows where you are.",
  },
  {
    title: "Picking & Associations",
    icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l7 18 2-8 8-2z"/><line x1="13" y1="13" x2="21" y2="21"/></svg>',
    body: "Hover, click and right-click events for your own UI. Linked entities, such as a leader and its text or a block and its attributes, highlight together.",
  },
  {
    title: "Measure & Select",
    icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/></svg>',
    body: "Distances, areas and angles with CAD-style snap. Rectangle selection, a properties panel for the picked entity, rulers and layer groups.",
  },
];
</script>

<style scoped>
.features {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--spacing-lg) var(--spacing-md);
  max-width: var(--content-max-width);
  margin: 2rem auto 0;
  padding: 0;
}

.feature-card {
  /* In line with the numbers above */
  padding: 0 20px;
}

.feature-card h3 {
  font-size: 1rem;
  font-weight: 600;
  margin-bottom: var(--spacing-sm);
  color: var(--text-color);
}

.feature-card p {
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.6;
  margin: 0;
}

.feature-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: var(--accent-bg, #f0f4ff);
  color: var(--primary-color);
  margin-bottom: var(--spacing-sm);
}

@media (max-width: 860px) {
  .features {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 640px) {
  .features {
    grid-template-columns: 1fr;
  }

  .feature-card {
    padding: 0 14px;
  }
}
</style>
