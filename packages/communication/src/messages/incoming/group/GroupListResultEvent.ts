import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { GroupListResultParser } from '../../parser';

export class GroupListResultEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, GroupListResultParser);
    }

    public getParser(): GroupListResultParser
    {
        return this.parser as GroupListResultParser;
    }
}
