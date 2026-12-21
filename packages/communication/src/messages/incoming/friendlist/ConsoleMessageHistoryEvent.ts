import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { ConsoleMessageHistoryParser } from '../../parser';

export class ConsoleMessageHistoryEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, ConsoleMessageHistoryParser);
    }

    public getParser(): ConsoleMessageHistoryParser
    {
        return this.parser as ConsoleMessageHistoryParser;
    }
}
