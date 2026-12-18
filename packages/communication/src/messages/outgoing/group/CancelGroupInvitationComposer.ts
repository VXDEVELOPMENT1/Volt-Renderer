import { IMessageComposer } from '@volt/api';

export class CancelGroupInvitationComposer implements IMessageComposer<ConstructorParameters<typeof CancelGroupInvitationComposer>>
{
    private _data: ConstructorParameters<typeof CancelGroupInvitationComposer>;

    constructor(groupId: number, invitationId: number)
    {
        this._data = [ groupId, invitationId ];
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
