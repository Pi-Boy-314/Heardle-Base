export type Callback = (() => void) | null;

export abstract class Player {
    musicUrl: string;

    /** Called when the song cannot be played (missing file, blocked video, no connection). */
    onError: Callback = null;

    /** Called when play or pause is pressed on a lock screen, headset or keyboard. */
    onMediaKey: Callback = null;

    constructor(url: string) {
        this.musicUrl = url;
    }

    abstract PlayMusicUntilEnd(started_callback: Callback, finished_callback: Callback): void;
    abstract PlayMusic(timer: number, started_callback: Callback, finished_callback: Callback): void;
    abstract StopMusic(): void;

    abstract GetCurrentMusicTime(callback: (milliseconds: number) => void): void;
    abstract GetCurrentMusicLength(callback: (milliseconds: number) => void): void;

    abstract Destroy(): void;

    /**
     * Lock screen / Control Center details. The buttons go through the game
     * instead of straight to the audio: playing it directly skipped the time
     * limit, so a media key would play the whole clip on the first guess.
     */
    protected setMediaSession(info: { title: string, artist: string, album: string }): void {
        if (!('mediaSession' in navigator)) return;
        navigator.mediaSession.metadata = new MediaMetadata({
            ...info,
            artwork: [{ src: `${window.location.origin}/favicon.ico`, sizes: '86x86', type: 'image/x-icon' }],
        });
        navigator.mediaSession.setActionHandler('play', () => this.onMediaKey?.());
        navigator.mediaSession.setActionHandler('pause', () => this.onMediaKey?.());
        for (const action of ['seekbackward', 'seekforward', 'previoustrack', 'nexttrack'] as const)
            navigator.mediaSession.setActionHandler(action, null);
    }

    protected clearMediaSession(): void {
        if (!('mediaSession' in navigator)) return;
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
    }
}
