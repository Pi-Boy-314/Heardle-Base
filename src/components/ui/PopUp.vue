<script setup>
// A dialog over the page. Props: title. Emits: close.
import { onMounted, ref } from 'vue';

defineProps({ title: String });
const emit = defineEmits(['close']);
const box = ref();
onMounted(() => {
  box.value.showModal();
  box.value.focus(); // so the close button does not open with a focus ring
});
</script>

<template>
  <dialog ref="box" :aria-label="title" tabindex="-1" @close="emit('close')" @click.self="box.close()">
    <button class="close" aria-label="Close" @click="box.close()"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
    <h2>{{ title }}</h2>
    <slot/>
  </dialog>
</template>
