import { IMessageComposer } from '@volt/api';

export class InviteUserToGroupComposer implements IMessageComposer<ConstructorParameters<typeof InviteUserToGroupComposer>>
{
    private _data: ConstructorParameters<typeof InviteUserToGroupComposer>;

    constructor(groupId: number, userId: number)
    {
        this._data = [ groupId, userId ];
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
