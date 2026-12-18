import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { GroupInvitationSentParser } from '../../parser';

export class GroupInvitationSentEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, GroupInvitationSentParser);
    }

    public getParser(): GroupInvitationSentParser
    {
        return this.parser as GroupInvitationSentParser;
    }
}
