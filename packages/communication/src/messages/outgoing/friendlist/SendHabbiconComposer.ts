import { IMessageComposer } from '@volt/api';

export class SendHabbiconComposer implements IMessageComposer<ConstructorParameters<typeof SendHabbiconComposer>>
{
    private _data: ConstructorParameters<typeof SendHabbiconComposer>;

    constructor(userId: number, habbiconId: number, confirmationId: number)
    {
        this._data = [userId, habbiconId, confirmationId];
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
