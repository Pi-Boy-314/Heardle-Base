<script setup>
// A row of numbers, then how the wins spread out as bars. Props: numbers [[value, name]], title, bars [{ label, n, today }].
import { computed } from 'vue';

const props = defineProps({ numbers: Array, title: String, bars: Array });
const most = computed(() => Math.max(1, ...props.bars?.map((b) => b.n) ?? []));
</script>

<template>
  <div class="numbers"><div v-for="[n, name] in numbers" :key="name"><b>{{ n }}</b><span>{{ name }}</span></div></div>
  <template v-if="bars">
    <h3>{{ title }}</h3>
    <ol class="bars">
      <li v-for="bar in bars" :key="bar.label">
        <span>{{ bar.label }}</span>
        <div><div class="bar" :class="{ today: bar.today }" :style="{ width: bar.n / most * 100 + '%' }">{{ bar.n }}<span v-if="bar.today" class="sr">, today</span></div></div>
      </li>
    </ol>
  </template>
</template>
