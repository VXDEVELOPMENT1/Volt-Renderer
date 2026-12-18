import { IMessageComposer } from '@volt/api';

export class GetGroupInvitationSettingsComposer implements IMessageComposer<ConstructorParameters<typeof GetGroupInvitationSettingsComposer>>
{
    private _data: ConstructorParameters<typeof GetGroupInvitationSettingsComposer>;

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
