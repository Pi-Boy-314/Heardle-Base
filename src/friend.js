// "Challenge a friend" for the games without a one-minute clock (TimedGame.vue does its own). A run is
// its seed and the days left out: the link, and what is in it, is challenge.js. A game makes every random
// choice with run.rng(...), from the full list of songs when run.challenge, and draws through deal().
import { onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue';
import schedule from '@/settings/schedule.json';
import settings from '@/settings/settings.json';
import { dealer, fingerprint, newSeed, readCode, writeCode } from '@/challenge';
import { songIdForDay } from '@/daily';
import { dayId, SelectedMusic } from '@/game';
import { shareOrCopy } from '@/share';
import { seeded } from '@/today';

/**
 * `said(score)` is what a player did ("got 7 points"). `ids()` lists what the questions are made from.
 * `arrive()` starts over when another link is opened, or Back pressed, while the page stays open.
 */
export function useFriend(key, { name, said, ids, choice, arrive, close = 2, lower = false }) {
    let code = null;
    const next = shallowRef(null), now = shallowRef(null), sent = ref(false); // the run Start begins; the one shown

    function make(challenge) {
        const seed = challenge?.seed ?? newSeed();
        const days = [...new Set([dayId, ...(challenge?.days ?? [])])].slice(0, 3);
        const out = new Set(days.map((day) => day === dayId ? SelectedMusic.id : songIdForDay(schedule, day)));
        // `left`: something of the player's own was left out, so a link would not give the same run.
        return { seed, days, out, challenge, left: false, rng: (...label) => seeded([seed, ...label].join('|')) };
    }
    const address = () => readCode(location.hash, key);
    function moved() {
        if (location.hash.slice(1).split('?')[0] === key && (address()?.code ?? null) !== code) arrive();
    }
    const EVENTS = ['popstate', 'hashchange'];
    onMounted(() => EVENTS.forEach((event) => addEventListener(event, moved)));
    onUnmounted(() => EVENTS.forEach((event) => removeEventListener(event, moved)));

    return reactive({
        next, now, sent,
        /** The score to beat in the run shown. */
        get toBeat() { return this.now?.challenge?.score; },
        get theirs() { return this.toBeat === undefined ? '' : `Your friend ${said(this.toBeat)}.`; },
        /** The player's choice of songs counts in this run. */
        get own() { return !this.now?.challenge && !!choice?.own; },
        /** Why there is no link, or nothing. */
        get blocked() {
            if (this.own) return 'No challenge link: a friend wouldn’t get your choice of songs.';
            return this.now?.left && !this.now.challenge ? 'No challenge link: a song was left out, so a friend’s run would differ.' : '';
        },
        /** Makes the next run from the address. */
        open() {
            const challenge = address();
            code = challenge?.code ?? null;
            return (next.value = make(challenge));
        },
        /** "Play again" after a challenge is an ordinary run. */
        again: () => (next.value = make(null)),
        begin() {
            now.value = next.value;
            sent.value = false;
            if (!now.value.challenge) {
                if (location.hash.includes('?c=')) history.replaceState(null, '', `#${key}`);
                code = null;
            }
            return now.value;
        },
        /**
         * The run's songs one at a time: { song, number }. `list(lap)` shuffles them; they are taken from the end.
         * Passed over: the daily song, and in an ordinary run whatever `kept` turns down (reported songs).
         */
        deal(run, list, songIds = (item) => [item.id], kept) {
            return dealer(list, (item) => {
                if (songIds(item).some((id) => run.out.has(id))) return false;
                if (run.challenge || !kept || kept(item)) return true;
                run.left = true;
                return false;
            });
        },
        /** Where a best score is saved: a challenge counts for the normal one. */
        key(base, run = this.now) { return run?.challenge || !choice ? base : choice.key(base); },
        aim(best) { return this.toBeat !== undefined ? `To beat ${this.toBeat}` : best ? `Best ${best}` : ''; },
        /** The rules, with the score to beat first when a friend sent the next run. */
        lines(rules) {
            const challenge = this.next?.challenge;
            if (!challenge) return rules;
            const older = challenge.print === fingerprint(ids()) ? [] : ['This challenge is from an older version, so the songs may differ.'];
            return [`A friend ${said(challenge.score)}. Can you beat it?`, ...older, ...rules];
        },
        title(score, normal) {
            if (this.toBeat === undefined) return normal;
            const by = lower ? this.toBeat - score : score - this.toBeat;
            return by > 0 ? 'You won the challenge' : by === 0 ? 'A tie' : by >= -close ? 'So close' : 'Not this time';
        },
        async send(score, extra) {
            const { seed, days } = now.value;
            const site = import.meta.env.MODE === 'production' ? settings['site-url'] : `${location.origin}/`;
            const link = `${site}#${key}?c=${writeCode({ seed, days, score, print: fingerprint(ids()), ...extra })}`;
            sent.value = await shareOrCopy(`${settings['heardle-name']} Heardle: ${name} ⚡ I ${said(score)}. Same songs, your turn:\n${link}`);
        },
    });
}
