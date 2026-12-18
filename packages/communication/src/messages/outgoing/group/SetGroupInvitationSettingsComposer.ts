import { IMessageComposer } from '@volt/api';

export class SetGroupInvitationSettingsComposer implements IMessageComposer<ConstructorParameters<typeof SetGroupInvitationSettingsComposer>>
{
    private _data: ConstructorParameters<typeof SetGroupInvitationSettingsComposer>;

    constructor(mode: number)
    {
        this._data = [ mode ];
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
