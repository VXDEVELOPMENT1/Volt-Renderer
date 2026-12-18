import { IMessageComposer } from '@volt/api';

/**
 * Sound volumes from 0 to 100. The wired volume is sent only when it is set.
 */
export class UserSettingsSoundComposer implements IMessageComposer<number[]>
{
    private _data: number[];

    constructor(volumeSystem: number, volumeFurni: number, volumeTrax: number, volumeWired: number = -1)
    {
        this._data = (volumeWired >= 0) ? [volumeSystem, volumeFurni, volumeTrax, volumeWired] : [volumeSystem, volumeFurni, volumeTrax];
    }

    public getMessageArray()
    {
        return this._data;
    }

    public dispose(): void
    {
        return;
    }
}
