import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { WiredUIWindowParser } from '../../parser';

export class WiredUIConfigurationEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, WiredUIWindowParser);
    }

    public getParser(): WiredUIWindowParser
    {
        return this.parser as WiredUIWindowParser;
    }
}
