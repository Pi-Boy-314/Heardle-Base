<script setup>
// The answers. Props: options [{ id, label }], right (id), picked (id chosen, '' for none), locked (shows right and wrong).
// Emits: pick(id). Number keys 1-6 answer on computers, which also show the key caps.
import { onMounted, onUnmounted } from 'vue';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps({ options: Array, right: String, picked: String, locked: Boolean });
const emit = defineEmits(['pick']);
const kind = (id) => !props.locked ? '' : id === props.right ? 'right' : id === props.picked ? 'wrong' : 'dim';
const choose = (id) => { if (!props.locked) emit('pick', id); };
function keys(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  const option = props.options[Number(e.key) - 1];
  if (option) choose(option.id);
}
onMounted(() => document.addEventListener('keydown', keys));
onUnmounted(() => document.removeEventListener('keydown', keys));
</script>

<template>
  <div class="choices">
    <button v-for="(o, i) in options" :key="o.id" :class="kind(o.id)" :aria-disabled="locked || undefined" @click="choose(o.id)">
      <kbd aria-hidden="true">{{ i + 1 }}</kbd>
      <span class="text">{{ o.label }}</span>
      <template v-if="kind(o.id) === 'right' || kind(o.id) === 'wrong'">
        <Icon :name="kind(o.id) === 'right' ? 'tick' : 'cross'"/>
        <span class="sr">{{ kind(o.id) === 'right' ? 'Right answer' : 'Your answer, wrong' }}</span>
      </template>
    </button>
  </div>
</template>
