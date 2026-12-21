import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export class IncomeRewardClaimResponseParser implements IMessageParser
{
    private _rewardCategory: number;
    private _result: boolean;

    public flush(): boolean
    {
        this._rewardCategory = -1;
        this._result = false;

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        this._rewardCategory = wrapper.readByte();
        this._result = wrapper.readBoolean();

        return true;
    }

    /** The claimed category, or -1 for "claim all". */
    public get rewardCategory(): number
    {
        return this._rewardCategory;
    }

    public get result(): boolean
    {
        return this._result;
    }
}
