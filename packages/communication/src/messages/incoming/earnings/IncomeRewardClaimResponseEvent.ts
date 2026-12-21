import { IMessageEvent } from '@volt/api';
import { MessageEvent } from '@volt/events';
import { IncomeRewardClaimResponseParser } from '../../parser';

export class IncomeRewardClaimResponseEvent extends MessageEvent implements IMessageEvent
{
    constructor(callBack: Function)
    {
        super(callBack, IncomeRewardClaimResponseParser);
    }

    public getParser(): IncomeRewardClaimResponseParser
    {
        return this.parser as IncomeRewardClaimResponseParser;
    }
}
