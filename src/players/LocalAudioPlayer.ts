import { Player, type Callback } from "@/players/PlayerBase";
import settings from "@/settings/settings.json";
import { volume } from "@/prefs";

export class LocalAudioPlayer extends Player {
    private audio = new Audio();
    private watcher: ReturnType<typeof setInterval> | null = null;

    constructor(url: string) {
        super(url);
        this.audio.preload = "auto";
        this.audio.volume = volume();
        this.audio.src = url;
        this.audio.addEventListener("error", this.fail);
    }

    private fail = () => {
        this.stopWatching();
        this.onError?.();
    };

    private stopWatching(): void {
        if (this.watcher !== null) clearInterval(this.watcher);
        this.watcher = null;
    }

    /**
     * Play from the start until `limit` seconds of the clip have been *heard*.
     * This follows the clip's own position. A plain timer also counted the time
     * spent loading, so on a slow connection the 1-second guess could be silent.
     */
    private playUntil(limit: number, onStart: Callback, onFinish: Callback): void {
        this.stopWatching();
        this.setMediaSession(settings["now-playing"]);

        if (this.audio.error) this.audio.load(); // try again after a failed download
        this.audio.currentTime = 0;

        let started = false;
        this.watcher = setInterval(() => {
            if (!started && this.audio.currentTime > 0) {
                started = true;
                onStart?.();
            }
            if (this.audio.ended || this.audio.currentTime >= limit) {
                this.StopMusic();
                onFinish?.();
            }
        }, 10);

        this.audio.play().catch((e) => {
            // AbortError only means stop was pressed before loading finished.
            if (e?.name !== "AbortError") this.fail();
        });
    }

    override PlayMusic(timer: number, onStart: Callback, onFinish: Callback): void {
        this.playUntil(timer, onStart, onFinish);
    }

    override PlayMusicUntilEnd(onStart: Callback, onFinish: Callback): void {
        this.playUntil(Infinity, onStart, onFinish);
    }

    override StopMusic(): void {
        this.stopWatching();
        this.audio.pause();
    }

    override GetCurrentMusicTime(callback: (milliseconds: number) => void): void {
        callback(this.audio.paused ? 0 : this.audio.currentTime * 1000);
    }

    override GetCurrentMusicLength(callback: (milliseconds: number) => void): void {
        if (this.audio.duration) callback(this.audio.duration * 1000);
        else this.audio.addEventListener("loadedmetadata", () => callback(this.audio.duration * 1000), { once: true });
    }

    override Destroy(): void {
        this.StopMusic();
        this.audio.removeEventListener("error", this.fail);
        this.audio.removeAttribute("src");
        this.audio.load();
        this.clearMediaSession();
    }
}
