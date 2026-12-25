import { Player, type Callback } from "@/players/PlayerBase";
import settings from "@/settings/settings.json";
import { volume } from "@/prefs";
import PlayerFactory from "youtube-player";
import PlayerStates from "youtube-player/dist/constants/PlayerStates";
import type { YouTubePlayer } from "youtube-player/dist/types";

/** Reads a video's start time: "7", "7s", "1m30s" or "1h2m3s". */
export function parseStartSeconds(value: string | null): number {
    const parts = value?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
    return parts ? Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0) : 0;
}

/** Plays the full song on the end screen, using a hidden YouTube player. */
export class YoutubeMusicPlayer extends Player {
    private p: YouTubePlayer;
    private container = document.createElement("div");
    private startSeconds: number;
    private state = -1;
    private onStart: Callback = null;
    private onFinish: Callback = null;

    constructor(url: string) {
        super(url);

        const parsed = new URL(url);
        this.startSeconds = parseStartSeconds(parsed.searchParams.get("t") ?? parsed.searchParams.get("start"));

        const frame = document.createElement("div");
        frame.id = "video-player";
        this.container.appendChild(frame);
        document.getElementById("main")?.appendChild(this.container);

        this.p = PlayerFactory(frame, {
            videoId: parsed.searchParams.get("v") ?? "",
            width: 0,
            height: 0,
            playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1 },
        });
        this.p.setVolume(Math.round(volume() * 100));
        this.p.on("error", () => this.onError?.());
        this.p.on("stateChange", (event: { data: number }) => {
            this.state = event.data;
            if (event.data === PlayerStates.PLAYING) {
                this.setMediaSession({ title: `${settings["heardle-name"]} Heardle`, artist: "Guess the song!", album: "Music Quiz Game" });
                this.onStart?.();
                this.onStart = null;
            }
            if (event.data === PlayerStates.ENDED) this.onFinish?.();
        });
    }

    override PlayMusicUntilEnd(onStart: Callback, onFinish: Callback): void {
        this.onStart = onStart;
        this.onFinish = onFinish;
        this.p.seekTo(this.startSeconds, true);
        this.p.playVideo();
    }

    override PlayMusic(_timer: number, onStart: Callback, onFinish: Callback): void {
        this.PlayMusicUntilEnd(onStart, onFinish); // only used once the answer is out
    }

    override StopMusic(): void {
        this.p.pauseVideo();
    }

    override GetCurrentMusicTime(callback: (milliseconds: number) => void): void {
        if (this.state !== PlayerStates.PLAYING) callback(0);
        else this.p.getCurrentTime().then((s) => callback(Math.max(0, s - this.startSeconds) * 1000));
    }

    override GetCurrentMusicLength(callback: (milliseconds: number) => void): void {
        this.p.getDuration().then((s) => callback(Math.max(0, s - this.startSeconds) * 1000));
    }

    override Destroy(): void {
        this.onStart = this.onFinish = this.onError = null;
        this.p.destroy();
        this.container.remove();
        this.clearMediaSession();
    }
}
