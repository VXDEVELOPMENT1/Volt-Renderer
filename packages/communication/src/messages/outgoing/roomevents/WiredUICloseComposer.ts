import { IMessageComposer } from '@volt/api';

/** Habbo registers this message but never sends it. */
export class WiredUICloseComposer implements IMessageComposer<ConstructorParameters<typeof WiredUICloseComposer>>
{
    private _data: ConstructorParameters<typeof WiredUICloseComposer>;

    constructor(furniId: number)
    {
        this._data = [ furniId ];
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
