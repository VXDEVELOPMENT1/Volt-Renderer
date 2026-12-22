import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { WiredPlayTraxSoundParser } from '../../parser';

export class WiredPlayTraxSoundEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, WiredPlayTraxSoundParser);
    }

    public getParser(): WiredPlayTraxSoundParser
    {
        return this.parser as WiredPlayTraxSoundParser;
    }
}
