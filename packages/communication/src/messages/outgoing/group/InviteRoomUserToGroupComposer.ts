import { IMessageComposer } from '@volt/api';

export class InviteRoomUserToGroupComposer implements IMessageComposer<ConstructorParameters<typeof InviteRoomUserToGroupComposer>>
{
    private _data: ConstructorParameters<typeof InviteRoomUserToGroupComposer>;

    constructor(userId: number)
    {
        this._data = [ userId ];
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
