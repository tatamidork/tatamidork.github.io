import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue';

import MainHeader from 'components/MainHeader.js';
import { threeColorArt, fullColorArt, contactEmail } from 'data/Portfolio.js';

// How many works are revealed initially and per "VIEW MORE" click.
const THREE_COLOR_STEP = 6;
const FULL_COLOR_STEP = 4;

// Keeps only valid entries, so a typo in the data never renders a broken tile.
const validWorks = (works, name) => works.filter(work => {
  const ok = work && work.title && work.image;
  if (!ok) console.warn(`[Portfolio] "${name}" entry ignored (needs title and image):`, work);
  return ok;
});

// Progressive reveal: first `step` works, +`step` per click, then "show less".
const useProgressiveList = (works, step) => {
  const visibleCount = ref(step);
  const visibleItems = computed(() => works.slice(0, visibleCount.value));
  const isAllVisible = computed(() => visibleCount.value >= works.length);
  const hasToggle = works.length > step;

  return {
    visibleCount,
    visibleItems,
    isAllVisible,
    hasToggle,
    showMore: () => { visibleCount.value = Math.min(visibleCount.value + step, works.length); },
    showLess: () => { visibleCount.value = step; },
  };
};

// Number of masonry columns for the current viewport width (3 / 2 / 1).
const COLUMN_QUERIES = [
  { query: '(min-width: 960px)', columns: 3 },
  { query: '(min-width: 600px)', columns: 2 },
];
const currentColumnCount = () => (COLUMN_QUERIES.find(({ query }) => window.matchMedia(query).matches) || { columns: 1 }).columns;

