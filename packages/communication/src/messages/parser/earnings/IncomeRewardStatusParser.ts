import { IMessageDataWrapper, IMessageParser } from '@volt/api';

export interface IIncomeReward
{
    rewardCategory: number;
    /** 0 duckets, 1 credits. */
    rewardType: number;
    amount: number;
    productCode: string;
}

export class IncomeRewardStatusParser implements IMessageParser
{
    private _rewards: IIncomeReward[] = [];

    public flush(): boolean
    {
        this._rewards = [];

        return true;
    }

    public parse(wrapper: IMessageDataWrapper): boolean
    {
        if(!wrapper) return false;

        const count = wrapper.readInt();

        for(let i = 0; i < count; i++)
        {
            this._rewards.push({
                rewardCategory: wrapper.readByte(),
                rewardType: wrapper.readByte(),
                amount: wrapper.readInt(),
                productCode: wrapper.readString()
            });
        }

        return true;
    }

    public get rewards(): IIncomeReward[]
    {
        return this._rewards;
    }
}
