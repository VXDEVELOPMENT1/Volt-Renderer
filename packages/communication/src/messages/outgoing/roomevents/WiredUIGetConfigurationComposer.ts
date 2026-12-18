import { IMessageComposer } from '@volt/api';

export class WiredUIGetConfigurationComposer implements IMessageComposer<ConstructorParameters<typeof WiredUIGetConfigurationComposer>>
{
    private _data: ConstructorParameters<typeof WiredUIGetConfigurationComposer>;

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
