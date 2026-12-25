<script setup>
// "Something is wrong with this song": what, and a few words. The song and the clip go along by themselves.
// Props: clip (what to keep out of `from`, the key of a game that can be replayed), game (name), song (its title), about (ids that find the clip), reasons (at most 20 letters each), words (a button with words, not a flag).
import { computed, ref } from 'vue';
import { keep, send } from '@/feedback';
import { report } from '@/reported';
import Icon from '@/components/ui/Icon.vue';
import PopUp from '@/components/ui/PopUp.vue';

const props = defineProps({ game: String, song: String, about: String, reasons: Array, words: Boolean, clip: String, from: String });
const open = ref(false), felt = ref([]), text = ref(''), state = ref('');
const reported = computed(() => !!state.value);
let id;
function start() {
  if (state.value) felt.value = [], text.value = '', state.value = '';
  id = `song-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  open.value = true;
}
const flip = (reason) => (felt.value = felt.value.includes(reason) ? felt.value.filter((f) => f !== reason) : [...felt.value, reason]);
async function submit() {
  state.value = 'Sending';
  if (props.from) report(props.from, props.clip);
  keep({ id, game: `${props.game}: a song`, felt: felt.value, text: text.value, score: `${props.song} | ${props.about}`.slice(0, 120) });
  state.value = await send() ? 'Thank you. It’s sent.' : 'Saved. It goes out when you’re online again.';
}
</script>

<template>
  <button v-if="words" class="btn" @click="start">{{ reported ? 'Reported. Thank you.' : 'Something wrong with this song?' }}</button>
  <button v-else class="flag" :class="{ reported }" :aria-label="`Report a problem with ${song}${reported ? ' (reported)' : ''}`" @click="start"><Icon name="flag"/></button>
  <PopUp v-if="open" title="What’s wrong?" @close="open = false">
    <div class="report">
      <p class="song">{{ song }}</p>
      <template v-if="!state">
        <div class="reasons"><button v-for="r in reasons" :key="r" class="btn" :class="{ chosen: felt.includes(r) }" :aria-pressed="felt.includes(r)" @click="flip(r)">{{ r }}</button></div>
        <textarea v-model="text" rows="3" maxlength="1000" aria-label="More about it" placeholder="Anything else? You can leave this empty." @keydown.stop></textarea>
        <button class="btn go" :disabled="!felt.length && !text.trim()" @click="submit">Send</button>
        <small>No name attached. Please leave out anything private.</small>
      </template>
      <p v-else role="status">{{ state }}<template v-if="from"> It won’t come up for you again.</template></p>
    </div>
  </PopUp>
</template>

<style scoped>
.report{display:grid;gap:12px;text-align:left}
.report .song{font-size:18px;font-weight:700;overflow-wrap:anywhere}
.reasons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.reasons .btn{height:auto;min-height:48px;padding:4px 6px;font-size:16px;line-height:1.2;white-space:normal}
.report small{color:var(--quiet)}
.flag{flex:none;display:grid;place-items:center;width:44px;height:44px;margin:0 -10px 0 -4px;padding:0;border:0;background:none;color:var(--quiet)}
.flag .icon{width:22px;height:22px}
.flag:hover,.flag.reported{color:var(--text)}
.flag.reported :deep(path){fill:currentColor}
</style>
