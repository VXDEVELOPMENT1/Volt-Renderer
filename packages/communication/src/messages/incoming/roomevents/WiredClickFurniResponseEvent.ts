import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { WiredClickFurniResponseParser } from '../../parser';

export class WiredClickFurniResponseEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, WiredClickFurniResponseParser);
    }

    public getParser(): WiredClickFurniResponseParser
    {
        return this.parser as WiredClickFurniResponseParser;
    }
}
