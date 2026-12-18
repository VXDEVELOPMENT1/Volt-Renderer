import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { GroupInvitationCountParser } from '../../parser';

export class GroupInvitationCountEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, GroupInvitationCountParser);
    }

    public getParser(): GroupInvitationCountParser
    {
        return this.parser as GroupInvitationCountParser;
    }
}
