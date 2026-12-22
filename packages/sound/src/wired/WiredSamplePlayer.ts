import { GetConfiguration } from '@volt/configuration';
import { VoltLogger } from '@volt/utils';

const DUPLICATE_WINDOW_MS = 30;
const MAX_PLAYING_SAMPLES = 6;

interface WiredSamplePlayback
{
    sampleId: number;
    roomId: number;
    startedAt: number;
    audio: HTMLAudioElement;
}

/** Trax sample id of an index (1-9) in a sound set. Sets 80 and 81 use their own sample range. */
export const getTraxSampleId = (soundSet: number, index: number): number =>
{
    if(index < 1 || index > 9) return 0;
    if(soundSet === 80) return 737 + index - 1;
    if(soundSet === 81) return 746 + index - 1;
    if(soundSet >= 1 && soundSet <= 72) return (soundSet - 1) * 9 + index;

    return 0;
};

export const isPlayableTraxSample = (sampleId: number): boolean =>
    (sampleId >= 1 && sampleId <= 648) || (sampleId >= 737 && sampleId <= 754);

/** Plays Trax samples sent by Wired, and previews them in the editor (room -1). */
export class WiredSamplePlayer
{
    private _playbacks: WiredSamplePlayback[] = [];
    private _volume: number = 1;

    public play(sampleId: number, roomId: number = -1, activeRoomId: number = -1): boolean
    {
        if(!isPlayableTraxSample(sampleId)) return false;
        if(roomId !== -1 && roomId !== activeRoomId) return false;
        if(!this.canStart(sampleId)) return false;

        const url = GetConfiguration().getValue<string>('external.samples.url', '');

        if(!url) return false;

        const audio = new Audio(url.replace('%sample%', sampleId.toString()));
        const playback: WiredSamplePlayback = { sampleId, roomId, startedAt: performance.now(), audio };

        audio.volume = this._volume;
        audio.onended = () => this.remove(playback);
        audio.onerror = () => this.remove(playback);

        this._playbacks.push(playback);

        audio.play().catch(error =>
        {
            this.remove(playback);
            VoltLogger.warn('[WiredSamplePlayer] sample did not play', sampleId, error);
        });

        return true;
    }

    public stopRoom(roomId: number): void
    {
        for(const playback of [ ...this._playbacks ])
        {
            if(playback.roomId !== roomId) continue;

            playback.audio.pause();
            this.remove(playback);
        }
    }

    public stopOtherRooms(activeRoomId: number): void
    {
        for(const playback of [ ...this._playbacks ])
        {
            if(playback.roomId === -1 || playback.roomId === activeRoomId) continue;

            playback.audio.pause();
            this.remove(playback);
        }
    }

    public set volume(volume: number)
    {
        this._volume = Math.max(0, Math.min(1, volume));

        for(const playback of this._playbacks) playback.audio.volume = this._volume;
    }

    public dispose(): void
    {
        for(const playback of this._playbacks) playback.audio.pause();

        this._playbacks = [];
    }

    private canStart(sampleId: number): boolean
    {
        const now = performance.now();
        let playing = 0;

        for(const playback of this._playbacks)
        {
            if(playback.sampleId === sampleId && (now - playback.startedAt) <= DUPLICATE_WINDOW_MS) return false;
            if(++playing >= MAX_PLAYING_SAMPLES) return false;
        }

        return true;
    }

    private remove(playback: WiredSamplePlayback): void
    {
        const index = this._playbacks.indexOf(playback);

        if(index >= 0) this._playbacks.splice(index, 1);
    }
}