export default {
  template: /*html*/`
    <div class="portfolio container" @contextmenu="onArtworkEvent" @dragstart="onArtworkEvent">
      <main-header
        title="Portfolio"
      >
      </main-header>

      <main class="pf-page">
        <h1 class="pf-page-title">PORTFOLIO</h1>

        <section class="pf-section" ref="threeColorSection" aria-labelledby="pf-three-color-title">
          <div class="pf-section-head">
            <h2 id="pf-three-color-title">3 COLOR PALETTE PIXEL ART</h2>
            <p class="pf-subtitle">Personal work &amp; experiments</p>
          </div>

          <div class="pf-masonry">
            <ul class="pf-masonry-column" v-for="(column, columnIndex) in threeColorColumns" :key="columnIndex">
              <li v-for="entry in column" :key="entry.index">
                <button
                  class="pf-tile"
                  type="button"
                  :aria-label="'View ' + entry.work.title"
                  @click="openWork(entry.work, false, $event)"
                >
                  <img
                    :src="entry.work.thumbnail || entry.work.image"
                    :alt="entry.work.title"
                    draggable="false"
                    decoding="async"
                    @load="onImageLoad"
                  >
                </button>
              </li>
            </ul>
          </div>

          <div class="pf-more" v-if="threeColor.hasToggle">
            <button
              class="button pf-button"
              type="button"
              @click="toggleThreeColor"
            >{{ threeColor.isAllVisible.value ? 'SHOW LESS' : 'VIEW MORE' }}</button>
          </div>
        </section>

        <section class="pf-section" ref="fullColorSection" aria-labelledby="pf-full-color-title" v-if="fullColorWorks.length">
          <div class="pf-section-head">
            <h2 id="pf-full-color-title">FULL COLOR PIXEL ART</h2>
            <p class="pf-subtitle">Commissions, game art &amp; illustrations</p>
          </div>

          <ul class="pf-grid pf-grid-detailed">
            <li v-for="(work, index) in fullColor.visibleItems.value" :key="index" class="pf-card">
              <button
                class="pf-card-media"
                type="button"
                :aria-label="'View ' + work.title"
                @click="openWork(work, true, $event)"
              >
                <img
                  :src="work.thumbnail || work.image"
                  :alt="work.title"
                  draggable="false"
                  loading="lazy"
                  decoding="async"
                  @load="onImageLoad"
                >
              </button>
              <div class="pf-card-info">
                <h3 class="pf-card-title">{{ work.title }}</h3>
                <p class="pf-card-description" v-if="work.description">{{ work.description }}</p>
                <p class="pf-tags" v-if="work.category || work.year">
                  <span class="pf-tag" v-if="work.category">{{ work.category }}</span>
                  <span class="pf-tag" v-if="work.year">{{ work.year }}</span>
                </p>
              </div>
            </li>
          </ul>

          <div class="pf-more" v-if="fullColor.hasToggle">
            <button
              class="button pf-button"
              type="button"
              @click="toggleFullColor"
            >{{ fullColor.isAllVisible.value ? 'SHOW LESS' : 'VIEW MORE' }}</button>
          </div>
        </section>

        <section class="pf-cta" aria-labelledby="pf-cta-title">
          <h2 id="pf-cta-title">HAVE A PROJECT IN MIND?</h2>
          <a class="button pf-button" :href="'mailto:' + contactEmail">GET IN TOUCH</a>
        </section>
      </main>

      <div
        v-if="lightbox"
        class="pf-lightbox"
        role="dialog"
        aria-modal="true"
        :aria-label="lightbox.work.title"
        @click="closeLightbox"
      >
        <button
          class="pf-lightbox-close"
          type="button"
          aria-label="Close"
          ref="closeButton"
          @click.stop="closeLightbox"
        >X</button>
        <figure class="pf-lightbox-figure" :class="{ 'is-detailed': lightbox.detailed }">
          <img
            class="pf-lightbox-image"
            :src="lightbox.work.image"
            :alt="lightbox.work.title"
            draggable="false"
            @load="onLightboxImageLoad"
          >
          <figcaption class="pf-lightbox-caption" v-if="lightbox.detailed" @click.stop>
            <h3>{{ lightbox.work.title }}</h3>
            <p v-if="lightbox.work.description">{{ lightbox.work.description }}</p>
            <p class="pf-tags" v-if="lightbox.work.category || lightbox.work.year">
              <span class="pf-tag" v-if="lightbox.work.category">{{ lightbox.work.category }}</span>
              <span class="pf-tag" v-if="lightbox.work.year">{{ lightbox.work.year }}</span>
            </p>
          </figcaption>
        </figure>
      </div>

      <div class="loading-message" v-if="!ready">loading...</div>
    </div>
  `,
  setup() {
    console.log('Portfolio component mounted');

    const threeColorWorks = validWorks(threeColorArt, 'threeColorArt');
    const fullColorWorks = validWorks(fullColorArt, 'fullColorArt');

    const threeColor = useProgressiveList(threeColorWorks, THREE_COLOR_STEP);
    const fullColor = useProgressiveList(fullColorWorks, FULL_COLOR_STEP);

    const threeColorSection = ref(null);
    const fullColorSection = ref(null);
    const closeButton = ref(null);
    const lightbox = ref(null); // { work, detailed } while open
    const ready = ref(false);

    // Masonry: work N goes to column N % columns, so reading left to right,
    // row by row, follows the array order. Each work keeps its own proportions.
    const columnCount = ref(currentColumnCount());
    const threeColorColumns = computed(() => {
      const columns = Array.from({ length: columnCount.value }, () => []);
      threeColor.visibleItems.value.forEach((work, index) => {
        columns[index % columnCount.value].push({ work, index });
      });
      return columns;
    });
    const updateColumnCount = () => { columnCount.value = currentColumnCount(); };

    let lastFocused = null;
    let intervalId = null;

    // Same behaviour as before: wait until the global loading screen is gone.
    onMounted(() => {
      intervalId = setInterval(() => {
        if (document.getElementById('loading')?.classList.contains('hidden')) {
          ready.value = true;
          clearInterval(intervalId);
        }
      }, 100);
      window.addEventListener('keydown', onKeydown);
      window.addEventListener('resize', updateColumnCount);
    });

    onUnmounted(() => {
      clearInterval(intervalId);
      window.removeEventListener('keydown', onKeydown);
      window.removeEventListener('resize', updateColumnCount);
    });

    // After "SHOW LESS" the page gets shorter: bring the section back into view.
    const collapse = async (list, sectionRef) => {
      list.showLess();
      await nextTick();
      const section = sectionRef.value;
      if (section && section.getBoundingClientRect().top < 0) {
        section.scrollIntoView({ block: 'start' });
      }
    };

    const toggleList = (list, sectionRef) => {
      if (list.isAllVisible.value) collapse(list, sectionRef);
      else list.showMore();
    };

    // Pixelated rendering only when an image is enlarged (never blur pixel art);
    // when it is reduced, the browser's normal smooth downscale looks cleaner.
    const markUpscaled = img => {
      img.classList.toggle('is-upscaled', img.clientWidth > img.naturalWidth);
    };

    const openWork = async (work, detailed, event) => {
      lastFocused = event?.currentTarget || document.activeElement;
      lightbox.value = { work, detailed };
      await nextTick();
      closeButton.value?.focus();
    };

    const closeLightbox = async () => {
      if (!lightbox.value) return;
      lightbox.value = null;
      await nextTick();
      lastFocused?.focus?.();
    };

    // No "Save image as..." menu and no dragging on the artwork (thumbnails and lightbox).
    // Text (titles, descriptions, links, buttons' keyboard use) keeps working as usual.
    const onArtworkEvent = event => {
      const el = event.target;
      const isArtwork = el.closest && el.closest('img, .pf-tile, .pf-card-media, .pf-lightbox') && !el.closest('.pf-lightbox-caption');
      if (isArtwork) event.preventDefault();
    };

    const onKeydown = event => {
      if (!lightbox.value) return;
      if (event.key === 'Escape') {
        closeLightbox();
      } else if (event.key === 'Tab') {
        event.preventDefault(); // the close button is the only focusable control
        closeButton.value?.focus();
      }
    };

    return {
      threeColor,
      threeColorColumns,
      fullColor,
      fullColorWorks,
      visibleThreeColorCount: threeColor.visibleCount,
      visibleFullColorCount: fullColor.visibleCount,
      threeColorSection,
      fullColorSection,
      closeButton,
      lightbox,
      ready,
      contactEmail,
      toggleThreeColor: () => toggleList(threeColor, threeColorSection),
      toggleFullColor: () => toggleList(fullColor, fullColorSection),
      openWork,
      closeLightbox,
      onArtworkEvent,
      onImageLoad: event => markUpscaled(event.target),
      onLightboxImageLoad: event => {
        const img = event.target;
        // The CSS uses the real aspect ratio to scale the image to the screen.
        img.style.setProperty('--pf-ratio', (img.naturalWidth / img.naturalHeight).toFixed(5));
        markUpscaled(img);
      },
    };
  },
  components: {
    MainHeader,
  }
};
