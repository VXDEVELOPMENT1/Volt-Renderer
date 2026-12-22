import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { CinematicWiredParser } from '../../parser';

export class CinematicWiredEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, CinematicWiredParser);
    }

    public getParser(): CinematicWiredParser
    {
        return this.parser as CinematicWiredParser;
    }
}
