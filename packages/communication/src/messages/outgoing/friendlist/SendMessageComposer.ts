import { IMessageComposer } from '@volt/api';

export class SendMessageComposer implements IMessageComposer<ConstructorParameters<typeof SendMessageComposer>>
{
    private _data: ConstructorParameters<typeof SendMessageComposer>;

    constructor(userId: number, message: string, confirmationId: number)
    {
        this._data = [userId, message, confirmationId];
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
