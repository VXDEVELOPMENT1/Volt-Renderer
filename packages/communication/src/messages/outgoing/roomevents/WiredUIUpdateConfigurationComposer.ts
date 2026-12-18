import { IMessageComposer } from '@volt/api';
import { WiredUIWindow, writeWiredUIWindow } from '../../parser/roomevents/WiredUIWindowData';

export class WiredUIUpdateConfigurationComposer implements IMessageComposer<unknown[]>
{
    private _data: unknown[];

    constructor(window: WiredUIWindow)
    {
        this._data = writeWiredUIWindow(window);
    }

    public getMessageArray(): unknown[]
    {
        return this._data;
    }

    public dispose(): void
    {
        return;
    }
}
