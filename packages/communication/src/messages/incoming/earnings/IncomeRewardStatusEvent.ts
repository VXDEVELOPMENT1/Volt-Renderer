import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { IncomeRewardStatusParser } from '../../parser';

export class IncomeRewardStatusEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, IncomeRewardStatusParser);
    }

    public getParser(): IncomeRewardStatusParser
    {
        return this.parser as IncomeRewardStatusParser;
    }
}
