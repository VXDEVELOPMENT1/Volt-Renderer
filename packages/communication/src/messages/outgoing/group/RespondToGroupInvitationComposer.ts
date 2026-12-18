import { IMessageComposer } from '@volt/api';

export class RespondToGroupInvitationComposer implements IMessageComposer<ConstructorParameters<typeof RespondToGroupInvitationComposer>>
{
    private _data: ConstructorParameters<typeof RespondToGroupInvitationComposer>;

    constructor(invitationId: number, answer: number)
    {
        this._data = [ invitationId, answer ];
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
