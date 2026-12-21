import { IMessageComposer } from '@volt/api';

// An empty message id asks for the newest messages; otherwise for the messages before it.
export class GetMessengerHistoryComposer implements IMessageComposer<ConstructorParameters<typeof GetMessengerHistoryComposer>>
{
    private _data: ConstructorParameters<typeof GetMessengerHistoryComposer>;

    constructor(chatId: number, messageId: string)
    {
        this._data = [chatId, messageId];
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
