import { IMessageDataWrapper, IMessageParser } from '@volt/api';
import { readWiredUIWindow, WiredUIWindow } from './WiredUIWindowData';

/** In 56 (the stored window for the editor) and In 1271 (show the window). */
export class WiredUIWindowParser implements IMessageParser
{
    private _window: WiredUIWindow | null;

    public flush(): boolean
    {
        this._window = null;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._window = readWiredUIWindow(wrapper);

        return true;
    }

    public get window(): WiredUIWindow
    {
        return this._window;
    }
}
