import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { GroupInvitationSettingsParser } from '../../parser';

export class GroupInvitationSettingsEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, GroupInvitationSettingsParser);
    }

    public getParser(): GroupInvitationSettingsParser
    {
        return this.parser as GroupInvitationSettingsParser;
    }
}
