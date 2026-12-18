import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { WiredUIUpdateResultParser } from '../../parser';

export class WiredUIUpdateResultEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, WiredUIUpdateResultParser);
    }

    public getParser(): WiredUIUpdateResultParser
    {
        return this.parser as WiredUIUpdateResultParser;
    }
}
