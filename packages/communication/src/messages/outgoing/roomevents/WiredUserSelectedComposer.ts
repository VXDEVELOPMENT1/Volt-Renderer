import { IMessageComposer } from '@volt/api';

/** Sent on a user click while the room's `WiredEnvironment` requires a user click response; the server answers with `WiredClickUserResponse`. */
export class WiredUserSelectedComposer implements IMessageComposer<ConstructorParameters<typeof WiredUserSelectedComposer>>
{
    private _data: ConstructorParameters<typeof WiredUserSelectedComposer>;

    constructor(roomIndex: number)
    {
        this._data = [ roomIndex ];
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
