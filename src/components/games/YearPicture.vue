<script setup>
// "Save as a picture" under Year in Review: draws it (yearcard.js), shows it, then shares or downloads it.
// Sharing needs a fresh tap, so it has a button of its own once the picture is ready.
import { nextTick, onUnmounted, ref } from 'vue';
import music from '@/songs';
import settings from '@/settings/settings.json';
import { daysPlayed, paint } from '@/yearcard';
import { allNamed } from '@/named';
import { readSaved } from '@/storage';
import colors from '@/settings/theme.json';
import { isLight } from '@/prefs';

const props = defineProps({ year: { type: Number, required: true }, streak: { type: Number, default: 0 } });

const picture = ref(''), busy = ref(false), failed = ref(false), shown = ref();
const name = `my-${props.year}-${settings['heardle-name'].toLowerCase().replace(/\W+/g, '-')}-heardle.png`;
let file, alive = true;
const canShare = ref(false);

async function make() {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  try {
    const canvas = document.createElement('canvas');
    await paint(canvas, {
      theme: isLight() ? { ...colors, ...colors.light } : colors, year: props.year, streak: props.streak, title: `${settings['heardle-name']} Heardle`, address: settings['site-url'],
      music, named: allNamed(),
      days: daysPlayed(props.year, {
        dayOne: new Date(settings['start-date']).toLocaleDateString('en-CA', { timeZone: settings.timezone }),
        userStats: readSaved('userStats', []), ranges: readSaved('record', null)?.days,
      }),
    });
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('no picture');
    if (!alive) return;
    file = new File([blob], name, { type: 'image/png' });
    canShare.value = !!navigator.canShare?.({ files: [file] });
    picture.value = URL.createObjectURL(blob);
    await nextTick();
    shown.value?.scrollIntoView({ block: 'nearest' });
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

function download() {
  Object.assign(document.createElement('a'), { href: picture.value, download: name }).click();
}
async function send() {
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    if (e?.name !== 'AbortError') download(); // a closed menu is not a failure
  }
}
onUnmounted(() => { alive = false; if (picture.value) URL.revokeObjectURL(picture.value); });
</script>

<template>
  <button v-if="!picture" class="btn" :disabled="busy" @click="make">{{ busy ? 'Drawing' : 'Save as a picture' }}</button>
  <p v-if="failed" class="part" role="alert">The picture could not be made here.</p>
  <section v-if="picture" ref="shown" class="part picture">
    <img :src="picture" :alt="`Your ${year} as a picture`" width="1080" height="1920">
    <button class="btn go" @click="canShare ? send() : download()">{{ canShare ? 'Share picture' : 'Download picture' }}</button>
  </section>
</template>

<style scoped>
.picture { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; }
.picture img { display: block; width: 100%; height: auto; max-height: 75vh; object-fit: contain; }
</style>
