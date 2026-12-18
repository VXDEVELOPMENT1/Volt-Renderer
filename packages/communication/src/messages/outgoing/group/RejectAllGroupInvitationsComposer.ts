import { IMessageComposer } from '@volt/api';

export class RejectAllGroupInvitationsComposer implements IMessageComposer<ConstructorParameters<typeof RejectAllGroupInvitationsComposer>>
{
    private _data: ConstructorParameters<typeof RejectAllGroupInvitationsComposer>;

    constructor()
    {
        this._data = [];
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
