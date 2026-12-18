import { IMessageComposer } from '@volt/api';

/** `inputName` is the short name, for example `primary` or `key_space`. */
export class WiredUIInputComposer implements IMessageComposer<ConstructorParameters<typeof WiredUIInputComposer>>
{
    private _data: ConstructorParameters<typeof WiredUIInputComposer>;

    constructor(furniId: number, requestId: number, inputName: string, value: string = '')
    {
        this._data = [ furniId, requestId, inputName, value ];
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
