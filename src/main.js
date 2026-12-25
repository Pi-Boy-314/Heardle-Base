import './assets/main.css'

import { createApp } from 'vue'
import music from '@/songs';
import { applyLook } from '@/prefs';

// A tab left open while a new version goes up asks for files that are gone. Load the new version, but not over and over.
addEventListener('vite:preloadError', () => {
    if (!navigator.onLine) return; // reloading without a connection would lose the page that still works
    if (Date.now() - Number(sessionStorage.getItem('reloaded') ?? 0) < 20000) return;
    sessionStorage.setItem('reloaded', Date.now());
    location.reload();
});

async function start() {
    // A new site has no songs yet, and every game expects some: it gets a short page of its own.
    const { default: App, firstPage } = music.length ? await import('./App.vue') : await import('./components/NoSongs.vue');
    await firstPage?.()?.catch(() => {});
    createApp(App).mount('#app');
}
applyLook();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyLook);
start();
