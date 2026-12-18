import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { WiredUIFurniParser } from '../../parser';

export class WiredUICloseEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, WiredUIFurniParser);
    }

    public getParser(): WiredUIFurniParser
    {
        return this.parser as WiredUIFurniParser;
    }
}
