import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { GroupInvitationActionResultParser } from '../../parser';

export class GroupInvitationActionResultEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, GroupInvitationActionResultParser);
    }

    public getParser(): GroupInvitationActionResultParser
    {
        return this.parser as GroupInvitationActionResultParser;
    }
}
